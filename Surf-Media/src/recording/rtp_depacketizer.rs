/// RTP Depacketizer - Extracts raw codec data from RTP payloads
/// 
/// WebRTC sends video/audio in RTP format with codec-specific payload descriptors.
/// This module strips those headers to get the raw encoded data.

use bytes::{Bytes, BytesMut};
use tracing::debug;

/// VP8 RTP Payload Descriptor Parser
/// Based on RFC 7741
pub struct Vp8Depacketizer {
    frame_buffer: BytesMut,
    is_frame_complete: bool,
}

impl Default for Vp8Depacketizer {
    fn default() -> Self {
        Self::new()
    }
}

impl Vp8Depacketizer {
    pub fn new() -> Self {
        Self {
            frame_buffer: BytesMut::new(),
            is_frame_complete: false,
        }
    }
    
    /// Process an RTP payload and extract VP8 data
    /// Returns Some(frame) when a complete frame is available
    pub fn depacketize(&mut self, payload: &[u8]) -> Option<Bytes> {
        if payload.is_empty() {
            return None;
        }
        
        // VP8 Payload Descriptor (RFC 7741)
        // Required header:
        //  0 1 2 3 4 5 6 7
        // +-+-+-+-+-+-+-+-+
        // |X|R|N|S|R| PID |
        // +-+-+-+-+-+-+-+-+
        // X: Extension bit
        // R: Reserved
        // N: Non-reference frame
        // S: Start of VP8 partition
        // PID: Partition ID
        
        let first_byte = payload[0];
        let has_extension = (first_byte & 0x80) != 0;
        let is_start = (first_byte & 0x10) != 0;
        
        let mut offset = 1;
        
        // Optional extension header
        if has_extension {
            if payload.len() <= offset {
                return None;
            }
            let ext_byte = payload[offset];
            offset += 1;

            // I bit - PictureID present
            if (ext_byte & 0x80) != 0 {
                if payload.len() <= offset {
                    return None;
                }
                let pic_id = payload[offset];
                offset += 1;
                // M bit - extended PictureID
                if (pic_id & 0x80) != 0 {
                    if payload.len() <= offset {
                        return None;
                    }
                    offset += 1;
                }
            }

            // L bit - TL0PICIDX present
            if (ext_byte & 0x40) != 0 {
                if payload.len() <= offset {
                    return None;
                }
                offset += 1;
            }

            // T or K bit - TID/KEYIDX present
            if (ext_byte & 0x20) != 0 || (ext_byte & 0x10) != 0 {
                if payload.len() <= offset {
                    return None;
                }
                offset += 1;
            }
        }
        
        if offset >= payload.len() {
            return None;
        }
        
        // Extract VP8 payload data
        let vp8_data = &payload[offset..];
        
        if is_start {
            // Start of new frame - clear buffer
            self.frame_buffer.clear();
            self.is_frame_complete = false;
        }
        
        // Return only the new data from this packet (not the accumulated buffer)
        // The muxer handles frame accumulation via extend_from_slice
        // We still track frame_buffer internally for proper frame boundary detection
        self.frame_buffer.extend_from_slice(vp8_data);
        
        // Return the depacketized payload data from this packet only
        if !vp8_data.is_empty() {
            Some(Bytes::copy_from_slice(vp8_data))
        } else {
            None
        }
    }
    
    /// Get a complete frame if available
    #[allow(dead_code)]
    pub fn get_frame(&mut self) -> Option<Bytes> {
        if self.is_frame_complete && !self.frame_buffer.is_empty() {
            let frame = self.frame_buffer.clone().freeze();
            self.frame_buffer.clear();
            self.is_frame_complete = false;
            Some(frame)
        } else {
            None
        }
    }
    
    /// Mark the current frame as complete (called when RTP marker bit is set)
    #[allow(dead_code)]
    pub fn mark_complete(&mut self) {
        self.is_frame_complete = true;
    }
}

/// VP9 RTP Payload Descriptor Parser
/// Based on draft-ietf-payload-vp9
pub struct Vp9Depacketizer {
    frame_buffer: BytesMut,
}

impl Default for Vp9Depacketizer {
    fn default() -> Self {
        Self::new()
    }
}

impl Vp9Depacketizer {
    pub fn new() -> Self {
        Self {
            frame_buffer: BytesMut::new(),
        }
    }
    
    /// Process an RTP payload and extract VP9 data
    pub fn depacketize(&mut self, payload: &[u8]) -> Option<Bytes> {
        if payload.is_empty() {
            return None;
        }
        
        // VP9 Payload Descriptor
        //  0 1 2 3 4 5 6 7
        // +-+-+-+-+-+-+-+-+
        // |I|P|L|F|B|E|V|Z|
        // +-+-+-+-+-+-+-+-+
        
        let first_byte = payload[0];
        let has_picture_id = (first_byte & 0x80) != 0;
        let has_layer_indices = (first_byte & 0x20) != 0;
        let is_flexible = (first_byte & 0x10) != 0;
        let is_start = (first_byte & 0x08) != 0;
        let has_scalability = (first_byte & 0x02) != 0;
        
        let mut offset = 1;
        
        // Picture ID
        if has_picture_id && payload.len() > offset {
            let pic_id = payload[offset];
            offset += 1;
            // Extended picture ID
            if (pic_id & 0x80) != 0 && payload.len() > offset {
                offset += 1;
            }
        }
        
        // Layer indices
        if has_layer_indices && payload.len() > offset {
            offset += 1;
            if !is_flexible && payload.len() > offset {
                offset += 1;
            }
        }
        
        // Reference indices (flexible mode)
        // Per RFC 9628, each P_DIFF byte has the N (continuation) bit as the MSB (bit 7, mask 0x80)
        // N=1 means more P_DIFF values follow, N=0 means this is the last one
        if is_flexible && (first_byte & 0x40) != 0 {
            while payload.len() > offset {
                let ref_byte = payload[offset];
                offset += 1;
                // Check MSB (bit 7) for continuation - N=0 means last P_DIFF
                if (ref_byte & 0x80) == 0 {
                    break;
                }
            }
        }
        
        // Scalability structure
        if has_scalability && payload.len() > offset {
            let ss_byte = payload[offset];
            offset += 1;
            let n_s = ((ss_byte >> 5) & 0x07) + 1;
            let y_bit = (ss_byte & 0x10) != 0;
            let g_bit = (ss_byte & 0x08) != 0;

            if y_bit {
                let skip = (n_s * 4) as usize;
                // Bounds check before advancing offset
                if offset.saturating_add(skip) > payload.len() {
                    return None;
                }
                offset += skip;
            }

            if g_bit && payload.len() > offset {
                let n_g = payload[offset];
                offset += 1;
                for _ in 0..n_g {
                    if payload.len() <= offset {
                        return None;
                    }
                    let pg_byte = payload[offset];
                    offset += 1;
                    let r = ((pg_byte >> 2) & 0x03) as usize;
                    // Bounds check before advancing offset
                    if offset.saturating_add(r) > payload.len() {
                        return None;
                    }
                    offset += r;
                }
            }
        }
        
        if offset >= payload.len() {
            return None;
        }
        
        // Extract VP9 payload data
        let vp9_data = &payload[offset..];
        
        if is_start {
            self.frame_buffer.clear();
        }
        
        // Track frame buffer internally for frame boundary detection
        self.frame_buffer.extend_from_slice(vp9_data);
        
        // Return only the new data from this packet (not the accumulated buffer)
        // The muxer handles frame accumulation via extend_from_slice
        if !vp9_data.is_empty() {
            Some(Bytes::copy_from_slice(vp9_data))
        } else {
            None
        }
    }
}

/// Opus RTP depacketizer
/// Opus in RTP is simpler - the payload is the raw Opus packet
pub struct OpusDepacketizer;

impl Default for OpusDepacketizer {
    fn default() -> Self {
        Self::new()
    }
}

impl OpusDepacketizer {
    pub fn new() -> Self {
        Self
    }
    
    /// Extract Opus data from RTP payload
    /// Opus RTP payloads are just the raw Opus packets
    pub fn depacketize(&self, payload: &[u8]) -> Option<Bytes> {
        if payload.is_empty() {
            return None;
        }
        
        // Opus RTP payload is just the raw Opus frame
        Some(Bytes::copy_from_slice(payload))
    }
}

/// Combined depacketizer that handles both VP8 and VP9
pub struct VideoDepacketizer {
    vp8: Vp8Depacketizer,
    vp9: Vp9Depacketizer,
    codec: VideoCodec,
}

#[derive(Clone, Copy, Debug)]
pub enum VideoCodec {
    Vp8,
    Vp9,
    Unknown,
}

impl Default for VideoDepacketizer {
    fn default() -> Self {
        Self::new()
    }
}

impl VideoDepacketizer {
    pub fn new() -> Self {
        Self {
            vp8: Vp8Depacketizer::new(),
            vp9: Vp9Depacketizer::new(),
            codec: VideoCodec::Unknown,
        }
    }
    
    /// Try to detect and depacketize video data
    pub fn depacketize(&mut self, payload: &[u8]) -> Option<Bytes> {
        if payload.is_empty() {
            return None;
        }
        
        // Try to detect codec from payload structure
        // VP8 and VP9 have different header patterns
        
        match self.codec {
            VideoCodec::Vp8 => self.vp8.depacketize(payload),
            VideoCodec::Vp9 => self.vp9.depacketize(payload),
            VideoCodec::Unknown => {
                // Try VP8 first (more common in WebRTC)
                if let Some(data) = self.vp8.depacketize(payload) {
                    self.codec = VideoCodec::Vp8;
                    debug!("Detected VP8 codec");
                    Some(data)
                } else if let Some(data) = self.vp9.depacketize(payload) {
                    self.codec = VideoCodec::Vp9;
                    debug!("Detected VP9 codec");
                    Some(data)
                } else {
                    // Return raw data as fallback
                    Some(Bytes::copy_from_slice(payload))
                }
            }
        }
    }
    
    /// Set the codec explicitly
    #[allow(dead_code)]
    pub fn set_codec(&mut self, codec: VideoCodec) {
        self.codec = codec;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_opus_depacketizer() {
        let depacketizer = OpusDepacketizer::new();
        let payload = vec![0x00, 0x01, 0x02, 0x03];
        let result = depacketizer.depacketize(&payload);
        assert!(result.is_some());
        assert_eq!(result.unwrap().as_ref(), payload.as_slice());
    }
    
    #[test]
    fn test_vp8_depacketizer_simple() {
        let mut depacketizer = Vp8Depacketizer::new();
        // Simple VP8 payload with S bit set (start of partition)
        let payload = vec![0x10, 0x01, 0x02, 0x03]; // S bit set, no extension
        let result = depacketizer.depacketize(&payload);
        assert!(result.is_some());
    }
    
    #[test]
    fn test_empty_payload() {
        let mut depacketizer = VideoDepacketizer::new();
        let result = depacketizer.depacketize(&[]);
        assert!(result.is_none());
    }
}

