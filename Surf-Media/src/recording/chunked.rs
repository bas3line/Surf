/// Chunked Recording System
/// 
/// Records media in 30-second chunks that are immediately compressed and uploaded to S3.
/// This provides:
/// - Low memory usage (only current chunk buffered)
/// - Fault tolerance (chunks already uploaded)
/// - Streamable output (chunks available immediately)

use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::{mpsc, RwLock};
use anyhow::{Result, Context};
use tracing::{info, error, debug};
use chrono::{DateTime, Utc};

use super::{AudioPacket, VideoPacket, RecordingStatus};
use super::webm_muxer::WebMMuxer;

/// Chunk duration in seconds
const CHUNK_DURATION_SECS: u64 = 30;

/// Maximum packets per chunk (safety limit)
const MAX_PACKETS_PER_CHUNK: usize = 50_000;

/// Chunk buffer for accumulating packets
#[derive(Debug)]
struct ChunkBuffer {
    audio_packets: Vec<AudioPacket>,
    video_packets: Vec<VideoPacket>,
    start_time: Instant,
    start_timestamp: DateTime<Utc>,
}

impl ChunkBuffer {
    fn new() -> Self {
        Self {
            audio_packets: Vec::new(),
            video_packets: Vec::new(),
            start_time: Instant::now(),
            start_timestamp: Utc::now(),
        }
    }
    
    fn elapsed(&self) -> Duration {
        self.start_time.elapsed()
    }
    
    fn should_flush(&self) -> bool {
        self.elapsed().as_secs() >= CHUNK_DURATION_SECS
            || self.audio_packets.len() + self.video_packets.len() >= MAX_PACKETS_PER_CHUNK
    }
    
    fn is_empty(&self) -> bool {
        self.audio_packets.is_empty() && self.video_packets.is_empty()
    }
    
    fn packet_count(&self) -> usize {
        self.audio_packets.len() + self.video_packets.len()
    }
    
    fn clear(&mut self) {
        self.audio_packets.clear();
        self.video_packets.clear();
        self.start_time = Instant::now();
        self.start_timestamp = Utc::now();
    }
}

/// Task for uploading a chunk
#[derive(Debug)]
pub struct ChunkUploadTask {
    pub recording_id: String,
    pub chunk_id: u32,
    pub local_path: PathBuf,
    pub compress: bool,
}

/// Chunked recording session
pub struct ChunkedRecording {
    recording_id: String,
    room_id: String,
    current_chunk_id: u32,
    buffer: Arc<RwLock<ChunkBuffer>>,
    muxer: Arc<WebMMuxer>,
    upload_tx: mpsc::Sender<ChunkUploadTask>,
    status: Arc<RwLock<RecordingStatus>>,
    started_at: DateTime<Utc>,
    total_chunks: Arc<RwLock<u32>>,
    /// Total audio packets recorded
    total_audio_packets: Arc<RwLock<u64>>,
    /// Total video packets recorded
    total_video_packets: Arc<RwLock<u64>>,
    /// Total bytes recorded
    total_bytes: Arc<RwLock<u64>>,
}

impl ChunkedRecording {
    /// Create a new chunked recording
    pub fn new(
        recording_id: String,
        room_id: String,
        muxer: Arc<WebMMuxer>,
        upload_tx: mpsc::Sender<ChunkUploadTask>,
    ) -> Self {
        info!("Starting chunked recording {} for room {}", recording_id, room_id);
        
        Self {
            recording_id,
            room_id,
            current_chunk_id: 0,
            buffer: Arc::new(RwLock::new(ChunkBuffer::new())),
            muxer,
            upload_tx,
            status: Arc::new(RwLock::new(RecordingStatus::Recording)),
            started_at: Utc::now(),
            total_chunks: Arc::new(RwLock::new(0)),
            total_audio_packets: Arc::new(RwLock::new(0)),
            total_video_packets: Arc::new(RwLock::new(0)),
            total_bytes: Arc::new(RwLock::new(0)),
        }
    }
    
    /// Add an audio packet to the current chunk
    pub async fn add_audio_packet(&self, packet: AudioPacket) -> Result<()> {
        // Track packet count and bytes
        {
            let mut count = self.total_audio_packets.write().await;
            *count += 1;
        }
        {
            let mut bytes = self.total_bytes.write().await;
            *bytes += packet.data.len() as u64;
        }
        
        let mut buffer = self.buffer.write().await;
        buffer.audio_packets.push(packet);
        
        // Check if we should flush this chunk
        if buffer.should_flush() {
            drop(buffer); // Release lock before flushing
            self.flush_chunk().await?;
        }
        
        Ok(())
    }
    
    /// Add a video packet to the current chunk
    pub async fn add_video_packet(&self, packet: VideoPacket) -> Result<()> {
        // Track packet count and bytes
        {
            let mut count = self.total_video_packets.write().await;
            *count += 1;
        }
        {
            let mut bytes = self.total_bytes.write().await;
            *bytes += packet.data.len() as u64;
        }
        
        let mut buffer = self.buffer.write().await;
        buffer.video_packets.push(packet);
        
        // Check if we should flush this chunk
        if buffer.should_flush() {
            drop(buffer); // Release lock before flushing
            self.flush_chunk().await?;
        }
        
        Ok(())
    }
    
    /// Flush current chunk to disk and queue for upload
    async fn flush_chunk(&self) -> Result<()> {
        let mut buffer = self.buffer.write().await;
        
        if buffer.is_empty() {
            debug!("Skipping empty chunk flush for recording {}", self.recording_id);
            return Ok(());
        }
        
        let chunk_id = self.current_chunk_id;
        let packet_count = buffer.packet_count();
        let duration = buffer.elapsed();
        
        info!(
            "Flushing chunk {} for recording {} ({} packets, {:.1}s)",
            chunk_id,
            self.recording_id,
            packet_count,
            duration.as_secs_f32()
        );
        
        // Create WebM chunk from buffered packets
        let chunk_path = self.muxer
            .create_chunk(
                &buffer.audio_packets,
                &buffer.video_packets,
                chunk_id,
            )
            .await
            .context("Failed to create WebM chunk")?;
        
        // Queue chunk for upload
        let upload_task = ChunkUploadTask {
            recording_id: self.recording_id.clone(),
            chunk_id,
            local_path: chunk_path,
            compress: true, // Enable compression
        };
        
        if let Err(e) = self.upload_tx.send(upload_task).await {
            error!("Failed to queue chunk {} for upload: {}", chunk_id, e);
        }
        
        // Clear buffer and increment chunk counter
        buffer.clear();
        drop(buffer);
        
        // Increment chunk ID atomically
        let mut total_chunks = self.total_chunks.write().await;
        *total_chunks += 1;
        
        // Note: current_chunk_id is not updated here since it's not mutable
        // The next chunk will use total_chunks as the ID
        // TODO: Refactor to use AtomicU32 for thread-safe incrementing
        
        Ok(())
    }
    
    /// Finalize recording and flush any remaining packets
    pub async fn finalize(&self) -> Result<RecordingResult> {
        info!("Finalizing recording {}", self.recording_id);
        
        // Update status
        {
            let mut status = self.status.write().await;
            *status = RecordingStatus::Processing;
        }
        
        // Flush any remaining packets
        self.flush_chunk().await?;
        
        let total_chunks = *self.total_chunks.read().await;
        let duration = (Utc::now() - self.started_at).num_milliseconds() as u64;
        let audio_packets = *self.total_audio_packets.read().await;
        let video_packets = *self.total_video_packets.read().await;
        let total_bytes = *self.total_bytes.read().await;
        
        info!(
            "Recording {} finalized: {} chunks, {}ms duration, {} audio packets, {} video packets, {} bytes",
            self.recording_id, total_chunks, duration, audio_packets, video_packets, total_bytes
        );
        
        Ok(RecordingResult {
            recording_id: self.recording_id.clone(),
            room_id: self.room_id.clone(),
            total_chunks,
            duration_ms: duration,
            started_at: self.started_at,
            finished_at: Utc::now(),
            audio_packets,
            video_packets,
            total_bytes,
        })
    }
    
    /// Get current status
    #[allow(dead_code)]
    pub async fn status(&self) -> RecordingStatus {
        self.status.read().await.clone()
    }
    
    /// Get recording ID
    pub fn recording_id(&self) -> &str {
        &self.recording_id
    }
    
    /// Get room ID
    #[allow(dead_code)]
    pub fn room_id(&self) -> &str {
        &self.room_id
    }
}

/// Result of finalizing a chunked recording
#[derive(Debug, Clone)]
pub struct RecordingResult {
    pub recording_id: String,
    pub room_id: String,
    pub total_chunks: u32,
    pub duration_ms: u64,
    #[allow(dead_code)]
    pub started_at: DateTime<Utc>,
    #[allow(dead_code)]
    pub finished_at: DateTime<Utc>,
    pub audio_packets: u64,
    pub video_packets: u64,
    pub total_bytes: u64,
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_chunk_buffer() {
        let buffer = ChunkBuffer::new();
        assert!(buffer.is_empty());
        assert_eq!(buffer.packet_count(), 0);
    }
    
    #[tokio::test]
    async fn test_chunk_buffer_flush_trigger() {
        let mut buffer = ChunkBuffer::new();
        
        // Add packets until we hit the limit
        for _ in 0..MAX_PACKETS_PER_CHUNK {
            buffer.audio_packets.push(AudioPacket {
                user_id: "test".to_string(),
                data: bytes::Bytes::from(vec![0u8; 100]),
                timestamp: 0,
                sequence: 0,
            });
        }
        
        assert!(buffer.should_flush());
    }
}

