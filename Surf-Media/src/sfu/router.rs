#![allow(dead_code)]

use std::sync::Arc;
use tokio::sync::{RwLock, broadcast};
use dashmap::DashMap;
use bytes::Bytes;
use tracing::{info, debug};

use crate::media::types::{MediaType, MediaTrack};
use super::subscriber::{Subscriber, SubscriberConfig};
use super::publisher::Publisher;

#[derive(Debug, Clone)]
pub struct RouterConfig {
    pub max_subscribers_per_track: usize,
    pub audio_level_observation: bool,
    pub video_orientation_extension: bool,
    pub enable_simulcast: bool,
    pub enable_rtx: bool,
    pub buffer_size: usize,
}

impl Default for RouterConfig {
    fn default() -> Self {
        Self {
            max_subscribers_per_track: 100,
            audio_level_observation: true,
            video_orientation_extension: true,
            enable_simulcast: true,
            enable_rtx: true,
            buffer_size: 2048,
        }
    }
}

#[derive(Debug, Clone)]
pub struct RouteRequest {
    pub source_user_id: String,
    pub source_track_id: String,
    pub target_user_id: String,
    pub media_type: MediaType,
}

#[derive(Debug, Clone)]
pub struct RouteEntry {
    pub source_user_id: String,
    pub source_track_id: String,
    pub subscribers: Vec<String>,
    pub media_type: MediaType,
    pub active: bool,
}

#[derive(Debug, Clone)]
pub enum RouterEvent {
    TrackPublished { user_id: String, track_id: String, media_type: MediaType },
    TrackUnpublished { user_id: String, track_id: String },
    SubscriberAdded { track_id: String, subscriber_id: String },
    SubscriberRemoved { track_id: String, subscriber_id: String },
    PacketRouted { source: String, targets: usize, bytes: usize },
    AudioLevelChanged { user_id: String, level_db: f32 },
}

pub struct SfuRouter {
    config: RouterConfig,
    room_id: String,
    publishers: DashMap<String, Arc<RwLock<Publisher>>>,
    subscribers: DashMap<String, Arc<RwLock<Subscriber>>>,
    routes: DashMap<String, RouteEntry>,
    track_channels: DashMap<String, broadcast::Sender<Bytes>>,
    event_tx: broadcast::Sender<RouterEvent>,
    audio_levels: DashMap<String, f32>,
}

impl SfuRouter {
    pub fn new(room_id: &str, config: RouterConfig) -> Self {
        let (event_tx, _) = broadcast::channel(1000);

        Self {
            config,
            room_id: room_id.to_string(),
            publishers: DashMap::new(),
            subscribers: DashMap::new(),
            routes: DashMap::new(),
            track_channels: DashMap::new(),
            event_tx,
            audio_levels: DashMap::new(),
        }
    }

    pub fn subscribe_events(&self) -> broadcast::Receiver<RouterEvent> {
        self.event_tx.subscribe()
    }

    pub async fn add_publisher(&self, user_id: &str, track: MediaTrack) -> anyhow::Result<()> {
        let publisher = Publisher::new(user_id, track.clone());
        self.publishers.insert(track.id.clone(), Arc::new(RwLock::new(publisher)));

        let (tx, _) = broadcast::channel(self.config.buffer_size);
        self.track_channels.insert(track.id.clone(), tx);

        let route = RouteEntry {
            source_user_id: user_id.to_string(),
            source_track_id: track.id.clone(),
            subscribers: Vec::new(),
            media_type: track.media_type,
            active: true,
        };
        self.routes.insert(track.id.clone(), route);

        let _ = self.event_tx.send(RouterEvent::TrackPublished {
            user_id: user_id.to_string(),
            track_id: track.id.clone(),
            media_type: track.media_type,
        });

        info!("Publisher added: user={}, track={}, type={:?}",
              user_id, track.id, track.media_type);

        Ok(())
    }

    pub async fn remove_publisher(&self, track_id: &str) -> anyhow::Result<()> {
        if let Some((_, publisher)) = self.publishers.remove(track_id) {
            let pub_guard = publisher.read().await;
            let user_id = pub_guard.user_id.clone();
            drop(pub_guard);

            self.track_channels.remove(track_id);
            self.routes.remove(track_id);

            let _ = self.event_tx.send(RouterEvent::TrackUnpublished {
                user_id,
                track_id: track_id.to_string(),
            });

            info!("Publisher removed: track={}", track_id);
        }

        Ok(())
    }

    pub async fn add_subscriber(
        &self,
        subscriber_id: &str,
        user_id: &str,
        track_id: &str,
    ) -> anyhow::Result<broadcast::Receiver<Bytes>> {
        let config = SubscriberConfig::default();
        let subscriber = Subscriber::new(subscriber_id, user_id, track_id, config);

        self.subscribers.insert(
            format!("{}:{}", subscriber_id, track_id),
            Arc::new(RwLock::new(subscriber)),
        );

        if let Some(mut route) = self.routes.get_mut(track_id) {
            if route.subscribers.len() < self.config.max_subscribers_per_track {
                route.subscribers.push(subscriber_id.to_string());
            } else {
                return Err(anyhow::anyhow!("Max subscribers reached for track"));
            }
        }

        let rx = self.track_channels
            .get(track_id)
            .map(|tx| tx.subscribe())
            .ok_or_else(|| anyhow::anyhow!("Track not found: {}", track_id))?;

        let _ = self.event_tx.send(RouterEvent::SubscriberAdded {
            track_id: track_id.to_string(),
            subscriber_id: subscriber_id.to_string(),
        });

        debug!("Subscriber added: subscriber={}, track={}", subscriber_id, track_id);

        Ok(rx)
    }

    pub async fn remove_subscriber(&self, subscriber_id: &str, track_id: &str) {
        let key = format!("{}:{}", subscriber_id, track_id);
        self.subscribers.remove(&key);

        if let Some(mut route) = self.routes.get_mut(track_id) {
            route.subscribers.retain(|s| s != subscriber_id);
        }

        let _ = self.event_tx.send(RouterEvent::SubscriberRemoved {
            track_id: track_id.to_string(),
            subscriber_id: subscriber_id.to_string(),
        });

        debug!("Subscriber removed: subscriber={}, track={}", subscriber_id, track_id);
    }

    pub fn route_packet(&self, track_id: &str, packet: Bytes) -> usize {
        if let Some(tx) = self.track_channels.get(track_id) {
            let count = tx.receiver_count();
            if count > 0 {
                let _ = tx.send(packet.clone());

                let _ = self.event_tx.send(RouterEvent::PacketRouted {
                    source: track_id.to_string(),
                    targets: count,
                    bytes: packet.len(),
                });

                return count;
            }
        }
        0
    }

    pub fn route_audio_with_level(&self, track_id: &str, packet: Bytes, level_db: f32, user_id: &str) {
        if self.config.audio_level_observation {
            let mut should_emit = false;

            if let Some(mut current) = self.audio_levels.get_mut(user_id) {
                if (level_db - *current).abs() > 3.0 {
                    *current = level_db;
                    should_emit = true;
                }
            } else {
                self.audio_levels.insert(user_id.to_string(), level_db);
                should_emit = true;
            }

            if should_emit {
                let _ = self.event_tx.send(RouterEvent::AudioLevelChanged {
                    user_id: user_id.to_string(),
                    level_db,
                });
            }
        }

        self.route_packet(track_id, packet);
    }

    pub fn get_subscribers_for_user(&self, user_id: &str) -> Vec<String> {
        self.routes
            .iter()
            .filter(|r| r.source_user_id != user_id && r.active)
            .map(|r| r.source_track_id.clone())
            .collect()
    }

    pub fn get_n1_routes(&self, exclude_user_id: &str) -> Vec<RouteEntry> {
        self.routes
            .iter()
            .filter(|r| r.source_user_id != exclude_user_id && r.active)
            .map(|r| r.clone())
            .collect()
    }

    pub fn get_active_audio_tracks(&self) -> Vec<(String, String)> {
        self.routes
            .iter()
            .filter(|r| r.media_type == MediaType::Audio && r.active)
            .map(|r| (r.source_user_id.clone(), r.source_track_id.clone()))
            .collect()
    }

    pub fn get_dominant_speaker(&self) -> Option<String> {
        self.audio_levels
            .iter()
            .max_by(|a, b| a.value().partial_cmp(b.value()).unwrap_or(std::cmp::Ordering::Equal))
            .map(|entry| entry.key().clone())
    }

    pub fn get_stats(&self) -> RouterStats {
        RouterStats {
            room_id: self.room_id.clone(),
            publisher_count: self.publishers.len(),
            subscriber_count: self.subscribers.len(),
            route_count: self.routes.len(),
            active_routes: self.routes.iter().filter(|r| r.active).count(),
        }
    }

    pub fn room_id(&self) -> &str {
        &self.room_id
    }
}

#[derive(Debug, Clone)]
pub struct RouterStats {
    pub room_id: String,
    pub publisher_count: usize,
    pub subscriber_count: usize,
    pub route_count: usize,
    pub active_routes: usize,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::media::types::MediaTrack;

    #[tokio::test]
    async fn test_router_basic() {
        let config = RouterConfig::default();
        let router = SfuRouter::new("test-room", config);

        let track = MediaTrack::new_audio("stream1", "user1", "test-room", 12345);
        router.add_publisher("user1", track.clone()).await.unwrap();

        let stats = router.get_stats();
        assert_eq!(stats.publisher_count, 1);
        assert_eq!(stats.route_count, 1);
    }

    #[tokio::test]
    async fn test_n1_routing() {
        let config = RouterConfig::default();
        let router = SfuRouter::new("test-room", config);

        let track1 = MediaTrack::new_audio("stream1", "user1", "test-room", 12345);
        let track2 = MediaTrack::new_audio("stream2", "user2", "test-room", 12346);

        router.add_publisher("user1", track1).await.unwrap();
        router.add_publisher("user2", track2).await.unwrap();

        let routes_for_user1 = router.get_n1_routes("user1");
        assert_eq!(routes_for_user1.len(), 1);
        assert_eq!(routes_for_user1[0].source_user_id, "user2");

        let routes_for_user2 = router.get_n1_routes("user2");
        assert_eq!(routes_for_user2.len(), 1);
        assert_eq!(routes_for_user2[0].source_user_id, "user1");
    }
}
