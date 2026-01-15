#![allow(dead_code)]

use std::collections::HashMap;
use tokio::sync::broadcast;
use bytes::Bytes;
use tracing::debug;

use crate::media::types::MediaType;

#[derive(Debug, Clone)]
pub struct TrackSubscription {
    pub track_id: String,
    pub subscriber_id: String,
    pub media_type: MediaType,
    pub layer: Option<u8>,
    pub paused: bool,
}

#[derive(Debug, Clone)]
pub struct PacketInfo {
    pub sequence: u16,
    pub timestamp: u32,
    pub marker: bool,
    pub payload_type: u8,
    pub layer: Option<u8>,
}

struct TrackState {
    track_id: String,
    media_type: MediaType,
    publisher_id: String,
    tx: broadcast::Sender<(Bytes, PacketInfo)>,
    last_sequence: u16,
    last_timestamp: u32,
    packets_routed: u64,
    bytes_routed: u64,
}

pub struct TrackRouter {
    tracks: HashMap<String, TrackState>,
    subscriptions: HashMap<String, Vec<TrackSubscription>>,
}

impl TrackRouter {
    pub fn new() -> Self {
        Self {
            tracks: HashMap::new(),
            subscriptions: HashMap::new(),
        }
    }

    pub fn add_track(
        &mut self,
        track_id: &str,
        publisher_id: &str,
        media_type: MediaType,
        buffer_size: usize,
    ) -> broadcast::Sender<(Bytes, PacketInfo)> {
        let (tx, _) = broadcast::channel(buffer_size);

        let state = TrackState {
            track_id: track_id.to_string(),
            media_type,
            publisher_id: publisher_id.to_string(),
            tx: tx.clone(),
            last_sequence: 0,
            last_timestamp: 0,
            packets_routed: 0,
            bytes_routed: 0,
        };

        self.tracks.insert(track_id.to_string(), state);
        self.subscriptions.insert(track_id.to_string(), Vec::new());

        tx
    }

    pub fn remove_track(&mut self, track_id: &str) {
        self.tracks.remove(track_id);
        self.subscriptions.remove(track_id);
    }

    pub fn subscribe(
        &mut self,
        track_id: &str,
        subscriber_id: &str,
        layer: Option<u8>,
    ) -> Option<broadcast::Receiver<(Bytes, PacketInfo)>> {
        let track = self.tracks.get(track_id)?;

        let subscription = TrackSubscription {
            track_id: track_id.to_string(),
            subscriber_id: subscriber_id.to_string(),
            media_type: track.media_type,
            layer,
            paused: false,
        };

        if let Some(subs) = self.subscriptions.get_mut(track_id) {
            if !subs.iter().any(|s| s.subscriber_id == subscriber_id) {
                subs.push(subscription);
            }
        }

        Some(track.tx.subscribe())
    }

    pub fn unsubscribe(&mut self, track_id: &str, subscriber_id: &str) {
        if let Some(subs) = self.subscriptions.get_mut(track_id) {
            subs.retain(|s| s.subscriber_id != subscriber_id);
        }
    }

    pub fn pause_subscription(&mut self, track_id: &str, subscriber_id: &str) {
        if let Some(subs) = self.subscriptions.get_mut(track_id) {
            for sub in subs.iter_mut() {
                if sub.subscriber_id == subscriber_id {
                    sub.paused = true;
                    break;
                }
            }
        }
    }

    pub fn resume_subscription(&mut self, track_id: &str, subscriber_id: &str) {
        if let Some(subs) = self.subscriptions.get_mut(track_id) {
            for sub in subs.iter_mut() {
                if sub.subscriber_id == subscriber_id {
                    sub.paused = false;
                    break;
                }
            }
        }
    }

    pub fn set_preferred_layer(&mut self, track_id: &str, subscriber_id: &str, layer: u8) {
        if let Some(subs) = self.subscriptions.get_mut(track_id) {
            for sub in subs.iter_mut() {
                if sub.subscriber_id == subscriber_id {
                    sub.layer = Some(layer);
                    break;
                }
            }
        }
    }

    pub fn route_packet(&mut self, track_id: &str, packet: Bytes, info: PacketInfo) -> usize {
        if let Some(track) = self.tracks.get_mut(track_id) {
            if info.sequence != 0 {
                let expected = track.last_sequence.wrapping_add(1);
                if info.sequence != expected && track.packets_routed > 0 {
                    let gap = info.sequence.wrapping_sub(track.last_sequence);
                    if gap > 1 && gap < 1000 {
                        debug!("Sequence gap detected: expected {}, got {} (gap: {})",
                               expected, info.sequence, gap);
                    }
                }
                track.last_sequence = info.sequence;
            }

            track.last_timestamp = info.timestamp;
            track.packets_routed += 1;
            track.bytes_routed += packet.len() as u64;

            let receiver_count = track.tx.receiver_count();
            if receiver_count > 0 {
                let _ = track.tx.send((packet, info));
            }

            return receiver_count;
        }

        0
    }

    pub fn get_track_stats(&self, track_id: &str) -> Option<TrackRouterStats> {
        self.tracks.get(track_id).map(|t| TrackRouterStats {
            track_id: t.track_id.clone(),
            publisher_id: t.publisher_id.clone(),
            media_type: t.media_type,
            subscriber_count: self.subscriptions.get(track_id).map(|s| s.len()).unwrap_or(0),
            packets_routed: t.packets_routed,
            bytes_routed: t.bytes_routed,
            last_sequence: t.last_sequence,
        })
    }

    pub fn get_subscriptions(&self, track_id: &str) -> Vec<TrackSubscription> {
        self.subscriptions.get(track_id).cloned().unwrap_or_default()
    }

    pub fn get_subscriber_tracks(&self, subscriber_id: &str) -> Vec<String> {
        self.subscriptions
            .iter()
            .filter(|(_, subs)| subs.iter().any(|s| s.subscriber_id == subscriber_id))
            .map(|(track_id, _)| track_id.clone())
            .collect()
    }

    pub fn get_all_tracks(&self) -> Vec<String> {
        self.tracks.keys().cloned().collect()
    }

    pub fn track_count(&self) -> usize {
        self.tracks.len()
    }
}

impl Default for TrackRouter {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Debug, Clone)]
pub struct TrackRouterStats {
    pub track_id: String,
    pub publisher_id: String,
    pub media_type: MediaType,
    pub subscriber_count: usize,
    pub packets_routed: u64,
    pub bytes_routed: u64,
    pub last_sequence: u16,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_track_router_basic() {
        let mut router = TrackRouter::new();

        let tx = router.add_track("track1", "user1", MediaType::Audio, 256);
        assert_eq!(router.track_count(), 1);

        let rx = router.subscribe("track1", "sub1", None);
        assert!(rx.is_some());

        let info = PacketInfo {
            sequence: 1,
            timestamp: 1000,
            marker: false,
            payload_type: 111,
            layer: None,
        };

        let count = router.route_packet("track1", Bytes::from_static(b"test"), info);
        assert_eq!(count, 1);
    }

    #[test]
    fn test_multiple_subscribers() {
        let mut router = TrackRouter::new();

        router.add_track("track1", "user1", MediaType::Video, 256);
        router.subscribe("track1", "sub1", Some(2));
        router.subscribe("track1", "sub2", Some(1));
        router.subscribe("track1", "sub3", None);

        let subs = router.get_subscriptions("track1");
        assert_eq!(subs.len(), 3);

        let info = PacketInfo {
            sequence: 1,
            timestamp: 1000,
            marker: true,
            payload_type: 96,
            layer: Some(2),
        };

        let count = router.route_packet("track1", Bytes::from_static(b"frame"), info);
        assert_eq!(count, 3);
    }

    #[test]
    fn test_pause_resume() {
        let mut router = TrackRouter::new();

        router.add_track("track1", "user1", MediaType::Audio, 256);
        router.subscribe("track1", "sub1", None);

        router.pause_subscription("track1", "sub1");
        let subs = router.get_subscriptions("track1");
        assert!(subs[0].paused);

        router.resume_subscription("track1", "sub1");
        let subs = router.get_subscriptions("track1");
        assert!(!subs[0].paused);
    }

    #[test]
    fn test_unsubscribe() {
        let mut router = TrackRouter::new();

        router.add_track("track1", "user1", MediaType::Audio, 256);
        router.subscribe("track1", "sub1", None);
        router.subscribe("track1", "sub2", None);

        assert_eq!(router.get_subscriptions("track1").len(), 2);

        router.unsubscribe("track1", "sub1");
        assert_eq!(router.get_subscriptions("track1").len(), 1);
        assert_eq!(router.get_subscriptions("track1")[0].subscriber_id, "sub2");
    }
}
