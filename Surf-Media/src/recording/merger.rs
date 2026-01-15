/// Recording Merger
/// 
/// Merges recording chunks into a single final WebM file after recording stops.
/// Downloads chunks from S3, merges them, and uploads the final result.

use std::path::PathBuf;
use std::sync::Arc;
use tokio::fs;
use anyhow::{Result, Context};
use tracing::{info, warn, debug};
use tempfile::TempDir;

use super::webm_muxer::WebMMuxer;
use super::s3::S3Storage;
use super::compression::{VideoCompressor, CompressionConfig};

/// Merge result
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct MergeResult {
    pub recording_id: String,
    pub output_key: String,
    pub total_chunks: u32,
    pub final_size: u64,
    pub compression_ratio: Option<f32>,
}

/// Recording merger service
pub struct RecordingMerger {
    muxer: Arc<WebMMuxer>,
    s3_storage: Arc<S3Storage>,
    compressor: Option<Arc<VideoCompressor>>,
    temp_dir: TempDir,
}

impl RecordingMerger {
    /// Create a new recording merger
    pub fn new(
        muxer: Arc<WebMMuxer>,
        s3_storage: Arc<S3Storage>,
        enable_compression: bool,
    ) -> Result<Self> {
        let compressor = if enable_compression {
            Some(Arc::new(VideoCompressor::new(CompressionConfig::default())))
        } else {
            None
        };
        
        let temp_dir = TempDir::new().context("Failed to create temp directory")?;
        
        Ok(Self {
            muxer,
            s3_storage,
            compressor,
            temp_dir,
        })
    }
    
    /// Merge recording chunks into final file
    pub async fn merge_recording(&self, recording_id: &str, total_chunks: u32) -> Result<MergeResult> {
        info!("Starting merge for recording {} ({} chunks)", recording_id, total_chunks);
        
        if total_chunks == 0 {
            anyhow::bail!("No chunks to merge for recording {}", recording_id);
        }
        
        // Step 1: Download all chunks from S3
        let chunk_paths = self.download_chunks(recording_id, total_chunks).await?;
        
        // Step 2: Merge chunks using FFmpeg
        let merged_path = self.temp_dir.path().join(format!("{}.webm", recording_id));
        self.muxer.merge_chunks(&chunk_paths, &merged_path).await
            .context("Failed to merge chunks")?;
        
        // Step 3: Compress final file (optional)
        let (final_path, compression_ratio) = if let Some(compressor) = &self.compressor {
            let compressed_path = self.temp_dir.path().join(format!("{}-compressed.webm", recording_id));
            
            match compressor.compress(&merged_path, &compressed_path).await {
                Ok(result) if result.success => {
                    info!("Final file compressed: ratio={:.2}x", result.compression_ratio);
                    (compressed_path, Some(result.compression_ratio))
                }
                Ok(_) | Err(_) => {
                    warn!("Compression failed, using uncompressed file");
                    (merged_path, None)
                }
            }
        } else {
            (merged_path, None)
        };
        
        // Step 4: Upload final recording to S3
        let output_key = format!("recordings/{}.webm", recording_id);
        self.s3_storage.upload_file(&final_path, &output_key).await
            .context("Failed to upload final recording")?;
        
        let final_size = fs::metadata(&final_path).await?.len();
        
        // Step 5: Cleanup - delete chunk files from S3
        self.cleanup_chunks(recording_id, total_chunks).await?;
        
        info!(
            "Recording merge completed: {} ({} chunks → {} MB)",
            recording_id,
            total_chunks,
            final_size / 1_000_000
        );
        
        Ok(MergeResult {
            recording_id: recording_id.to_string(),
            output_key,
            total_chunks,
            final_size,
            compression_ratio: compression_ratio.map(|r| r as f32),
        })
    }
    
    /// Download all chunks from S3 with retry logic
    /// Chunks may not be uploaded yet, so we retry with exponential backoff
    async fn download_chunks(&self, recording_id: &str, total_chunks: u32) -> Result<Vec<PathBuf>> {
        info!("Downloading {} chunks for recording {}", total_chunks, recording_id);
        
        let mut chunk_paths = Vec::new();
        
        for chunk_id in 0..total_chunks {
            let s3_key = format!(
                "recordings/{}/chunks/chunk-{:04}.webm",
                recording_id, chunk_id
            );
            
            let local_path = self.temp_dir.path().join(format!("chunk-{:04}.webm", chunk_id));
            
            debug!("Downloading chunk {} from {}", chunk_id, s3_key);
            
            // Retry with exponential backoff - chunks may still be uploading
            let max_retries = 10;
            let mut retry_delay = tokio::time::Duration::from_secs(1);
            let mut last_error = None;
            
            for attempt in 0..max_retries {
                match self.s3_storage.download_file(&s3_key, &local_path).await {
                    Ok(_) => {
                        if attempt > 0 {
                            info!("Successfully downloaded chunk {} after {} retries", chunk_id, attempt);
                        }
                        last_error = None;
                        break;
                    }
                    Err(e) => {
                        last_error = Some(e);
                        if attempt < max_retries - 1 {
                            debug!("Chunk {} not available yet (attempt {}), waiting {:?}...", 
                                   chunk_id, attempt + 1, retry_delay);
                            tokio::time::sleep(retry_delay).await;
                            retry_delay = std::cmp::min(retry_delay * 2, tokio::time::Duration::from_secs(10));
                        }
                    }
                }
            }
            
            if let Some(e) = last_error {
                anyhow::bail!("Failed to download chunk {} from S3 after {} retries: {}", chunk_id, max_retries, e);
            }
            
            chunk_paths.push(local_path);
        }
        
        info!("Downloaded all {} chunks", total_chunks);
        Ok(chunk_paths)
    }
    
    /// Cleanup chunk files from S3 after merge
    async fn cleanup_chunks(&self, recording_id: &str, total_chunks: u32) -> Result<()> {
        info!("Cleaning up {} chunk files from S3", total_chunks);
        
        for chunk_id in 0..total_chunks {
            let s3_key = format!(
                "recordings/{}/chunks/chunk-{:04}.webm",
                recording_id, chunk_id
            );
            
            if let Err(e) = self.s3_storage.delete_object(&s3_key).await {
                warn!("Failed to delete chunk {} from S3: {}", chunk_id, e);
                // Continue cleanup even if one fails
            }
        }
        
        // Try to delete the chunks directory itself
        let chunks_dir = format!("recordings/{}/chunks/", recording_id);
        if let Err(e) = self.s3_storage.delete_object(&chunks_dir).await {
            debug!("Failed to delete chunks directory (may not exist): {}", e);
        }
        
        info!("Chunk cleanup completed");
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_merge_result() {
        let result = MergeResult {
            recording_id: "test123".to_string(),
            output_key: "recordings/test123.webm".to_string(),
            total_chunks: 5,
            final_size: 1024 * 1024 * 50, // 50 MB
            compression_ratio: Some(2.5),
        };
        
        assert_eq!(result.recording_id, "test123");
        assert_eq!(result.total_chunks, 5);
    }
}

