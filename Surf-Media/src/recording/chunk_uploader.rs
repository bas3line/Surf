/// Chunk Uploader
/// 
/// Handles compression and upload of recording chunks to S3/R2 storage.
/// Runs in background with concurrent upload support.

use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::mpsc;
use tokio::fs;
use anyhow::{Result, Context};
use tracing::{info, warn, error, debug};

use super::chunked::ChunkUploadTask;
use super::s3::S3Storage;
use super::compression::{VideoCompressor, CompressionConfig};

/// Chunk uploader configuration
#[derive(Debug, Clone)]
pub struct ChunkUploaderConfig {
    /// Number of concurrent uploads
    #[allow(dead_code)]
    pub concurrency: usize,
    /// Number of retry attempts
    pub retry_attempts: u32,
    /// Enable compression before upload
    pub enable_compression: bool,
    /// Compression configuration
    pub compression_config: CompressionConfig,
}

impl Default for ChunkUploaderConfig {
    fn default() -> Self {
        Self {
            concurrency: 3,
            retry_attempts: 3,
            enable_compression: true,
            compression_config: CompressionConfig::default(),
        }
    }
}

/// Chunk uploader service
pub struct ChunkUploader {
    config: ChunkUploaderConfig,
    s3_storage: Arc<S3Storage>,
    compressor: Option<Arc<VideoCompressor>>,
}

impl ChunkUploader {
    /// Create a new chunk uploader
    pub fn new(
        config: ChunkUploaderConfig,
        s3_storage: Arc<S3Storage>,
    ) -> Result<Self> {
        let compressor = if config.enable_compression {
            Some(Arc::new(VideoCompressor::new(config.compression_config.clone())))
        } else {
            None
        };
        
        Ok(Self {
            config,
            s3_storage,
            compressor,
        })
    }
    
    /// Start the uploader service
    pub fn start(
        self: Arc<Self>,
        mut rx: mpsc::Receiver<ChunkUploadTask>,
    ) -> tokio::task::JoinHandle<()> {
        tokio::spawn(async move {
            info!("Chunk uploader service started");
            
            while let Some(task) = rx.recv().await {
                let uploader = Arc::clone(&self);
                
                // Spawn task for concurrent uploads
                tokio::spawn(async move {
                    if let Err(e) = uploader.process_chunk(task).await {
                        error!("Failed to process chunk upload: {}", e);
                    }
                });
            }
            
            info!("Chunk uploader service stopped");
        })
    }
    
    /// Process a single chunk upload task
    async fn process_chunk(&self, task: ChunkUploadTask) -> Result<()> {
        info!(
            "Processing chunk upload: recording={}, chunk={}, path={}",
            task.recording_id, task.chunk_id, task.local_path.display()
        );
        
        // Determine upload path
        let mut upload_path = task.local_path.clone();
        let mut compressed = false;
        
        // Compress if enabled
        if task.compress && self.compressor.is_some() {
            let compressor = self.compressor.as_ref().unwrap();
            
            match self.compress_chunk(&task, compressor).await {
                Ok(compressed_path) => {
                    upload_path = compressed_path;
                    compressed = true;
                    debug!("Chunk {} compressed successfully", task.chunk_id);
                }
                Err(e) => {
                    warn!("Compression failed for chunk {}, uploading uncompressed: {}", task.chunk_id, e);
                    // Continue with uncompressed file
                }
            }
        }
        
        // Upload to S3 with retries
        let s3_key = format!(
            "recordings/{}/chunks/chunk-{:04}.webm",
            task.recording_id, task.chunk_id
        );
        
        self.upload_with_retry(&upload_path, &s3_key, task.chunk_id).await?;
        
        // Cleanup local files
        if let Err(e) = fs::remove_file(&task.local_path).await {
            warn!("Failed to remove original chunk file: {}", e);
        }
        
        if compressed && upload_path != task.local_path {
            if let Err(e) = fs::remove_file(&upload_path).await {
                warn!("Failed to remove compressed chunk file: {}", e);
            }
        }
        
        info!(
            "Chunk upload completed: recording={}, chunk={}, compressed={}",
            task.recording_id, task.chunk_id, compressed
        );
        
        Ok(())
    }
    
    /// Compress a chunk
    async fn compress_chunk(
        &self,
        task: &ChunkUploadTask,
        compressor: &VideoCompressor,
    ) -> Result<PathBuf> {
        let compressed_path = task.local_path.with_extension("compressed.webm");
        
        let result = compressor.compress(&task.local_path, &compressed_path).await
            .context("Compression failed")?;
        
        if !result.success {
            anyhow::bail!("Compression was not successful");
        }
        
        debug!(
            "Compression stats: input={} bytes, output={} bytes, ratio={:.2}x",
            result.input_size, result.output_size, result.compression_ratio
        );
        
        Ok(compressed_path)
    }
    
    /// Upload to S3 with retry logic
    async fn upload_with_retry(
        &self,
        local_path: &PathBuf,
        s3_key: &str,
        chunk_id: u32,
    ) -> Result<()> {
        let mut attempts = 0;
        let max_attempts = self.config.retry_attempts;
        
        loop {
            attempts += 1;
            
            match self.s3_storage.upload_file(local_path, s3_key).await {
                Ok(_) => {
                    info!("Chunk {} uploaded to S3: {}", chunk_id, s3_key);
                    return Ok(());
                }
                Err(e) => {
                    if attempts >= max_attempts {
                        error!(
                            "Failed to upload chunk {} after {} attempts: {}",
                            chunk_id, attempts, e
                        );
                        return Err(e);
                    }
                    
                    warn!(
                        "Upload attempt {} failed for chunk {}, retrying: {}",
                        attempts, chunk_id, e
                    );
                    
                    // Exponential backoff
                    let delay = std::time::Duration::from_secs(2u64.pow(attempts - 1));
                    tokio::time::sleep(delay).await;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_uploader_config() {
        let config = ChunkUploaderConfig::default();
        assert_eq!(config.concurrency, 3);
        assert_eq!(config.retry_attempts, 3);
        assert!(config.enable_compression);
    }
}

