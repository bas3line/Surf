use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::process::Command;
use tracing::{info, error, debug};

/// Compression quality presets
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum CompressionPreset {
    /// Fast compression, larger file size
    Ultrafast,
    /// Good balance of speed and size
    Medium,
    /// Slow compression, smaller file size
    Slow,
}

impl CompressionPreset {
    pub fn as_str(&self) -> &'static str {
        match self {
            CompressionPreset::Ultrafast => "ultrafast",
            CompressionPreset::Medium => "medium",
            CompressionPreset::Slow => "slow",
        }
    }

    pub fn from_env() -> Self {
        match std::env::var("COMPRESSION_PRESET").as_deref() {
            Ok("ultrafast") => CompressionPreset::Ultrafast,
            Ok("slow") => CompressionPreset::Slow,
            _ => CompressionPreset::Medium,
        }
    }
}

/// Video compression configuration
#[derive(Debug, Clone)]
pub struct CompressionConfig {
    /// Enable compression
    pub enabled: bool,
    /// FFmpeg CRF value (0-51, lower = better quality, 23 is default)
    pub crf: u8,
    /// Compression speed preset
    pub preset: CompressionPreset,
    /// Output video codec
    pub video_codec: String,
    /// Output audio codec
    pub audio_codec: String,
    /// Target video bitrate (optional, overrides CRF)
    pub video_bitrate: Option<String>,
    /// Target audio bitrate
    pub audio_bitrate: String,
}

impl Default for CompressionConfig {
    fn default() -> Self {
        Self {
            // Disable compression by default since WebM with VP9/Opus is already efficient
            // Re-encoding to H.264/AAC would require outputting to MP4, not WebM
            enabled: false,
            crf: 23,
            preset: CompressionPreset::Medium,
            // Use WebM-compatible codecs if compression is enabled
            video_codec: "libvpx-vp9".to_string(),
            audio_codec: "libopus".to_string(),
            video_bitrate: None,
            audio_bitrate: "128k".to_string(),
        }
    }
}

impl CompressionConfig {
    pub fn from_env() -> Self {
        let enabled = std::env::var("COMPRESSION_ENABLED")
            .map(|v| v == "true" || v == "1")
            .unwrap_or(true);
        
        let crf = std::env::var("COMPRESSION_CRF")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(23);

        Self {
            enabled,
            crf,
            preset: CompressionPreset::from_env(),
            ..Default::default()
        }
    }
}

/// Video compressor using FFmpeg
pub struct VideoCompressor {
    config: CompressionConfig,
    ffmpeg_path: String,
}

impl VideoCompressor {
    pub fn new(config: CompressionConfig) -> Self {
        let ffmpeg_path = std::env::var("FFMPEG_PATH")
            .unwrap_or_else(|_| "ffmpeg".to_string());
        
        Self { config, ffmpeg_path }
    }

    #[allow(dead_code)]
    pub fn from_env() -> Self {
        Self::new(CompressionConfig::from_env())
    }

    /// Check if FFmpeg is available
    #[allow(dead_code)]
    pub async fn is_available(&self) -> bool {
        Command::new(&self.ffmpeg_path)
            .arg("-version")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .await
            .map(|s| s.success())
            .unwrap_or(false)
    }

    /// Compress a raw recording file to WebM/MP4
    pub async fn compress(&self, input_path: &Path, output_path: &Path) -> anyhow::Result<CompressionResult> {
        if !self.config.enabled {
            debug!("Compression disabled, skipping");
            return Ok(CompressionResult {
                success: false,
                input_size: 0,
                output_size: 0,
                compression_ratio: 1.0,
                duration_ms: 0,
                skipped: true,
            });
        }

        let start = std::time::Instant::now();
        let input_size = tokio::fs::metadata(input_path).await?.len();

        info!("Compressing {} -> {}", input_path.display(), output_path.display());

        let mut cmd = Command::new(&self.ffmpeg_path);
        cmd.arg("-y") // Overwrite output
            .arg("-i").arg(input_path)
            .arg("-c:v").arg(&self.config.video_codec)
            .arg("-c:a").arg(&self.config.audio_codec)
            .arg("-b:a").arg(&self.config.audio_bitrate);

        // Add codec-specific options
        if self.config.video_codec == "libx264" {
            // H.264 specific options
            cmd.arg("-preset").arg(self.config.preset.as_str())
                .arg("-crf").arg(self.config.crf.to_string())
                .arg("-movflags").arg("+faststart"); // Enable streaming for MP4
        } else if self.config.video_codec == "libvpx-vp9" {
            // VP9 specific options - use CRF mode with quality target
            cmd.arg("-crf").arg(self.config.crf.to_string())
                .arg("-b:v").arg("0"); // Required for CRF mode in VP9
        }

        if let Some(ref bitrate) = self.config.video_bitrate {
            cmd.arg("-b:v").arg(bitrate);
        }
        
        cmd.arg(output_path)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let output = cmd.output().await?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            error!("FFmpeg compression failed: {}", stderr);
            return Err(anyhow::anyhow!("FFmpeg failed: {}", stderr));
        }

        let output_size = tokio::fs::metadata(output_path).await?.len();
        let duration_ms = start.elapsed().as_millis() as u64;
        let compression_ratio = if output_size > 0 {
            input_size as f64 / output_size as f64
        } else {
            1.0
        };

        info!(
            "Compression complete: {}MB -> {}MB (ratio: {:.2}x) in {}ms",
            input_size / 1024 / 1024,
            output_size / 1024 / 1024,
            compression_ratio,
            duration_ms
        );

        Ok(CompressionResult {
            success: true,
            input_size,
            output_size,
            compression_ratio,
            duration_ms,
            skipped: false,
        })
    }

    /// Compress raw WebRTC packets to a proper video file
    #[allow(dead_code)]
    pub async fn compress_raw_recording(
        &self,
        raw_path: &Path,
        output_dir: &Path,
        recording_id: &str,
    ) -> anyhow::Result<(PathBuf, CompressionResult)> {
        let output_path = output_dir.join(format!("{}.webm", recording_id));

        // For raw packet data, we need to first convert to a playable format
        // This requires parsing the raw format and muxing properly
        let result = self.compress(raw_path, &output_path).await?;

        Ok((output_path, result))
    }

    /// Get optimal compression settings based on video duration
    #[allow(dead_code)]
    pub fn get_optimal_crf(&self, duration_secs: u64) -> u8 {
        // For short videos, use higher quality
        // For long videos, compress more aggressively
        match duration_secs {
            0..=60 => 20,      // < 1 min: high quality
            61..=300 => 23,    // 1-5 min: default
            301..=900 => 26,   // 5-15 min: medium
            _ => 28,           // > 15 min: more compression
        }
    }

    /// Check if compression is enabled
    #[allow(dead_code)]
    pub fn is_enabled(&self) -> bool {
        self.config.enabled
    }
}

/// Result of compression operation
#[derive(Debug, Clone)]
pub struct CompressionResult {
    pub success: bool,
    pub input_size: u64,
    pub output_size: u64,
    pub compression_ratio: f64,
    #[allow(dead_code)]
    pub duration_ms: u64,
    #[allow(dead_code)]
    pub skipped: bool,
}

impl CompressionResult {
    #[allow(dead_code)]
    pub fn bytes_saved(&self) -> i64 {
        self.input_size as i64 - self.output_size as i64
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_preset_from_str() {
        assert_eq!(CompressionPreset::from_env(), CompressionPreset::Medium);
    }

    #[test]
    fn test_default_config() {
        let config = CompressionConfig::default();
        assert!(config.enabled);
        assert_eq!(config.crf, 23);
    }
}
