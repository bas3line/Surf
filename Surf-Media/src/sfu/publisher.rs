#![allow(dead_code)]

use std::time::Instant;

use crate::media::types::{MediaTrack, MediaType};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PublisherState {
    Active,
    Muted,
    Paused,
    Closed,
}

#[derive(Debug, Clone)]
pub struct SimulcastLayer {
    pub rid: String,
    pub spatial_layer: u8,
    pub temporal_layer: u8,
    pub active: bool,
    pub target_bitrate: u32,
    pub current_bitrate: u32,
}

#[derive(Debug, Clone)]
pub struct PublisherStats {
    pub packets_received: u64,
    pub bytes_received: u64,
    pub keyframes_received: u64,
    pub nacks_sent: u64,
    pub plis_sent: u64,
    pub current_bitrate: u32,
    pub last_packet_time: Option<Instant>,
}

impl Default for PublisherStats {
    fn default() -> Self {
        Self {
            packets_received: 0,
            bytes_received: 0,
            keyframes_received: 0,
            nacks_sent: 0,
            plis_sent: 0,
            current_bitrate: 0,
            last_packet_time: None,
        }
    }
}

pub struct Publisher {
    pub user_id: String,
    pub track: MediaTrack,
    pub state: PublisherState,
    stats: PublisherStats,
    simulcast_layers: Vec<SimulcastLayer>,
    created_at: Instant,
    bitrate_window: BitrateWindow,
}

impl Publisher {
    pub fn new(user_id: &str, track: MediaTrack) -> Self {
        let simulcast_layers = if track.media_type == MediaType::Video {
            vec![
                SimulcastLayer {
                    rid: "q".to_string(),
                    spatial_layer: 0,
                    temporal_layer: 2,
                    active: true,
                    target_bitrate: 150_000,
                    current_bitrate: 0,
                },
                SimulcastLayer {
                    rid: "h".to_string(),
                    spatial_layer: 1,
                    temporal_layer: 2,
                    active: true,
                    target_bitrate: 500_000,
                    current_bitrate: 0,
                },
                SimulcastLayer {
                    rid: "f".to_string(),
                    spatial_layer: 2,
                    temporal_layer: 2,
                    active: true,
                    target_bitrate: 2_000_000,
                    current_bitrate: 0,
                },
            ]
        } else {
            Vec::new()
        };

        Self {
            user_id: user_id.to_string(),
            track,
            state: PublisherState::Active,
            stats: PublisherStats::default(),
            simulcast_layers,
            created_at: Instant::now(),
            bitrate_window: BitrateWindow::new(1000),
        }
    }

    pub fn record_packet(&mut self, size: usize, is_keyframe: bool) {
        self.stats.packets_received += 1;
        self.stats.bytes_received += size as u64;
        self.stats.last_packet_time = Some(Instant::now());

        if is_keyframe {
            self.stats.keyframes_received += 1;
        }

        self.bitrate_window.add_sample(size);
        self.stats.current_bitrate = self.bitrate_window.get_bitrate();
    }

    pub fn record_nack(&mut self) {
        self.stats.nacks_sent += 1;
    }

    pub fn record_pli(&mut self) {
        self.stats.plis_sent += 1;
    }

    pub fn mute(&mut self) {
        self.state = PublisherState::Muted;
    }

    pub fn unmute(&mut self) {
        self.state = PublisherState::Active;
    }

    pub fn pause(&mut self) {
        self.state = PublisherState::Paused;
    }

    pub fn resume(&mut self) {
        self.state = PublisherState::Active;
    }

    pub fn close(&mut self) {
        self.state = PublisherState::Closed;
    }

    pub fn is_active(&self) -> bool {
        self.state == PublisherState::Active
    }

    pub fn is_producing(&self) -> bool {
        matches!(self.state, PublisherState::Active | PublisherState::Muted)
    }

    pub fn set_layer_active(&mut self, spatial: u8, active: bool) {
        if let Some(layer) = self.simulcast_layers.iter_mut().find(|l| l.spatial_layer == spatial) {
            layer.active = active;
        }
    }

    pub fn get_active_layers(&self) -> Vec<&SimulcastLayer> {
        self.simulcast_layers.iter().filter(|l| l.active).collect()
    }

    pub fn get_highest_active_layer(&self) -> Option<u8> {
        self.simulcast_layers
            .iter()
            .filter(|l| l.active)
            .map(|l| l.spatial_layer)
            .max()
    }

    pub fn update_layer_bitrate(&mut self, spatial: u8, bitrate: u32) {
        if let Some(layer) = self.simulcast_layers.iter_mut().find(|l| l.spatial_layer == spatial) {
            layer.current_bitrate = bitrate;
        }
    }

    pub fn stats(&self) -> &PublisherStats {
        &self.stats
    }

    pub fn duration_ms(&self) -> u64 {
        self.created_at.elapsed().as_millis() as u64
    }

    pub fn idle_ms(&self) -> u64 {
        self.stats.last_packet_time
            .map(|t| t.elapsed().as_millis() as u64)
            .unwrap_or(self.duration_ms())
    }

    pub fn needs_keyframe(&self) -> bool {
        if self.track.media_type != MediaType::Video {
            return false;
        }

        if self.stats.keyframes_received == 0 && self.stats.packets_received > 30 {
            return true;
        }

        false
    }
}

struct BitrateWindow {
    samples: Vec<(Instant, usize)>,
    window_ms: u64,
}

impl BitrateWindow {
    fn new(window_ms: u64) -> Self {
        Self {
            samples: Vec::with_capacity(1000),
            window_ms,
        }
    }

    fn add_sample(&mut self, bytes: usize) {
        let now = Instant::now();
        self.samples.push((now, bytes));

        let cutoff = now - std::time::Duration::from_millis(self.window_ms);
        self.samples.retain(|(t, _)| *t > cutoff);
    }

    fn get_bitrate(&self) -> u32 {
        if self.samples.len() < 2 {
            return 0;
        }

        let total_bytes: usize = self.samples.iter().map(|(_, b)| *b).sum();
        let duration = self.samples.last().unwrap().0 - self.samples.first().unwrap().0;

        if duration.as_millis() == 0 {
            return 0;
        }

        ((total_bytes as f64 * 8.0 * 1000.0) / duration.as_millis() as f64) as u32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_publisher_creation() {
        let track = MediaTrack::new_video("stream1", "user1", "room1", 12345, false);
        let pub1 = Publisher::new("user1", track);

        assert!(pub1.is_active());
        assert_eq!(pub1.simulcast_layers.len(), 3);
    }

    #[test]
    fn test_publisher_state() {
        let track = MediaTrack::new_audio("stream1", "user1", "room1", 12345);
        let mut pub1 = Publisher::new("user1", track);

        assert!(pub1.is_active());

        pub1.mute();
        assert!(!pub1.is_active());
        assert!(pub1.is_producing());

        pub1.pause();
        assert!(!pub1.is_producing());

        pub1.resume();
        assert!(pub1.is_active());
    }

    #[test]
    fn test_packet_stats() {
        let track = MediaTrack::new_audio("stream1", "user1", "room1", 12345);
        let mut pub1 = Publisher::new("user1", track);

        for i in 0..100 {
            pub1.record_packet(1200, i % 30 == 0);
        }

        assert_eq!(pub1.stats().packets_received, 100);
        assert_eq!(pub1.stats().bytes_received, 120000);
        assert_eq!(pub1.stats().keyframes_received, 4);
    }

    #[test]
    fn test_simulcast_layers() {
        let track = MediaTrack::new_video("stream1", "user1", "room1", 12345, false);
        let mut pub1 = Publisher::new("user1", track);

        assert_eq!(pub1.get_active_layers().len(), 3);
        assert_eq!(pub1.get_highest_active_layer(), Some(2));

        pub1.set_layer_active(2, false);
        assert_eq!(pub1.get_active_layers().len(), 2);
        assert_eq!(pub1.get_highest_active_layer(), Some(1));
    }
}
