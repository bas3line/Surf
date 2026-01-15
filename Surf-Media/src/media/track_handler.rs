#![allow(dead_code)]

use std::sync::Arc;
use tokio::sync::mpsc;
use webrtc::track::track_remote::TrackRemote;
use webrtc::rtp_transceiver::rtp_codec::RTPCodecType;
use anyhow::Result;
use tracing::{info, warn, debug};
use bytes::Bytes;

use super::types::*;

/// Handler for processing individual media tracks
pub struct TrackHandler {
    track: Arc<TrackRemote>,
    track_info: MediaTrack,
    audio_tx: Option<mpsc::Sender<AudioFrame>>,
    video_tx: Option<mpsc::Sender<VideoFrame>>,
    rtp_tx: Option<mpsc::Sender<RtpPacket>>,
}

impl TrackHandler {
    pub fn new(
        track: Arc<TrackRemote>,
        track_info: MediaTrack,
    ) -> Self {
        Self {
            track,
            track_info,
            audio_tx: None,
            video_tx: None,
            rtp_tx: None,
        }
    }

    /// Set channel for decoded audio frames
    pub fn with_audio_channel(mut self, tx: mpsc::Sender<AudioFrame>) -> Self {
        self.audio_tx = Some(tx);
        self
    }

    /// Set channel for decoded video frames
    pub fn with_video_channel(mut self, tx: mpsc::Sender<VideoFrame>) -> Self {
        self.video_tx = Some(tx);
        self
    }

    /// Set channel for raw RTP packets
    pub fn with_rtp_channel(mut self, tx: mpsc::Sender<RtpPacket>) -> Self {
        self.rtp_tx = Some(tx);
        self
    }

    /// Start processing the track
    pub async fn run(self) -> Result<()> {
        let track = self.track;
        let track_info = self.track_info;
        let kind = track.kind();

        info!(
            "Starting track handler for track {} ({})",
            track_info.id,
            track_info.media_type.as_str()
        );

        let mut buf = vec![0u8; 1500];
        let mut opus_decoder = if kind == RTPCodecType::Audio {
            Some(OpusDecoder::new()?)
        } else {
            None
        };

        loop {
            match track.read(&mut buf).await {
                Ok((packet, _attributes)) => {
                    let rtp_data = Bytes::copy_from_slice(&packet.payload);

                    if rtp_data.is_empty() {
                        debug!("Track {} received empty packet", track_info.id);
                        continue;
                    }

                    // Create RTP packet wrapper for internal use
                    let rtp_packet = RtpPacket {
                        ssrc: packet.header.ssrc,
                        payload_type: packet.header.payload_type,
                        sequence_number: packet.header.sequence_number,
                        timestamp: packet.header.timestamp,
                        payload: rtp_data.clone(),
                        received_at: std::time::Instant::now(),
                    };

                    // Send raw RTP if channel exists
                    if let Some(ref tx) = self.rtp_tx {
                        let _ = tx.send(rtp_packet.clone()).await;
                    }

                    // Decode audio
                    if kind == RTPCodecType::Audio {
                        if let Some(ref mut decoder) = opus_decoder {
                            if let Some(ref tx) = self.audio_tx {
                                if let Ok(samples) = decoder.decode(&rtp_packet.payload) {
                                    let frame = AudioFrame {
                                        track_id: track_info.id.clone(),
                                        user_id: track_info.user_id.clone(),
                                        timestamp: rtp_packet.timestamp as u64,
                                        samples,
                                        sample_rate: 48000,
                                        channels: 2,
                                    };
                                    let _ = tx.send(frame).await;
                                }
                            }
                        }
                    }

                    // Video frame handling would go here
                    // For now we just forward raw RTP
                }
                Err(e) => {
                    warn!("Track {} read error: {}", track_info.id, e);
                    break;
                }
            }
        }

        info!("Track handler for {} ended", track_info.id);
        Ok(())
    }
}

/// Parse RTP packet header
fn parse_rtp_packet(data: &Bytes) -> Option<RtpPacket> {
    if data.len() < 12 {
        return None;
    }

    let version = (data[0] >> 6) & 0x03;
    if version != 2 {
        return None;
    }

    let padding = (data[0] >> 5) & 0x01;
    let extension = (data[0] >> 4) & 0x01;
    let cc = data[0] & 0x0F;

    let payload_type = data[1] & 0x7F;
    let sequence_number = u16::from_be_bytes([data[2], data[3]]);
    let timestamp = u32::from_be_bytes([data[4], data[5], data[6], data[7]]);
    let ssrc = u32::from_be_bytes([data[8], data[9], data[10], data[11]]);

    // Calculate header length
    let mut header_len = 12 + (cc as usize * 4);

    // Handle extension
    if extension == 1 && data.len() >= header_len + 4 {
        let ext_len = u16::from_be_bytes([data[header_len + 2], data[header_len + 3]]) as usize;
        header_len += 4 + (ext_len * 4);
    }

    if data.len() <= header_len {
        return None;
    }

    let mut payload_end = data.len();

    // Handle padding
    if padding == 1 {
        let padding_len = data[data.len() - 1] as usize;
        payload_end = payload_end.saturating_sub(padding_len);
    }

    if payload_end <= header_len {
        return None;
    }

    Some(RtpPacket {
        ssrc,
        payload_type,
        sequence_number,
        timestamp,
        payload: data.slice(header_len..payload_end),
        received_at: std::time::Instant::now(),
    })
}

/// Simple Opus decoder wrapper
struct OpusDecoder {
    sample_rate: u32,
    channels: u8,
    // In production, this would use the opus crate
}

impl OpusDecoder {
    fn new() -> Result<Self> {
        Ok(Self {
            sample_rate: 48000,
            channels: 2,
        })
    }

    fn decode(&mut self, _opus_data: &Bytes) -> Result<Vec<i16>> {
        // In production, this would decode Opus to PCM
        // For now, return empty samples as placeholder
        // The actual implementation would use the opus crate:
        //
        // let mut output = vec![0i16; 960 * self.channels as usize];
        // let samples = self.decoder.decode(opus_data, &mut output, false)?;
        // output.truncate(samples * self.channels as usize);
        // Ok(output)

        Ok(Vec::new())
    }
}

/// Jitter buffer for reordering RTP packets
pub struct JitterBuffer {
    packets: std::collections::BTreeMap<u16, RtpPacket>,
    next_seq: u16,
    max_delay_ms: u32,
    sample_rate: u32,
}

impl JitterBuffer {
    pub fn new(max_delay_ms: u32, sample_rate: u32) -> Self {
        Self {
            packets: std::collections::BTreeMap::new(),
            next_seq: 0,
            max_delay_ms,
            sample_rate,
        }
    }

    pub fn push(&mut self, packet: RtpPacket) {
        self.packets.insert(packet.sequence_number, packet);

        // Remove old packets
        let max_packets = (self.max_delay_ms * self.sample_rate / 1000 / 960) as usize;
        while self.packets.len() > max_packets {
            if let Some(first_key) = self.packets.keys().next().copied() {
                self.packets.remove(&first_key);
            }
        }
    }

    pub fn pop(&mut self) -> Option<RtpPacket> {
        if let Some(packet) = self.packets.remove(&self.next_seq) {
            self.next_seq = self.next_seq.wrapping_add(1);
            Some(packet)
        } else if !self.packets.is_empty() {
            // Skip missing packet after timeout
            if let Some(&first_seq) = self.packets.keys().next() {
                let gap = first_seq.wrapping_sub(self.next_seq);
                if gap > 10 {
                    // debug!("Too many missing packets, skipping ahead to {}", first_seq);
                    // Too many missing, skip ahead
                    self.next_seq = first_seq;
                    return self.pop();
                }
            }
            None
        } else {
            None
        }
        
    }

    pub fn len(&self) -> usize {
        self.packets.len()
    }

    pub fn is_empty(&self) -> bool {
        self.packets.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rtp_parsing() {
        // Valid RTP packet
        let rtp_data = Bytes::from(vec![
            0x80, 0x60, // V=2, PT=96
            0x00, 0x01, // Seq=1
            0x00, 0x00, 0x00, 0xa0, // Timestamp
            0x12, 0x34, 0x56, 0x78, // SSRC
            0x01, 0x02, 0x03, 0x04, // Payload
        ]);

        let packet = parse_rtp_packet(&rtp_data).unwrap();
        assert_eq!(packet.sequence_number, 1);
        assert_eq!(packet.payload_type, 96);
        assert_eq!(packet.ssrc, 0x12345678);
        assert_eq!(packet.payload.len(), 4);
    }

    #[test]
    fn test_jitter_buffer() {
        let mut jb = JitterBuffer::new(100, 48000);

        // Add packets out of order
        let packet2 = RtpPacket {
            ssrc: 1,
            payload_type: 111,
            sequence_number: 2,
            timestamp: 1920,
            payload: Bytes::new(),
            received_at: std::time::Instant::now(),
        };

        let packet1 = RtpPacket {
            ssrc: 1,
            payload_type: 111,
            sequence_number: 1,
            timestamp: 960,
            payload: Bytes::new(),
            received_at: std::time::Instant::now(),
        };

        let packet0 = RtpPacket {
            ssrc: 1,
            payload_type: 111,
            sequence_number: 0,
            timestamp: 0,
            payload: Bytes::new(),
            received_at: std::time::Instant::now(),
        };

        jb.push(packet2);
        jb.push(packet0);
        jb.push(packet1);

        assert_eq!(jb.len(), 3);

        // Should come out in order
        assert_eq!(jb.pop().unwrap().sequence_number, 0);
        assert_eq!(jb.pop().unwrap().sequence_number, 1);
        assert_eq!(jb.pop().unwrap().sequence_number, 2);
        assert!(jb.pop().is_none());
    }
}
