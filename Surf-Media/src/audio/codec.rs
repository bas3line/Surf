#![allow(dead_code)]

use bytes::Bytes;
use tracing::debug;

#[derive(Debug, Clone)]
pub struct AudioCodecConfig {
    pub sample_rate: u32,
    pub channels: u8,
    pub bitrate: u32,
    pub complexity: u8,
    pub fec_enabled: bool,
    pub packet_loss_percent: u8,
    pub dtx_enabled: bool,
    pub application: OpusApplication,
    pub frame_size: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OpusApplication {
    Voip,
    Audio,
    LowDelay,
}

impl Default for AudioCodecConfig {
    fn default() -> Self {
        Self {
            sample_rate: 48000,
            channels: 2,
            bitrate: 64000,
            complexity: 10,
            fec_enabled: true,
            packet_loss_percent: 10,
            dtx_enabled: true,
            application: OpusApplication::Voip,
            frame_size: 960,
        }
    }
}

impl AudioCodecConfig {
    pub fn voice() -> Self {
        Self {
            sample_rate: 48000,
            channels: 1,
            bitrate: 32000,
            complexity: 8,
            fec_enabled: true,
            packet_loss_percent: 10,
            dtx_enabled: true,
            application: OpusApplication::Voip,
            frame_size: 960,
        }
    }

    pub fn high_quality() -> Self {
        Self {
            sample_rate: 48000,
            channels: 2,
            bitrate: 128000,
            complexity: 10,
            fec_enabled: true,
            packet_loss_percent: 5,
            dtx_enabled: false,
            application: OpusApplication::Audio,
            frame_size: 960,
        }
    }

    pub fn low_latency() -> Self {
        Self {
            sample_rate: 48000,
            channels: 2,
            bitrate: 96000,
            complexity: 5,
            fec_enabled: false,
            packet_loss_percent: 0,
            dtx_enabled: false,
            application: OpusApplication::LowDelay,
            frame_size: 480,
        }
    }
}

#[cfg(feature = "opus")]
mod opus_impl {
    use super::*;
    use audiopus::{
        coder::{Decoder as OpusDecoderInner, Encoder as OpusEncoderInner},
        Application, Bandwidth, Bitrate, Channels, SampleRate, Signal,
    };
    use crate::error::{MediaError, MediaResult};

    impl AudioCodecConfig {
        pub(super) fn to_audiopus_application(&self) -> Application {
            match self.application {
                OpusApplication::Voip => Application::Voip,
                OpusApplication::Audio => Application::Audio,
                OpusApplication::LowDelay => Application::LowDelay,
            }
        }

        pub(super) fn to_audiopus_sample_rate(&self) -> Result<SampleRate, MediaError> {
            match self.sample_rate {
                8000 => Ok(SampleRate::Hz8000),
                12000 => Ok(SampleRate::Hz12000),
                16000 => Ok(SampleRate::Hz16000),
                24000 => Ok(SampleRate::Hz24000),
                48000 => Ok(SampleRate::Hz48000),
                _ => Err(MediaError::validation(
                    format!("Invalid sample rate: {}", self.sample_rate),
                    Some("sample_rate".into()),
                )),
            }
        }

        pub(super) fn to_audiopus_channels(&self) -> Result<Channels, MediaError> {
            match self.channels {
                1 => Ok(Channels::Mono),
                2 => Ok(Channels::Stereo),
                _ => Err(MediaError::validation(
                    format!("Invalid channels: {}", self.channels),
                    Some("channels".into()),
                )),
            }
        }
    }

    pub struct OpusEncoder {
        encoder: OpusEncoderInner,
        config: AudioCodecConfig,
        output_buffer: Vec<u8>,
    }

    impl OpusEncoder {
        pub fn new(config: AudioCodecConfig) -> MediaResult<Self> {
            let sample_rate = config.to_audiopus_sample_rate()?;
            let channels = config.to_audiopus_channels()?;
            let application = config.to_audiopus_application();

            let mut encoder = OpusEncoderInner::new(sample_rate, channels, application)
                .map_err(|e| MediaError::audio_processing_failed(format!("Failed to create encoder: {}", e)))?;

            encoder
                .set_bitrate(Bitrate::BitsPerSecond(config.bitrate as i32))
                .map_err(|e| MediaError::audio_processing_failed(format!("Failed to set bitrate: {}", e)))?;

            encoder
                .set_complexity(config.complexity as i32)
                .map_err(|e| MediaError::audio_processing_failed(format!("Failed to set complexity: {}", e)))?;

            if config.fec_enabled {
                encoder.set_inband_fec(true).ok();
                encoder.set_packet_loss_perc(config.packet_loss_percent as i32).ok();
            }

            encoder.set_dtx(config.dtx_enabled).ok();

            let bandwidth = match config.sample_rate {
                8000 => Bandwidth::Narrowband,
                12000 => Bandwidth::Mediumband,
                16000 => Bandwidth::Wideband,
                24000 => Bandwidth::Superwideband,
                _ => Bandwidth::Fullband,
            };
            encoder.set_bandwidth(bandwidth).ok();

            if config.application == OpusApplication::Voip {
                encoder.set_signal(Signal::Voice).ok();
            }

            let output_buffer = vec![0u8; 4000];

            debug!(
                "Opus encoder: {}Hz, {}ch, {}bps",
                config.sample_rate, config.channels, config.bitrate
            );

            Ok(Self { encoder, config, output_buffer })
        }

        pub fn encode(&mut self, pcm: &[i16]) -> MediaResult<Bytes> {
            let frame_samples = self.config.frame_size * self.config.channels as usize;

            if pcm.len() != frame_samples {
                return Err(MediaError::audio_processing_failed(format!(
                    "Invalid frame size: expected {}, got {}",
                    frame_samples, pcm.len()
                )));
            }

            let encoded_len = self.encoder
                .encode(pcm, &mut self.output_buffer)
                .map_err(|e| MediaError::audio_processing_failed(format!("Encode failed: {}", e)))?;

            Ok(Bytes::copy_from_slice(&self.output_buffer[..encoded_len]))
        }

        pub fn encode_float(&mut self, pcm: &[f32]) -> MediaResult<Bytes> {
            let frame_samples = self.config.frame_size * self.config.channels as usize;

            if pcm.len() != frame_samples {
                return Err(MediaError::audio_processing_failed(format!(
                    "Invalid frame size: expected {}, got {}",
                    frame_samples, pcm.len()
                )));
            }

            let encoded_len = self.encoder
                .encode_float(pcm, &mut self.output_buffer)
                .map_err(|e| MediaError::audio_processing_failed(format!("Encode failed: {}", e)))?;

            Ok(Bytes::copy_from_slice(&self.output_buffer[..encoded_len]))
        }

        pub fn config(&self) -> &AudioCodecConfig {
            &self.config
        }

        pub fn reset(&mut self) -> MediaResult<()> {
            self.encoder
                .reset_state()
                .map_err(|e| MediaError::audio_processing_failed(format!("Reset failed: {}", e)))
        }
    }

    pub struct OpusDecoder {
        decoder: OpusDecoderInner,
        config: AudioCodecConfig,
        output_buffer: Vec<i16>,
        output_buffer_float: Vec<f32>,
        consecutive_losses: u32,
    }

    impl OpusDecoder {
        pub fn new(config: AudioCodecConfig) -> MediaResult<Self> {
            let sample_rate = config.to_audiopus_sample_rate()?;
            let channels = config.to_audiopus_channels()?;

            let decoder = OpusDecoderInner::new(sample_rate, channels)
                .map_err(|e| MediaError::audio_processing_failed(format!("Failed to create decoder: {}", e)))?;

            let max_samples = 5760 * config.channels as usize;

            debug!("Opus decoder: {}Hz, {}ch", config.sample_rate, config.channels);

            Ok(Self {
                decoder,
                config,
                output_buffer: vec![0i16; max_samples],
                output_buffer_float: vec![0f32; max_samples],
                consecutive_losses: 0,
            })
        }

        pub fn decode(&mut self, opus_data: &[u8]) -> MediaResult<Vec<i16>> {
            self.consecutive_losses = 0;

            let samples = self.decoder
                .decode(Some(opus_data), &mut self.output_buffer, false)
                .map_err(|e| MediaError::audio_processing_failed(format!("Decode failed: {}", e)))?;

            let total = samples * self.config.channels as usize;
            Ok(self.output_buffer[..total].to_vec())
        }

        pub fn decode_float(&mut self, opus_data: &[u8]) -> MediaResult<Vec<f32>> {
            self.consecutive_losses = 0;

            let samples = self.decoder
                .decode_float(Some(opus_data), &mut self.output_buffer_float, false)
                .map_err(|e| MediaError::audio_processing_failed(format!("Decode failed: {}", e)))?;

            let total = samples * self.config.channels as usize;
            Ok(self.output_buffer_float[..total].to_vec())
        }

        pub fn decode_fec(&mut self, next_packet: &[u8]) -> MediaResult<Vec<i16>> {
            let samples = self.decoder
                .decode(Some(next_packet), &mut self.output_buffer, true)
                .map_err(|e| MediaError::audio_processing_failed(format!("FEC decode failed: {}", e)))?;

            let total = samples * self.config.channels as usize;
            Ok(self.output_buffer[..total].to_vec())
        }

        pub fn decode_plc(&mut self) -> MediaResult<Vec<i16>> {
            self.consecutive_losses += 1;

            if self.consecutive_losses > 10 {
                warn!("High packet loss: {}", self.consecutive_losses);
            }

            let samples = self.decoder
                .decode(None::<&[u8]>, &mut self.output_buffer, false)
                .map_err(|e| MediaError::audio_processing_failed(format!("PLC failed: {}", e)))?;

            let total = samples * self.config.channels as usize;
            Ok(self.output_buffer[..total].to_vec())
        }

        pub fn config(&self) -> &AudioCodecConfig {
            &self.config
        }

        pub fn reset(&mut self) -> MediaResult<()> {
            self.consecutive_losses = 0;
            self.decoder
                .reset_state()
                .map_err(|e| MediaError::audio_processing_failed(format!("Reset failed: {}", e)))
        }

        pub fn consecutive_losses(&self) -> u32 {
            self.consecutive_losses
        }
    }
}

#[cfg(feature = "opus")]
pub use opus_impl::{OpusEncoder, OpusDecoder};

#[cfg(not(feature = "opus"))]
mod stub_impl {
    use super::*;

    pub struct OpusEncoder {
        config: AudioCodecConfig,
    }

    impl OpusEncoder {
        pub fn new(config: AudioCodecConfig) -> Result<Self, String> {
            debug!("Opus encoder stub: {}Hz, {}ch", config.sample_rate, config.channels);
            Ok(Self { config })
        }

        pub fn encode(&mut self, pcm: &[i16]) -> Result<Bytes, String> {
            let bytes: Vec<u8> = pcm.iter()
                .flat_map(|&s| s.to_le_bytes())
                .collect();
            Ok(Bytes::from(bytes))
        }

        pub fn encode_float(&mut self, pcm: &[f32]) -> Result<Bytes, String> {
            let i16_samples: Vec<i16> = pcm.iter()
                .map(|&s| (s.clamp(-1.0, 1.0) * 32767.0) as i16)
                .collect();
            self.encode(&i16_samples)
        }

        pub fn config(&self) -> &AudioCodecConfig {
            &self.config
        }

        pub fn reset(&mut self) -> Result<(), String> {
            Ok(())
        }
    }

    pub struct OpusDecoder {
        config: AudioCodecConfig,
        consecutive_losses: u32,
    }

    impl OpusDecoder {
        pub fn new(config: AudioCodecConfig) -> Result<Self, String> {
            debug!("Opus decoder stub: {}Hz, {}ch", config.sample_rate, config.channels);
            Ok(Self { config, consecutive_losses: 0 })
        }

        pub fn decode(&mut self, opus_data: &[u8]) -> Result<Vec<i16>, String> {
            self.consecutive_losses = 0;
            let samples: Vec<i16> = opus_data.chunks(2)
                .map(|chunk| {
                    if chunk.len() == 2 {
                        i16::from_le_bytes([chunk[0], chunk[1]])
                    } else {
                        0
                    }
                })
                .collect();
            Ok(samples)
        }

        pub fn decode_float(&mut self, opus_data: &[u8]) -> Result<Vec<f32>, String> {
            let i16_samples = self.decode(opus_data)?;
            Ok(i16_samples.iter().map(|&s| s as f32 / 32768.0).collect())
        }

        pub fn decode_fec(&mut self, next_packet: &[u8]) -> Result<Vec<i16>, String> {
            self.decode(next_packet)
        }

        pub fn decode_plc(&mut self) -> Result<Vec<i16>, String> {
            self.consecutive_losses += 1;
            let frame_size = self.config.frame_size * self.config.channels as usize;
            Ok(vec![0i16; frame_size])
        }

        pub fn config(&self) -> &AudioCodecConfig {
            &self.config
        }

        pub fn reset(&mut self) -> Result<(), String> {
            self.consecutive_losses = 0;
            Ok(())
        }

        pub fn consecutive_losses(&self) -> u32 {
            self.consecutive_losses
        }
    }
}

#[cfg(not(feature = "opus"))]
#[allow(unused_imports)]
pub use stub_impl::{OpusEncoder, OpusDecoder};

#[derive(Debug, Clone, Copy)]
pub struct OpusPacketInfo {
    pub frame_count: u8,
    pub frame_samples: usize,
    pub bandwidth: OpusBandwidth,
    pub is_stereo: bool,
}

#[derive(Debug, Clone, Copy)]
pub enum OpusBandwidth {
    Narrowband,
    Mediumband,
    Wideband,
    Superwideband,
    Fullband,
}

pub fn parse_opus_packet(data: &[u8]) -> Option<OpusPacketInfo> {
    if data.is_empty() {
        return None;
    }

    let toc = data[0];
    let config = (toc >> 3) & 0x1F;
    let s = (toc >> 2) & 0x01;
    let c = toc & 0x03;

    let (bandwidth, frame_samples) = match config {
        0..=3 => (OpusBandwidth::Narrowband, [480, 960, 1920, 2880][config as usize]),
        4..=7 => (OpusBandwidth::Mediumband, [480, 960, 1920, 2880][(config - 4) as usize]),
        8..=11 => (OpusBandwidth::Wideband, [480, 960, 1920, 2880][(config - 8) as usize]),
        12..=15 => (OpusBandwidth::Superwideband, [480, 960, 1920, 2880][(config - 12) as usize]),
        16..=19 => (OpusBandwidth::Fullband, [480, 960, 1920, 2880][(config - 16) as usize]),
        20..=23 => (OpusBandwidth::Fullband, [480, 960][((config - 20) / 2) as usize]),
        24..=27 => (OpusBandwidth::Fullband, [480, 960][((config - 24) / 2) as usize]),
        28..=31 => (OpusBandwidth::Fullband, [480, 960][((config - 28) / 2) as usize]),
        _ => return None,
    };

    let frame_count = match c {
        0 => 1,
        1 | 2 => 2,
        3 => {
            if data.len() < 2 { return None; }
            data[1] & 0x3F
        }
        _ => return None,
    };

    Some(OpusPacketInfo { frame_count, frame_samples, bandwidth, is_stereo: s == 1 })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_config_presets() {
        let voice = AudioCodecConfig::voice();
        assert_eq!(voice.channels, 1);
        assert_eq!(voice.application, OpusApplication::Voip);

        let hq = AudioCodecConfig::high_quality();
        assert_eq!(hq.bitrate, 128000);

        let ll = AudioCodecConfig::low_latency();
        assert_eq!(ll.frame_size, 480);
    }

    #[test]
    fn test_parse_opus_packet() {
        let data = [0x78, 0x00];
        let info = parse_opus_packet(&data);
        assert!(info.is_some());
    }
}
