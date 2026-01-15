mod s3;
mod compression;
mod webm_muxer;
mod chunked;
mod chunk_uploader;
mod merger;
mod rtp_depacketizer;

// Depacketizers used internally by webm_muxer
#[allow(unused_imports)]
pub use rtp_depacketizer::{VideoDepacketizer, OpusDepacketizer, VideoCodec};

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::{broadcast, mpsc};
use tokio::fs::{self, File};
use tokio::io::AsyncWriteExt;
use bytes::Bytes;
use chrono::{DateTime, Utc};
use tracing::{info, warn, error, debug};
use dashmap::DashMap;

pub use s3::S3Storage;
pub use compression::CompressionConfig;
pub use webm_muxer::{WebMMuxer, WebMMuxerConfig};
pub use chunked::{ChunkedRecording, ChunkUploadTask};
pub use chunk_uploader::{ChunkUploader, ChunkUploaderConfig};
pub use merger::RecordingMerger;

use crate::media::engine::MediaEvent;

/// Recording state for a single room
#[derive(Debug)]
#[allow(dead_code)]
pub struct RoomRecording {
    pub id: String,
    pub room_id: String,
    pub started_at: DateTime<Utc>,
    pub stopped_at: Option<DateTime<Utc>>,
    /// Audio buffers per participant (user_id -> audio packets)
    pub audio_buffers: HashMap<String, Vec<AudioPacket>>,
    /// Video buffers per participant (user_id -> video packets)
    pub video_buffers: HashMap<String, Vec<VideoPacket>>,
    /// File path for the recording output
    pub output_path: PathBuf,
    /// Total bytes recorded
    pub total_bytes: u64,
    /// Recording status
    pub status: RecordingStatus,
    /// Sequence counters per track (track_key -> sequence)
    pub sequence_counters: HashMap<String, u32>,
}

#[derive(Debug, Clone, PartialEq)]
#[allow(dead_code)]
pub enum RecordingStatus {
    Recording,
    Processing,
    Uploading,
    Completed,
    Failed(String),
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct AudioPacket {
    pub user_id: String,
    pub data: Bytes,
    pub timestamp: u64,
    pub sequence: u32,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct VideoPacket {
    pub user_id: String,
    pub data: Bytes,
    pub timestamp: u64,
    pub sequence: u32,
    pub is_keyframe: bool,
}

/// Recording service configuration
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct RecordingConfig {
    /// Directory to store temporary recording files (staging before R2 upload)
    pub output_dir: PathBuf,
    /// Maximum recording duration in seconds (default: 3600 = 1 hour)
    pub max_duration_secs: u64,
    /// Backend API URL for uploading recordings
    pub api_url: String,
    /// API key for authenticating with backend
    pub api_key: String,
    /// Maximum buffer size per participant in bytes (default: 100MB)
    pub max_buffer_size_bytes: usize,
    /// Maximum packets per participant buffer (default: 50000)
    pub max_packets_per_participant: usize,
}

impl Default for RecordingConfig {
    fn default() -> Self {
        Self {
            output_dir: PathBuf::from("/tmp/surf-recordings"),
            max_duration_secs: 3600,
            api_url: String::new(),
            api_key: String::new(),
            max_buffer_size_bytes: 100 * 1024 * 1024, // 100MB per participant
            max_packets_per_participant: 50_000,
        }
    }
}

/// Server-side recording service
/// Captures all participant streams and creates combined recordings
pub struct RecordingService {
    config: RecordingConfig,
    /// S3/R2 storage client
    storage: Option<Arc<S3Storage>>,
    /// WebM muxer for creating chunks
    muxer: Arc<WebMMuxer>,
    /// Chunk uploader
    uploader: Arc<ChunkUploader>,
    /// Active recordings (room_id -> chunked recording)
    /// Wrapped in Arc so clones share the same data
    recordings: Arc<DashMap<String, Arc<ChunkedRecording>>>,
    /// Upload queue sender
    upload_tx: mpsc::Sender<ChunkUploadTask>,
    /// Upload queue receiver (for spawning uploader)
    upload_rx: Option<mpsc::Receiver<ChunkUploadTask>>,
    /// Shutdown signal
    shutdown_tx: Option<mpsc::Sender<()>>,
}

impl RecordingService {
    pub fn new(config: RecordingConfig) -> Self {
        let storage = S3Storage::from_env();
        
        // Create WebM muxer
        let muxer = match WebMMuxer::new(WebMMuxerConfig::default()) {
            Ok(m) => Arc::new(m),
            Err(e) => {
                error!("Failed to create WebM muxer: {}. Recording will not work!", e);
                // Create a dummy Arc to avoid panic - recordings will fail gracefully
                panic!("WebM muxer is required for recording")
            }
        };
        
        // Create upload channel
        let (upload_tx, upload_rx) = mpsc::channel(100);
        
        // Create chunk uploader
        let uploader_config = ChunkUploaderConfig {
            concurrency: std::env::var("CHUNK_UPLOAD_CONCURRENCY")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(3),
            retry_attempts: std::env::var("CHUNK_UPLOAD_RETRY_ATTEMPTS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(3),
            enable_compression: std::env::var("RECORDING_COMPRESSION_ENABLED")
                .map(|v| v == "true")
                .unwrap_or(true),
            compression_config: CompressionConfig::from_env(),
        };
        
        let uploader = if let Some(storage) = storage.clone() {
            match ChunkUploader::new(uploader_config, Arc::new(storage)) {
                Ok(u) => Arc::new(u),
                Err(e) => {
                    error!("Failed to create chunk uploader: {}", e);
                    panic!("Chunk uploader is required for recording")
                }
            }
        } else {
            panic!("S3 storage is required for chunked recording")
        };

        Self {
            config,
            storage: storage.map(Arc::new),
            muxer,
            uploader,
            recordings: Arc::new(DashMap::new()),
            upload_tx,
            upload_rx: Some(upload_rx),
            shutdown_tx: None,
        }
    }

    /// Initialize the recording service with a media event stream
    pub async fn init(&mut self, mut event_rx: broadcast::Receiver<MediaEvent>) -> anyhow::Result<()> {
        // Ensure output directory exists
        fs::create_dir_all(&self.config.output_dir).await?;
        
        // Start the uploader service
        if let Some(upload_rx) = self.upload_rx.take() {
            self.uploader.clone().start(upload_rx);
            info!("Chunk uploader service started");
        }

        let recordings = self.recordings.clone();
        let (shutdown_tx, mut shutdown_rx) = mpsc::channel::<()>(1);
        self.shutdown_tx = Some(shutdown_tx);

        info!("Recording event processing task starting, initial recordings count: {}", recordings.len());
        
        // Spawn event processing task for chunked recording
        tokio::spawn(async move {
            let mut audio_packet_count: u64 = 0;
            let mut video_packet_count: u64 = 0;
            
            info!("Recording event loop started");
            
            loop {
                tokio::select! {
                    _ = shutdown_rx.recv() => {
                        info!("Recording service shutting down");
                        break;
                    }
                    event = event_rx.recv() => {
                        match event {
                            Ok(MediaEvent::AudioData { room_id, user_id, data }) => {
                                audio_packet_count += 1;
                                let recordings_count = recordings.len();
                                
                                if audio_packet_count <= 5 || audio_packet_count % 500 == 0 {
                                    info!("Audio event #{}: room={}, user={}, {} bytes, active_recordings={}", 
                                           audio_packet_count, room_id, user_id, data.len(), recordings_count);
                                }
                                
                                if let Some(recording) = recordings.get(&room_id) {
                                    if audio_packet_count <= 5 || audio_packet_count % 500 == 0 {
                                        info!("RECORDING audio packet #{} for room {} from user {}", 
                                              audio_packet_count, room_id, user_id);
                                    }
                                    let packet = AudioPacket {
                                        user_id,
                                        data,
                                        timestamp: chrono::Utc::now().timestamp_millis() as u64,
                                        sequence: 0,
                                    };
                                    
                                    if let Err(e) = recording.add_audio_packet(packet).await {
                                        error!("Failed to add audio packet: {}", e);
                                    }
                                }
                            }
                            Ok(MediaEvent::VideoData { room_id, user_id, data, is_keyframe }) => {
                                video_packet_count += 1;
                                let recordings_count = recordings.len();
                                
                                if video_packet_count <= 5 || video_packet_count % 500 == 0 {
                                    info!("Video event #{}: room={}, user={}, {} bytes, keyframe={}, active_recordings={}", 
                                           video_packet_count, room_id, user_id, data.len(), is_keyframe, recordings_count);
                                }
                                
                                if let Some(recording) = recordings.get(&room_id) {
                                    if video_packet_count <= 5 || video_packet_count % 500 == 0 {
                                        info!("RECORDING video packet #{} for room {} from user {}", 
                                              video_packet_count, room_id, user_id);
                                    }
                                    let packet = VideoPacket {
                                        user_id,
                                        data,
                                        timestamp: chrono::Utc::now().timestamp_millis() as u64,
                                        sequence: 0,
                                        is_keyframe,
                                    };
                                    
                                    if let Err(e) = recording.add_video_packet(packet).await {
                                        error!("Failed to add video packet: {}", e);
                                    }
                                }
                            }
                            Ok(MediaEvent::RecordingStarted { room_id, recording_id }) => {
                                info!("Recording started event received for room {} with id {}", room_id, recording_id);
                            }
                            Ok(MediaEvent::RecordingStopped { room_id, recording_id }) => {
                                info!("Recording stopped event received for room {} with id {}", room_id, recording_id);
                            }
                            Ok(MediaEvent::ParticipantLeft { room_id, user_id }) => {
                                debug!("Participant {} left room {} during recording", user_id, room_id);
                            }
                            Ok(_) => {}
                            Err(broadcast::error::RecvError::Lagged(n)) => {
                                warn!("Recording service lagged by {} events", n);
                            }
                            Err(broadcast::error::RecvError::Closed) => {
                                info!("Event channel closed, stopping recording service");
                                break;
                            }
                        }
                    }
                }
            }
        });

        Ok(())
    }

    /// Start recording for a room
    pub async fn start_recording(&self, room_id: &str, recording_id: &str) -> anyhow::Result<()> {
        info!("Starting chunked recording {} for room {}", recording_id, room_id);
        
        let chunked_recording = ChunkedRecording::new(
            recording_id.to_string(),
            room_id.to_string(),
            self.muxer.clone(),
            self.upload_tx.clone(),
        );
        
        self.recordings.insert(
            room_id.to_string(),
            Arc::new(chunked_recording),
        );
        
        info!("Chunked recording {} started for room {}, active recordings: {}", recording_id, room_id, self.recordings.len());
        
        // Log all active recordings for debugging
        for entry in self.recordings.iter() {
            info!("Active recording: room_id={}, recording_id={}", entry.key(), entry.value().recording_id());
        }
        
        Ok(())
    }

    /// Stop recording and process the captured data
    pub async fn stop_recording(&self, room_id: &str) -> anyhow::Result<RecordingResult> {
        let recording = self.recordings.remove(room_id)
            .map(|(_, v)| v)
            .ok_or_else(|| anyhow::anyhow!("No active recording for room {}", room_id))?;

        // Finalize the chunked recording (flushes last chunk)
        let result = recording.finalize().await?;

        info!(
            "Recording finalized: {} ({} chunks, {}ms)",
            result.recording_id, result.total_chunks, result.duration_ms
        );
        
        // Warn if recording has no content
        if result.total_bytes == 0 && result.audio_packets == 0 && result.video_packets == 0 {
            warn!(
                "Recording {} has no content! This usually means all participants had their cameras and microphones muted during the recording. \
                 Make sure at least one participant has their camera or microphone enabled for recording to capture content.",
                result.recording_id
            );
        }

        // Spawn background merge task
        if let Some(storage) = &self.storage {
            let recording_id = result.recording_id.clone();
            let total_chunks = result.total_chunks;
            let muxer = self.muxer.clone();
            let storage = storage.clone();
            
            tokio::spawn(async move {
                info!("Starting merge task for recording {}", recording_id);
                
                match RecordingMerger::new(muxer, storage, true) {
                    Ok(merger) => {
                        match merger.merge_recording(&recording_id, total_chunks).await {
                            Ok(merge_result) => {
                                info!(
                                    "Recording merged: {} ({} MB, ratio: {:?})",
                                    merge_result.recording_id,
                                    merge_result.final_size / 1_000_000,
                                    merge_result.compression_ratio
                                );
                            }
                            Err(e) => {
                                error!("Failed to merge recording {}: {}", recording_id, e);
                            }
                        }
                    }
                    Err(e) => {
                        error!("Failed to create merger: {}", e);
                    }
                }
            });
        }

        // Return result with actual packet counts from the chunked recording
        Ok(RecordingResult {
            recording_id: result.recording_id.clone(),
            room_id: result.room_id,
            duration_ms: result.duration_ms,
            total_bytes: result.total_bytes,
            participant_count: 0, // TODO: Track unique participants
            output_path: PathBuf::new(),
            audio_packets: result.audio_packets as usize,
            video_packets: result.video_packets as usize,
            r2_key: Some(format!("recordings/{}.webm", result.recording_id)),
            r2_url: None,
            storage_provider: Some("Backblaze B2".to_string()),
        })
    }

    /// Generate a presigned URL for private recording access
    pub async fn get_presigned_url(&self, recording_id: &str, expires_in_secs: u64) -> anyhow::Result<String> {
        let storage = self.storage.as_ref()
            .ok_or_else(|| anyhow::anyhow!("R2 storage not configured"))?;

        storage.get_recording_url(recording_id, expires_in_secs).await
    }

    /// Write raw recording data to file
    #[allow(dead_code)]
    async fn write_raw_recording(&self, recording: &RoomRecording, output_path: &PathBuf) -> anyhow::Result<()> {
        let mut file = File::create(output_path).await?;

        // Write header with metadata
        let header = RecordingHeader {
            version: 1,
            recording_id: recording.id.clone(),
            room_id: recording.room_id.clone(),
            started_at: recording.started_at.timestamp_millis() as u64,
            stopped_at: recording.stopped_at.map(|t| t.timestamp_millis() as u64).unwrap_or(0),
            participant_ids: recording.audio_buffers.keys()
                .chain(recording.video_buffers.keys())
                .cloned()
                .collect::<std::collections::HashSet<_>>()
                .into_iter()
                .collect(),
        };

        let header_json = serde_json::to_string(&header)?;
        let header_len = header_json.len() as u32;

        // Write header length and header
        file.write_all(&header_len.to_le_bytes()).await?;
        file.write_all(header_json.as_bytes()).await?;

        // Write audio packets
        for (user_id, packets) in &recording.audio_buffers {
            for packet in packets {
                let packet_header = PacketHeader {
                    packet_type: PacketType::Audio,
                    user_id: user_id.clone(),
                    timestamp: packet.timestamp,
                    sequence: packet.sequence,
                    data_len: packet.data.len() as u32,
                    is_keyframe: false,
                };
                let packet_json = serde_json::to_string(&packet_header)?;
                let packet_len = packet_json.len() as u32;

                file.write_all(&packet_len.to_le_bytes()).await?;
                file.write_all(packet_json.as_bytes()).await?;
                file.write_all(&packet.data).await?;
            }
        }

        // Write video packets
        for (user_id, packets) in &recording.video_buffers {
            for packet in packets {
                let packet_header = PacketHeader {
                    packet_type: PacketType::Video,
                    user_id: user_id.clone(),
                    timestamp: packet.timestamp,
                    sequence: packet.sequence,
                    data_len: packet.data.len() as u32,
                    is_keyframe: packet.is_keyframe,
                };
                let packet_json = serde_json::to_string(&packet_header)?;
                let packet_len = packet_json.len() as u32;

                file.write_all(&packet_len.to_le_bytes()).await?;
                file.write_all(packet_json.as_bytes()).await?;
                file.write_all(&packet.data).await?;
            }
        }

        file.flush().await?;
        Ok(())
    }

    /// Check if a room is currently being recorded
    pub fn is_recording(&self, room_id: &str) -> bool {
        self.recordings.contains_key(room_id)
    }

    /// Get recording stats
    pub async fn get_recording_stats(&self, room_id: &str) -> Option<RecordingStats> {
        if let Some(_recording) = self.recordings.get(room_id) {
            // ChunkedRecording doesn't expose real-time stats
            // The actual data is streaming to chunks in S3
            Some(RecordingStats {
                recording_id: String::from("in-progress"),
                room_id: room_id.to_string(),
                duration_ms: 0,
                total_bytes: 0,
                participant_count: 0,
                audio_packets: 0,
                video_packets: 0,
            })
        } else {
            None
        }
    }

    /// Check if R2 storage is configured
    pub fn has_r2_storage(&self) -> bool {
        self.storage.is_some()
    }
}

/// Recording result returned when stopping a recording
#[derive(Debug, Clone)]
pub struct RecordingResult {
    pub recording_id: String,
    pub room_id: String,
    pub duration_ms: u64,
    pub total_bytes: u64,
    pub participant_count: usize,
    pub output_path: PathBuf,
    pub audio_packets: usize,
    pub video_packets: usize,
    /// Storage key (if uploaded)
    pub r2_key: Option<String>,
    /// Storage URL (if uploaded)
    pub r2_url: Option<String>,
    /// Storage provider used (B2 or R2)
    #[allow(dead_code)]
    pub storage_provider: Option<String>,
}

/// Recording statistics for an active recording
#[derive(Debug, Clone, serde::Serialize)]
pub struct RecordingStats {
    pub recording_id: String,
    pub room_id: String,
    pub duration_ms: u64,
    pub total_bytes: u64,
    pub participant_count: usize,
    pub audio_packets: usize,
    pub video_packets: usize,
}

/// Header for the raw recording file
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[allow(dead_code)]
struct RecordingHeader {
    version: u32,
    recording_id: String,
    room_id: String,
    started_at: u64,
    stopped_at: u64,
    participant_ids: Vec<String>,
}

/// Packet type enum
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[allow(dead_code)]
enum PacketType {
    Audio,
    Video,
}

/// Header for each packet in the raw recording
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[allow(dead_code)]
struct PacketHeader {
    packet_type: PacketType,
    user_id: String,
    timestamp: u64,
    sequence: u32,
    data_len: u32,
    is_keyframe: bool,
}
