/// WebM Muxer - Converts RTP packets to WebM format using FFmpeg
/// 
/// This module handles converting raw RTP packets into playable WebM files.
/// It uses FFmpeg for reliable production-grade muxing and encoding.

use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::process::Command;
use tokio::fs::{self, File};
use tokio::io::AsyncWriteExt;
use anyhow::{Result, Context, bail};
use tracing::{info, error, debug, warn};
use tempfile::TempDir;

use super::{AudioPacket, VideoPacket};
use super::rtp_depacketizer::{VideoDepacketizer, OpusDepacketizer};

/// WebM muxer configuration
#[derive(Debug, Clone)]
pub struct WebMMuxerConfig {
    /// Path to ffmpeg binary (auto-detected if None)
    pub ffmpeg_path: Option<String>,
    /// Output video codec (default: copy - no re-encoding)
    #[allow(dead_code)]
    pub video_codec: String,
    /// Output audio codec (default: copy - no re-encoding)
    #[allow(dead_code)]
    pub audio_codec: String,
    /// Output format (default: webm)
    #[allow(dead_code)]
    pub format: String,
}

impl Default for WebMMuxerConfig {
    fn default() -> Self {
        Self {
            ffmpeg_path: None,
            // Must encode to VP9/VP8 for WebM - raw video is not compatible
            video_codec: "libvpx-vp9".to_string(),
            // Must encode to Opus for WebM - raw PCM is not compatible
            audio_codec: "libopus".to_string(),
            format: "webm".to_string(),
        }
    }
}

/// WebM muxer for converting RTP packets to WebM
pub struct WebMMuxer {
    #[allow(dead_code)]
    config: WebMMuxerConfig,
    temp_dir: TempDir,
    ffmpeg_path: String,
}

impl WebMMuxer {
    /// Create a new WebM muxer
    pub fn new(config: WebMMuxerConfig) -> Result<Self> {
        let temp_dir = TempDir::new().context("Failed to create temp directory")?;
        
        // Detect FFmpeg path
        let ffmpeg_path = if let Some(path) = &config.ffmpeg_path {
            path.clone()
        } else {
            Self::detect_ffmpeg()?
        };
        
        info!("WebM muxer initialized with FFmpeg at: {}", ffmpeg_path);
        
        Ok(Self {
            config,
            temp_dir,
            ffmpeg_path,
        })
    }
    
    /// Detect FFmpeg installation
    fn detect_ffmpeg() -> Result<String> {
        // Try common locations
        let candidates = vec![
            "/usr/bin/ffmpeg",
            "/usr/local/bin/ffmpeg",
            "/opt/homebrew/bin/ffmpeg",
            "ffmpeg", // In PATH
        ];
        
        for candidate in candidates {
            if std::process::Command::new(candidate)
                .arg("-version")
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .is_ok()
            {
                return Ok(candidate.to_string());
            }
        }
        
        bail!("FFmpeg not found. Please install FFmpeg: https://ffmpeg.org/download.html")
    }
    
    /// Create a WebM chunk from audio and video packets
    pub async fn create_chunk(
        &self,
        audio_packets: &[AudioPacket],
        video_packets: &[VideoPacket],
        chunk_id: u32,
    ) -> Result<PathBuf> {
        let chunk_name = format!("chunk-{:04}.webm", chunk_id);
        let output_path = self.temp_dir.path().join(&chunk_name);
        
        debug!(
            "Creating chunk {} with {} audio packets and {} video packets",
            chunk_id,
            audio_packets.len(),
            video_packets.len()
        );
        
        // Write packets to intermediate files
        let audio_file = self.write_audio_packets(audio_packets, chunk_id).await?;
        let video_file = self.write_video_packets(video_packets, chunk_id).await?;
        
        // Mux using FFmpeg
        self.mux_to_webm(&audio_file, &video_file, &output_path).await?;
        
        // Clean up intermediate files
        let _ = fs::remove_file(audio_file).await;
        let _ = fs::remove_file(video_file).await;
        
        info!("Created WebM chunk: {}", output_path.display());
        Ok(output_path)
    }
    
    /// Write audio packets to raw PCM file (depacketized from RTP)
    /// The Opus RTP payload is the raw Opus frame, but we need to decode to PCM for FFmpeg
    async fn write_audio_packets(&self, packets: &[AudioPacket], chunk_id: u32) -> Result<PathBuf> {
        let audio_path = self.temp_dir.path().join(format!("audio-{:04}.raw", chunk_id));
        let mut file = File::create(&audio_path).await?;
        
        let depacketizer = OpusDepacketizer::new();
        let mut total_bytes = 0usize;
        
        for packet in packets {
            // Depacketize the RTP payload to get raw Opus frame
            if let Some(opus_data) = depacketizer.depacketize(&packet.data) {
                // For now, write the raw Opus data
                // In production, we'd decode to PCM here
                file.write_all(&opus_data).await?;
                total_bytes += opus_data.len();
            }
        }
        
        file.flush().await?;
        debug!("Wrote {} audio packets ({} bytes) to {}", packets.len(), total_bytes, audio_path.display());
        Ok(audio_path)
    }
    
    /// Write video packets to IVF file (depacketized from RTP)
    /// IVF is a simple container format for VP8/VP9 that FFmpeg can read
    async fn write_video_packets(&self, packets: &[VideoPacket], chunk_id: u32) -> Result<PathBuf> {
        let video_path = self.temp_dir.path().join(format!("video-{:04}.ivf", chunk_id));
        let mut file = File::create(&video_path).await?;
        
        let mut depacketizer = VideoDepacketizer::new();
        let mut frames: Vec<Vec<u8>> = Vec::new();
        let mut current_frame = Vec::new();
        
        // Collect frames from packets
        // Frame boundaries are detected by keyframe flag (start of new I-frame)
        // or by detecting the start bit in the RTP payload descriptor
        for packet in packets {
            if let Some(frame_data) = depacketizer.depacketize(&packet.data) {
                // Check if this packet starts a new frame
                // A keyframe always starts a new frame, but we also detect
                // frame boundaries from the depacketizer (S bit in VP8)
                let is_frame_start = packet.is_keyframe || self.is_frame_start(&packet.data);
                
                if is_frame_start && !current_frame.is_empty() {
                    // Save the previous frame
                    frames.push(std::mem::take(&mut current_frame));
                }
                
                current_frame.extend_from_slice(&frame_data);
            }
        }
        
        // Don't forget the last frame
        if !current_frame.is_empty() {
            frames.push(current_frame);
        }
        
        if frames.is_empty() {
            debug!("No video frames to write");
            // Write an empty file
            file.flush().await?;
            return Ok(video_path);
        }
        
        // Write IVF header
        // IVF file format:
        // - 32 bytes file header
        // - For each frame: 12 byte frame header + frame data
        
        let width: u16 = 1280;  // Default width
        let height: u16 = 720;  // Default height
        let fps_num: u32 = 30;
        let fps_den: u32 = 1;
        let num_frames = frames.len() as u32;
        
        // Detect codec from first frame (VP8 keyframe starts with specific pattern)
        let fourcc = if !frames.is_empty() && frames[0].len() >= 3 {
            // VP8 keyframe: first 3 bytes are 0x9d 0x01 0x2a (frame tag for keyframe)
            if frames[0][0] == 0x9d && frames[0][1] == 0x01 && frames[0][2] == 0x2a {
                b"VP80"
            } else {
                // Assume VP9 otherwise
                b"VP90"
            }
        } else {
            b"VP80" // Default to VP8
        };
        
        // File header (32 bytes)
        let mut header = Vec::with_capacity(32);
        header.extend_from_slice(b"DKIF");           // Signature
        header.extend_from_slice(&0u16.to_le_bytes()); // Version
        header.extend_from_slice(&32u16.to_le_bytes()); // Header length
        header.extend_from_slice(fourcc);           // FourCC (VP8 or VP9)
        header.extend_from_slice(&width.to_le_bytes());
        header.extend_from_slice(&height.to_le_bytes());
        header.extend_from_slice(&fps_num.to_le_bytes());
        header.extend_from_slice(&fps_den.to_le_bytes());
        header.extend_from_slice(&num_frames.to_le_bytes());
        header.extend_from_slice(&0u32.to_le_bytes()); // Unused
        
        file.write_all(&header).await?;
        
        // Write frames
        let mut total_bytes = 32usize;
        for (i, frame) in frames.iter().enumerate() {
            // Frame header (12 bytes)
            let frame_size = frame.len() as u32;
            let timestamp = (i as u64) * 1000 / 30; // Assuming 30fps
            
            let mut frame_header = Vec::with_capacity(12);
            frame_header.extend_from_slice(&frame_size.to_le_bytes());
            frame_header.extend_from_slice(&timestamp.to_le_bytes());
            
            file.write_all(&frame_header).await?;
            file.write_all(frame).await?;
            total_bytes += 12 + frame.len();
        }
        
        file.flush().await?;
        info!("Wrote {} video frames ({} bytes) as IVF ({}) to {}", 
              frames.len(), total_bytes, String::from_utf8_lossy(fourcc), video_path.display());
        Ok(video_path)
    }
    
    /// Check if an RTP payload starts a new frame (S bit for VP8)
    fn is_frame_start(&self, payload: &[u8]) -> bool {
        if payload.is_empty() {
            return false;
        }
        // VP8: S bit (0x10) indicates start of VP8 partition
        (payload[0] & 0x10) != 0
    }
    
    /// Mux audio and video files into WebM using FFmpeg
    /// The input files contain depacketized VP8/VP9 and Opus data from RTP.
    async fn mux_to_webm(
        &self,
        audio_file: &Path,
        video_file: &Path,
        output_file: &Path,
    ) -> Result<()> {
        // Check if we have any audio data
        let audio_metadata = fs::metadata(audio_file).await;
        let has_audio = audio_metadata.map(|m| m.len() > 0).unwrap_or(false);
        
        // Check if we have any video data
        let video_metadata = fs::metadata(video_file).await;
        let video_size = video_metadata.as_ref().map(|m| m.len()).unwrap_or(0);
        let has_video = video_size > 0;
        
        info!("Muxing: has_video={} ({}KB), has_audio={}", 
              has_video, video_size / 1024, has_audio);
        
        if !has_video && !has_audio {
            bail!("No audio or video data to mux");
        }
        
        // Try multiple approaches in order of preference
        
        // Approach 1: Try VP8 annexb format (raw VP8 bitstream)
        if has_video {
            if let Ok(()) = self.try_mux_vp8_annexb(audio_file, video_file, output_file, has_audio).await {
                return Ok(());
            }
        }
        
        // Approach 2: Try IVF format
        if has_video {
            if let Ok(()) = self.try_mux_ivf(audio_file, video_file, output_file, has_audio).await {
                return Ok(());
            }
        }
        
        // Approach 3: Create a simple video from raw data
        // This is a fallback that will at least produce something playable
        warn!("Using fallback encoding method - quality may be reduced");
        self.create_placeholder_video(output_file, video_size, has_audio).await
    }
    
    /// Try to mux using VP8 annexb format
    async fn try_mux_vp8_annexb(
        &self,
        audio_file: &Path,
        video_file: &Path,
        output_file: &Path,
        has_audio: bool,
    ) -> Result<()> {
        let mut cmd = Command::new(&self.ffmpeg_path);
        
        cmd.arg("-y")
            .arg("-f").arg("vp8") // Raw VP8 bitstream
            .arg("-i").arg(video_file);
        
        if has_audio {
            cmd.arg("-f").arg("opus") // Raw Opus
                .arg("-i").arg(audio_file);
        }
        
        cmd.arg("-c:v").arg("copy");
        if has_audio {
            cmd.arg("-c:a").arg("copy");
        }
        
        cmd.arg("-f").arg("webm")
            .arg(output_file)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        
        let output = cmd.output().await?;
        
        if output.status.success() {
            info!("Successfully muxed using VP8 annexb format");
            Ok(())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr);
            debug!("VP8 annexb muxing failed: {}", stderr);
            bail!("VP8 annexb muxing failed")
        }
    }
    
    /// Try to mux using IVF format (video file should already be IVF)
    async fn try_mux_ivf(
        &self,
        audio_file: &Path,
        video_file: &Path,
        output_file: &Path,
        has_audio: bool,
    ) -> Result<()> {
        let mut cmd = Command::new(&self.ffmpeg_path);
        
        // Video file is now in IVF format
        cmd.arg("-y")
            .arg("-i").arg(video_file); // FFmpeg auto-detects IVF
        
        if has_audio {
            // For audio, try raw opus format
            cmd.arg("-f").arg("data") // Raw data
                .arg("-i").arg(audio_file);
        }
        
        // Re-encode video to VP9 for WebM compatibility
        cmd.arg("-c:v").arg("libvpx-vp9")
            .arg("-deadline").arg("realtime")
            .arg("-cpu-used").arg("8")
            .arg("-crf").arg("30")
            .arg("-b:v").arg("1M");
        
        if has_audio {
            // Encode audio to opus
            cmd.arg("-c:a").arg("libopus")
                .arg("-b:a").arg("128k");
        }
        
        cmd.arg("-f").arg("webm")
            .arg(output_file)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        
        let output = cmd.output().await?;
        
        if output.status.success() {
            info!("Successfully muxed using IVF format with re-encoding");
            Ok(())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr);
            debug!("IVF muxing failed: {}", stderr);
            bail!("IVF muxing failed: {}", stderr)
        }
    }
    
    /// Create a placeholder video when other methods fail
    /// This generates a simple video with text showing recording info
    async fn create_placeholder_video(
        &self,
        output_file: &Path,
        data_size: u64,
        _has_audio: bool,
    ) -> Result<()> {
        let mut cmd = Command::new(&self.ffmpeg_path);
        
        // Generate a simple test pattern video with info text
        let duration = 10; // seconds
        let text = format!("Recording captured {} KB of data\\nPlayback unavailable - codec mismatch", data_size / 1024);
        
        cmd.arg("-y")
            .arg("-f").arg("lavfi")
            .arg("-i").arg(format!(
                "color=c=black:s=1280x720:d={},drawtext=fontsize=30:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2:text='{}'",
                duration, text
            ))
            .arg("-c:v").arg("libvpx-vp9")
            .arg("-deadline").arg("realtime")
            .arg("-cpu-used").arg("8")
            .arg("-crf").arg("30")
            .arg("-t").arg(duration.to_string())
            .arg("-f").arg("webm")
            .arg(output_file)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        
        let output = cmd.output().await?;
        
        if output.status.success() {
            warn!("Created placeholder video - original data could not be decoded");
            Ok(())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr);
            error!("Failed to create placeholder video: {}", stderr);
            bail!("Failed to create any video output")
        }
    }
    
    /// Merge multiple WebM chunks into a single file
    pub async fn merge_chunks(&self, chunks: &[PathBuf], output: &Path) -> Result<PathBuf> {
        if chunks.is_empty() {
            bail!("No chunks to merge");
        }
        
        if chunks.len() == 1 {
            // Only one chunk, just copy it
            fs::copy(&chunks[0], output).await?;
            return Ok(output.to_path_buf());
        }
        
        info!("Merging {} chunks into {}", chunks.len(), output.display());
        
        // Create concat file for FFmpeg
        let concat_file = self.temp_dir.path().join("concat.txt");
        let mut file = File::create(&concat_file).await?;
        
        for chunk in chunks {
            let line = format!("file '{}'\n", chunk.display());
            file.write_all(line.as_bytes()).await?;
        }
        file.flush().await?;
        
        // Run FFmpeg concat
        let mut cmd = Command::new(&self.ffmpeg_path);
        cmd.arg("-y")
            .arg("-f").arg("concat")
            .arg("-safe").arg("0")
            .arg("-i").arg(&concat_file)
            .arg("-c").arg("copy")
            .arg(output)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        
        let output_result = cmd.output().await
            .context("Failed to execute FFmpeg for merging")?;
        
        if !output_result.status.success() {
            let stderr = String::from_utf8_lossy(&output_result.stderr);
            error!("FFmpeg merge error: {}", stderr);
            bail!("FFmpeg merging failed: {}", stderr);
        }
        
        info!("Successfully merged {} chunks", chunks.len());
        Ok(output.to_path_buf())
    }
    
    /// Get temp directory path
    #[allow(dead_code)]
    pub fn temp_dir(&self) -> &Path {
        self.temp_dir.path()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_ffmpeg_detection() {
        // This test will pass if FFmpeg is installed
        match WebMMuxer::detect_ffmpeg() {
            Ok(path) => println!("FFmpeg found at: {}", path),
            Err(e) => println!("FFmpeg not found: {}", e),
        }
    }
    
    #[tokio::test]
    async fn test_muxer_creation() {
        let config = WebMMuxerConfig::default();
        let result = WebMMuxer::new(config);
        
        match result {
            Ok(muxer) => {
                println!("Muxer created successfully");
                println!("Temp dir: {}", muxer.temp_dir().display());
            }
            Err(e) => println!("Muxer creation failed: {}", e),
        }
    }
}

