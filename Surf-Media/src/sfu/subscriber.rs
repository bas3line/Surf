#![allow(dead_code)]

use std::time::Instant;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SubscriptionState {
    Active,
    Paused,
    Closed,
}

#[derive(Debug, Clone)]
pub struct SubscriberConfig {
    pub preferred_layers: PreferredLayers,
    pub pause_on_hidden: bool,
    pub priority: u8,
}

impl Default for SubscriberConfig {
    fn default() -> Self {
        Self {
            preferred_layers: PreferredLayers::default(),
            pause_on_hidden: true,
            priority: 128,
        }
    }
}

#[derive(Debug, Clone)]
pub struct PreferredLayers {
    pub spatial: u8,
    pub temporal: u8,
}

impl Default for PreferredLayers {
    fn default() -> Self {
        Self {
            spatial: 2,
            temporal: 2,
        }
    }
}

#[derive(Debug, Clone)]
pub struct SubscriberStats {
    pub packets_sent: u64,
    pub bytes_sent: u64,
    pub packets_dropped: u64,
    pub current_layer: u8,
    pub rtt_ms: Option<u32>,
}

pub struct Subscriber {
    pub id: String,
    pub user_id: String,
    pub track_id: String,
    pub state: SubscriptionState,
    config: SubscriberConfig,
    stats: SubscriberStats,
    created_at: Instant,
    last_packet_at: Option<Instant>,
    current_layer: u8,
}

impl Subscriber {
    pub fn new(id: &str, user_id: &str, track_id: &str, config: SubscriberConfig) -> Self {
        Self {
            id: id.to_string(),
            user_id: user_id.to_string(),
            track_id: track_id.to_string(),
            state: SubscriptionState::Active,
            config,
            stats: SubscriberStats {
                packets_sent: 0,
                bytes_sent: 0,
                packets_dropped: 0,
                current_layer: 2,
                rtt_ms: None,
            },
            created_at: Instant::now(),
            last_packet_at: None,
            current_layer: 2,
        }
    }

    pub fn pause(&mut self) {
        self.state = SubscriptionState::Paused;
    }

    pub fn resume(&mut self) {
        self.state = SubscriptionState::Active;
    }

    pub fn close(&mut self) {
        self.state = SubscriptionState::Closed;
    }

    pub fn is_active(&self) -> bool {
        self.state == SubscriptionState::Active
    }

    pub fn record_packet(&mut self, size: usize) {
        self.stats.packets_sent += 1;
        self.stats.bytes_sent += size as u64;
        self.last_packet_at = Some(Instant::now());
    }

    pub fn record_drop(&mut self) {
        self.stats.packets_dropped += 1;
    }

    pub fn set_layer(&mut self, layer: u8) {
        self.current_layer = layer.min(self.config.preferred_layers.spatial);
        self.stats.current_layer = self.current_layer;
    }

    pub fn update_rtt(&mut self, rtt_ms: u32) {
        self.stats.rtt_ms = Some(rtt_ms);
    }

    pub fn should_adapt_down(&self) -> bool {
        if let Some(rtt) = self.stats.rtt_ms {
            if rtt > 200 && self.current_layer > 0 {
                return true;
            }
        }

        let drop_rate = if self.stats.packets_sent > 0 {
            self.stats.packets_dropped as f32 / (self.stats.packets_sent + self.stats.packets_dropped) as f32
        } else {
            0.0
        };

        drop_rate > 0.05 && self.current_layer > 0
    }

    pub fn should_adapt_up(&self) -> bool {
        if self.current_layer >= self.config.preferred_layers.spatial {
            return false;
        }

        if let Some(rtt) = self.stats.rtt_ms {
            if rtt > 100 {
                return false;
            }
        }

        let drop_rate = if self.stats.packets_sent > 0 {
            self.stats.packets_dropped as f32 / (self.stats.packets_sent + self.stats.packets_dropped) as f32
        } else {
            0.0
        };

        drop_rate < 0.01
    }

    pub fn stats(&self) -> &SubscriberStats {
        &self.stats
    }

    pub fn config(&self) -> &SubscriberConfig {
        &self.config
    }

    pub fn duration_ms(&self) -> u64 {
        self.created_at.elapsed().as_millis() as u64
    }

    pub fn idle_ms(&self) -> u64 {
        self.last_packet_at
            .map(|t| t.elapsed().as_millis() as u64)
            .unwrap_or(self.duration_ms())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_subscriber_lifecycle() {
        let config = SubscriberConfig::default();
        let mut sub = Subscriber::new("sub1", "user1", "track1", config);

        assert!(sub.is_active());

        sub.pause();
        assert!(!sub.is_active());
        assert_eq!(sub.state, SubscriptionState::Paused);

        sub.resume();
        assert!(sub.is_active());

        sub.close();
        assert_eq!(sub.state, SubscriptionState::Closed);
    }

    #[test]
    fn test_packet_stats() {
        let config = SubscriberConfig::default();
        let mut sub = Subscriber::new("sub1", "user1", "track1", config);

        for _ in 0..100 {
            sub.record_packet(1200);
        }

        assert_eq!(sub.stats().packets_sent, 100);
        assert_eq!(sub.stats().bytes_sent, 120000);
    }

    #[test]
    fn test_layer_adaptation() {
        let config = SubscriberConfig::default();
        let mut sub = Subscriber::new("sub1", "user1", "track1", config);

        sub.set_layer(2);
        assert_eq!(sub.stats().current_layer, 2);

        sub.update_rtt(250);
        assert!(sub.should_adapt_down());

        sub.set_layer(0);
        sub.update_rtt(50);
        for _ in 0..100 {
            sub.record_packet(1200);
        }
        assert!(sub.should_adapt_up());
    }
}
