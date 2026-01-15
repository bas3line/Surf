#![allow(dead_code)]

use std::collections::{BTreeMap, VecDeque};
use std::time::{Duration, Instant};
use bytes::Bytes;

#[derive(Debug, Clone)]
pub struct JitterBufferConfig {
    pub min_delay_ms: u32,
    pub max_delay_ms: u32,
    pub target_delay_ms: u32,
    pub max_packets: usize,
    pub clock_rate: u32,
    pub adaptive: bool,
    pub nack_enabled: bool,
}

impl Default for JitterBufferConfig {
    fn default() -> Self {
        Self {
            min_delay_ms: 20,
            max_delay_ms: 200,
            target_delay_ms: 50,
            max_packets: 500,
            clock_rate: 48000,
            adaptive: true,
            nack_enabled: true,
        }
    }
}

#[derive(Debug, Clone)]
pub struct JitterPacket {
    pub sequence: u16,
    pub timestamp: u32,
    pub payload: Bytes,
    pub received_at: Instant,
    pub marker: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PlayoutDecision {
    Play(u16),
    Wait,
    Skip(u16),
    Nack(u16),
    Plc,
}

#[derive(Debug, Clone, Default)]
pub struct JitterStats {
    pub packets_received: u64,
    pub packets_played: u64,
    pub packets_lost: u64,
    pub packets_late: u64,
    pub packets_duplicate: u64,
    pub nacks_sent: u64,
    pub plc_frames: u64,
    pub current_delay_ms: u32,
    pub jitter_ms: f32,
    pub buffer_size: usize,
}

pub struct JitterBuffer {
    config: JitterBufferConfig,
    packets: BTreeMap<u16, JitterPacket>,
    next_sequence: Option<u16>,
    last_played_timestamp: Option<u32>,
    last_played_time: Option<Instant>,
    jitter_estimate: f32,
    delay_estimate: f32,
    stats: JitterStats,
    nack_list: VecDeque<(u16, Instant)>,
    sequence_history: VecDeque<u16>,
}

impl JitterBuffer {
    pub fn new(config: JitterBufferConfig) -> Self {
        Self {
            delay_estimate: config.target_delay_ms as f32,
            config,
            packets: BTreeMap::new(),
            next_sequence: None,
            last_played_timestamp: None,
            last_played_time: None,
            jitter_estimate: 0.0,
            stats: JitterStats::default(),
            nack_list: VecDeque::with_capacity(100),
            sequence_history: VecDeque::with_capacity(1000),
        }
    }

    pub fn push(&mut self, packet: JitterPacket) {
        self.stats.packets_received += 1;

        if self.sequence_history.contains(&packet.sequence) {
            self.stats.packets_duplicate += 1;
            return;
        }

        self.sequence_history.push_back(packet.sequence);
        if self.sequence_history.len() > 1000 {
            self.sequence_history.pop_front();
        }

        if let Some(last_ts) = self.last_played_timestamp {
            let ts_diff = packet.timestamp.wrapping_sub(last_ts);
            let expected_interval = (ts_diff as f64 / self.config.clock_rate as f64) * 1000.0;

            if let Some(last_time) = self.last_played_time {
                let actual_interval = last_time.elapsed().as_secs_f64() * 1000.0;
                let jitter = (actual_interval - expected_interval).abs() as f32;

                self.jitter_estimate = self.jitter_estimate * 0.9375 + jitter * 0.0625;
            }
        }

        if self.next_sequence.is_none() {
            self.next_sequence = Some(packet.sequence);
        }

        if self.packets.len() >= self.config.max_packets {
            if let Some((&oldest_seq, _)) = self.packets.iter().next() {
                self.packets.remove(&oldest_seq);
                self.stats.packets_late += 1;
            }
        }

        self.nack_list.retain(|(seq, _)| *seq != packet.sequence);

        self.packets.insert(packet.sequence, packet);

        if self.config.adaptive {
            self.adapt_delay();
        }
    }

    pub fn pop(&mut self) -> Option<JitterPacket> {
        let next_seq = self.next_sequence?;

        if let Some(packet) = self.packets.remove(&next_seq) {
            self.next_sequence = Some(next_seq.wrapping_add(1));
            self.last_played_timestamp = Some(packet.timestamp);
            self.last_played_time = Some(Instant::now());
            self.stats.packets_played += 1;
            self.stats.buffer_size = self.packets.len();
            Some(packet)
        } else {
            None
        }
    }

    pub fn decision(&mut self) -> PlayoutDecision {
        let next_seq = match self.next_sequence {
            Some(s) => s,
            None => return PlayoutDecision::Wait,
        };

        if let Some(packet) = self.packets.get(&next_seq) {
            let buffered_time = packet.received_at.elapsed().as_millis() as u32;

            if buffered_time >= self.delay_estimate as u32 {
                return PlayoutDecision::Play(next_seq);
            } else {
                return PlayoutDecision::Wait;
            }
        }

        let buffer_time = self.buffer_time_ms();
        if buffer_time > self.config.max_delay_ms {
            if let Some((&first_seq, _)) = self.packets.iter().next() {
                self.next_sequence = Some(first_seq);
                self.stats.packets_lost += 1;
                return PlayoutDecision::Skip(next_seq);
            }
        }

        if self.config.nack_enabled {
            let already_nacked = self.nack_list.iter().any(|(s, _)| *s == next_seq);
            if !already_nacked {
                self.nack_list.push_back((next_seq, Instant::now()));
                self.stats.nacks_sent += 1;
                return PlayoutDecision::Nack(next_seq);
            }

            let nack_timeout = Duration::from_millis(50);
            if let Some((_, nack_time)) = self.nack_list.iter().find(|(s, _)| *s == next_seq) {
                if nack_time.elapsed() > nack_timeout {
                    self.next_sequence = Some(next_seq.wrapping_add(1));
                    self.stats.packets_lost += 1;
                    self.stats.plc_frames += 1;
                    return PlayoutDecision::Plc;
                }
            }
        } else {
            if self.packets.len() > 0 {
                self.stats.plc_frames += 1;
                return PlayoutDecision::Plc;
            }
        }

        PlayoutDecision::Wait
    }

    pub fn get_nack_list(&self) -> Vec<u16> {
        self.nack_list.iter().map(|(seq, _)| *seq).collect()
    }

    fn adapt_delay(&mut self) {
        let target = self.jitter_estimate * 2.0 + self.config.min_delay_ms as f32;
        let target = target.clamp(
            self.config.min_delay_ms as f32,
            self.config.max_delay_ms as f32,
        );

        self.delay_estimate = self.delay_estimate * 0.95 + target * 0.05;
        self.stats.current_delay_ms = self.delay_estimate as u32;
        self.stats.jitter_ms = self.jitter_estimate;
    }

    fn buffer_time_ms(&self) -> u32 {
        if self.packets.is_empty() {
            return 0;
        }

        let oldest = self.packets.values().next().map(|p| p.received_at);
        let newest = self.packets.values().last().map(|p| p.received_at);

        match (oldest, newest) {
            (Some(o), Some(n)) => n.duration_since(o).as_millis() as u32,
            _ => 0,
        }
    }

    pub fn size(&self) -> usize {
        self.packets.len()
    }

    pub fn is_empty(&self) -> bool {
        self.packets.is_empty()
    }

    pub fn flush(&mut self) {
        self.packets.clear();
        self.next_sequence = None;
        self.last_played_timestamp = None;
        self.last_played_time = None;
        self.nack_list.clear();
    }

    pub fn stats(&self) -> &JitterStats {
        &self.stats
    }

    pub fn delay_ms(&self) -> u32 {
        self.delay_estimate as u32
    }

    pub fn jitter_ms(&self) -> f32 {
        self.jitter_estimate
    }

    pub fn set_target_delay(&mut self, delay_ms: u32) {
        self.delay_estimate = delay_ms.clamp(
            self.config.min_delay_ms,
            self.config.max_delay_ms,
        ) as f32;
    }
}

pub struct VideoJitterBuffer {
    config: JitterBufferConfig,
    frames: BTreeMap<u32, VideoFrame>,
    next_timestamp: Option<u32>,
    stats: JitterStats,
}

struct VideoFrame {
    timestamp: u32,
    packets: Vec<JitterPacket>,
    complete: bool,
    is_keyframe: bool,
    received_at: Instant,
}

impl VideoJitterBuffer {
    pub fn new(config: JitterBufferConfig) -> Self {
        Self {
            config,
            frames: BTreeMap::new(),
            next_timestamp: None,
            stats: JitterStats::default(),
        }
    }

    pub fn push(&mut self, packet: JitterPacket, is_keyframe: bool) {
        self.stats.packets_received += 1;

        let timestamp = packet.timestamp;
        let is_last = packet.marker;
        let packet_seq = packet.sequence;

        let frame = self.frames.entry(timestamp).or_insert_with(|| {
            VideoFrame {
                timestamp,
                packets: Vec::new(),
                complete: false,
                is_keyframe,
                received_at: Instant::now(),
            }
        });

        if !frame.packets.iter().any(|p| p.sequence == packet_seq) {
            frame.packets.push(packet);

            if is_last {
                frame.packets.sort_by_key(|p| p.sequence);
                frame.complete = Self::check_frame_complete_static(&frame.packets);
            }
        }

        if self.next_timestamp.is_none() && is_keyframe {
            self.next_timestamp = Some(self.frames.keys().next().copied().unwrap_or(0));
        }

        while self.frames.len() > self.config.max_packets / 10 {
            if let Some((&oldest_ts, _)) = self.frames.iter().next() {
                self.frames.remove(&oldest_ts);
            }
        }
    }

    fn check_frame_complete_static(packets: &[JitterPacket]) -> bool {
        if packets.is_empty() {
            return false;
        }

        let has_marker = packets.last().map(|p| p.marker).unwrap_or(false);
        if !has_marker {
            return false;
        }

        let first_seq = packets.first().unwrap().sequence;
        let last_seq = packets.last().unwrap().sequence;
        let expected_count = last_seq.wrapping_sub(first_seq) as usize + 1;

        packets.len() == expected_count
    }

    pub fn pop(&mut self) -> Option<Vec<JitterPacket>> {
        let next_ts = self.next_timestamp?;

        if let Some(frame) = self.frames.get(&next_ts) {
            if !frame.complete {
                let buffered_time = frame.received_at.elapsed().as_millis() as u32;
                if buffered_time < self.config.max_delay_ms {
                    return None;
                }
            }
        }

        if let Some(frame) = self.frames.remove(&next_ts) {
            let timestamps: Vec<_> = self.frames.keys().copied().collect();
            self.next_timestamp = timestamps.into_iter()
                .find(|&ts| ts > next_ts);

            self.stats.packets_played += frame.packets.len() as u64;
            Some(frame.packets)
        } else {
            None
        }
    }

    pub fn has_keyframe(&self) -> bool {
        self.frames.values().any(|f| f.is_keyframe && f.complete)
    }

    pub fn flush(&mut self) {
        self.frames.clear();
        self.next_timestamp = None;
    }

    pub fn flush_until_keyframe(&mut self) {
        let keyframe_ts = self.frames.iter()
            .find(|(_, f)| f.is_keyframe && f.complete)
            .map(|(&ts, _)| ts);

        if let Some(ts) = keyframe_ts {
            self.frames.retain(|&frame_ts, _| frame_ts >= ts);
            self.next_timestamp = Some(ts);
        }
    }

    pub fn stats(&self) -> &JitterStats {
        &self.stats
    }

    pub fn frame_count(&self) -> usize {
        self.frames.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_packet(seq: u16, ts: u32, marker: bool) -> JitterPacket {
        JitterPacket {
            sequence: seq,
            timestamp: ts,
            payload: Bytes::from_static(b"test"),
            received_at: Instant::now(),
            marker,
        }
    }

    #[test]
    fn test_jitter_buffer_basic() {
        let config = JitterBufferConfig::default();
        let mut buffer = JitterBuffer::new(config);

        assert!(buffer.is_empty());

        buffer.push(make_packet(1, 1000, false));
        buffer.push(make_packet(2, 2000, false));
        buffer.push(make_packet(3, 3000, false));

        assert_eq!(buffer.size(), 3);
    }

    #[test]
    fn test_jitter_buffer_ordering() {
        let config = JitterBufferConfig {
            target_delay_ms: 0,
            min_delay_ms: 0,
            ..Default::default()
        };
        let mut buffer = JitterBuffer::new(config);

        buffer.push(make_packet(3, 3000, false));
        buffer.push(make_packet(1, 1000, false));
        buffer.push(make_packet(2, 2000, false));

        std::thread::sleep(std::time::Duration::from_millis(10));

        let p1 = buffer.pop().unwrap();
        assert_eq!(p1.sequence, 1);

        let p2 = buffer.pop().unwrap();
        assert_eq!(p2.sequence, 2);

        let p3 = buffer.pop().unwrap();
        assert_eq!(p3.sequence, 3);
    }

    #[test]
    fn test_duplicate_rejection() {
        let config = JitterBufferConfig::default();
        let mut buffer = JitterBuffer::new(config);

        buffer.push(make_packet(1, 1000, false));
        buffer.push(make_packet(1, 1000, false));
        buffer.push(make_packet(1, 1000, false));

        assert_eq!(buffer.size(), 1);
        assert_eq!(buffer.stats().packets_duplicate, 2);
    }

    #[test]
    fn test_nack_generation() {
        let config = JitterBufferConfig {
            nack_enabled: true,
            ..Default::default()
        };
        let mut buffer = JitterBuffer::new(config);

        buffer.push(make_packet(1, 1000, false));
        buffer.push(make_packet(3, 3000, false));

        std::thread::sleep(std::time::Duration::from_millis(60));

        buffer.pop();

        let decision = buffer.decision();
        assert!(matches!(decision, PlayoutDecision::Nack(2)));
    }

    #[test]
    fn test_video_frame_assembly() {
        let config = JitterBufferConfig::default();
        let mut buffer = VideoJitterBuffer::new(config);

        buffer.push(make_packet(1, 1000, false), true);
        buffer.push(make_packet(2, 1000, false), true);
        buffer.push(make_packet(3, 1000, true), true);

        std::thread::sleep(std::time::Duration::from_millis(210));

        let frame = buffer.pop();
        assert!(frame.is_some());
        assert_eq!(frame.unwrap().len(), 3);
    }
}
