#![allow(dead_code)]

use serde::{Deserialize, Serialize};
use uuid::Uuid;
use chrono::{DateTime, Utc};

/// Media type enumeration
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MediaType {
    Audio,
    Video,
    ScreenShare,
    Data,
}

impl MediaType {
    pub fn as_str(&self) -> &'static str {
        match self {
            MediaType::Audio => "audio",
            MediaType::Video => "video",
            MediaType::ScreenShare => "screen_share",
            MediaType::Data => "data",
        }
    }
}

/// Audio codec types
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AudioCodec {
    Opus,
    Pcm,
    Aac,
}

/// Video codec types
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum VideoCodec {
    Vp8,
    Vp9,
    H264,
    Av1,
}

/// Track state
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TrackState {
    Active,
    Paused,
    Ended,
}

/// Audio track configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioConfig {
    pub codec: AudioCodec,
    pub sample_rate: u32,
    pub channels: u8,
    pub bitrate: u32,
}

impl Default for AudioConfig {
    fn default() -> Self {
        Self {
            codec: AudioCodec::Opus,
            sample_rate: 48000,
            channels: 2,
            bitrate: 64000,
        }
    }
}

/// Video track configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VideoConfig {
    pub codec: VideoCodec,
    pub width: u32,
    pub height: u32,
    pub framerate: u32,
    pub bitrate: u32,
}

impl Default for VideoConfig {
    fn default() -> Self {
        Self {
            codec: VideoCodec::Vp8,
            width: 1280,
            height: 720,
            framerate: 30,
            bitrate: 2_500_000,
        }
    }
}

/// Media track representing a single audio/video stream
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaTrack {
    pub id: String,
    pub stream_id: String,
    pub user_id: String,
    pub room_id: String,
    pub media_type: MediaType,
    pub state: TrackState,
    pub ssrc: u32,
    pub payload_type: u8,
    pub created_at: DateTime<Utc>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio_config: Option<AudioConfig>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub video_config: Option<VideoConfig>,
    /// Is this track being recorded
    pub is_recording: bool,
    /// Is this track being processed for AI (transcription, etc)
    pub is_ai_processing: bool,
}

impl MediaTrack {
    pub fn new_audio(stream_id: &str, user_id: &str, room_id: &str, ssrc: u32) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            stream_id: stream_id.to_string(),
            user_id: user_id.to_string(),
            room_id: room_id.to_string(),
            media_type: MediaType::Audio,
            state: TrackState::Active,
            ssrc,
            payload_type: 111, // Opus
            created_at: Utc::now(),
            audio_config: Some(AudioConfig::default()),
            video_config: None,
            is_recording: false,
            is_ai_processing: false,
        }
    }

    pub fn new_video(stream_id: &str, user_id: &str, room_id: &str, ssrc: u32, is_screen: bool) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            stream_id: stream_id.to_string(),
            user_id: user_id.to_string(),
            room_id: room_id.to_string(),
            media_type: if is_screen { MediaType::ScreenShare } else { MediaType::Video },
            state: TrackState::Active,
            ssrc,
            payload_type: 96, // VP8
            created_at: Utc::now(),
            audio_config: None,
            video_config: Some(VideoConfig::default()),
            is_recording: false,
            is_ai_processing: false,
        }
    }
}

/// Media stream containing multiple tracks
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaStream {
    pub id: String,
    pub user_id: String,
    pub room_id: String,
    pub created_at: DateTime<Utc>,
    pub tracks: Vec<MediaTrack>,
}

impl MediaStream {
    pub fn new(user_id: &str, room_id: &str) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            user_id: user_id.to_string(),
            room_id: room_id.to_string(),
            created_at: Utc::now(),
            tracks: Vec::new(),
        }
    }

    pub fn add_track(&mut self, track: MediaTrack) {
        self.tracks.push(track);
    }

    pub fn get_audio_tracks(&self) -> Vec<&MediaTrack> {
        self.tracks.iter().filter(|t| t.media_type == MediaType::Audio).collect()
    }

    pub fn get_video_tracks(&self) -> Vec<&MediaTrack> {
        self.tracks.iter().filter(|t| t.media_type == MediaType::Video || t.media_type == MediaType::ScreenShare).collect()
    }
}

/// Room state for media engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaRoom {
    pub id: String,
    pub created_at: DateTime<Utc>,
    pub is_recording: bool,
    pub is_transcribing: bool,
    pub participant_count: u32,
}

impl MediaRoom {
    pub fn new(id: &str) -> Self {
        Self {
            id: id.to_string(),
            created_at: Utc::now(),
            is_recording: false,
            is_transcribing: false,
            participant_count: 0,
        }
    }
}

/// Participant in media context
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaParticipant {
    pub user_id: String,
    pub room_id: String,
    pub streams: Vec<String>, // Stream IDs
    pub joined_at: DateTime<Utc>,
    pub is_publisher: bool,
}

/// RTP packet wrapper for internal processing
#[derive(Debug, Clone)]
pub struct RtpPacket {
    pub ssrc: u32,
    pub payload_type: u8,
    pub sequence_number: u16,
    pub timestamp: u32,
    pub payload: bytes::Bytes,
    pub received_at: std::time::Instant,
}

/// Audio frame after decoding (PCM)
#[derive(Debug, Clone)]
pub struct AudioFrame {
    pub track_id: String,
    pub user_id: String,
    pub timestamp: u64,
    pub samples: Vec<i16>,
    pub sample_rate: u32,
    pub channels: u8,
}

/// Video frame after decoding
#[derive(Debug, Clone)]
pub struct VideoFrame {
    pub track_id: String,
    pub user_id: String,
    pub timestamp: u64,
    pub width: u32,
    pub height: u32,
    pub data: bytes::Bytes, // YUV or RGB data
    pub is_keyframe: bool,
}

/// Network quality metrics
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NetworkQuality {
    pub score: u8, // 1-5
    pub latency_ms: u32,
    pub jitter_ms: f32,
    pub packet_loss_percent: f32,
    pub bitrate: u64,
}

/// Statistics for a media track
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TrackStats {
    pub packets_received: u64,
    pub packets_lost: u64,
    pub bytes_received: u64,
    pub jitter: f32,
    pub last_packet_time: Option<DateTime<Utc>>,
}

/// Server-wide statistics
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ServerStats {
    pub rooms: u32,
    pub participants: u32,
    pub tracks: u32,
    pub active_recordings: u32,
    pub active_transcriptions: u32,
    pub total_bytes_received: u64,
    pub total_bytes_sent: u64,
    pub uptime_seconds: u64,
}
