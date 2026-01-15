#![allow(dead_code)]

use rubato::{
    Resampler, SincFixedIn, SincInterpolationParameters, SincInterpolationType, WindowFunction,
};
use tracing::debug;

use crate::error::{MediaError, MediaResult};

#[derive(Debug, Clone)]
pub struct AudioProcessorConfig {
    pub input_sample_rate: u32,
    pub output_sample_rate: u32,
    pub input_channels: u8,
    pub output_channels: u8,
    pub resample_quality: f64,
    pub auto_gain: bool,
    pub target_peak_db: f32,
    pub limiter_enabled: bool,
    pub limiter_threshold_db: f32,
}

impl Default for AudioProcessorConfig {
    fn default() -> Self {
        Self {
            input_sample_rate: 48000,
            output_sample_rate: 48000,
            input_channels: 2,
            output_channels: 2,
            resample_quality: 0.95,
            auto_gain: false,
            target_peak_db: -3.0,
            limiter_enabled: true,
            limiter_threshold_db: -1.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct ProcessedAudio {
    pub samples: Vec<i16>,
    pub samples_float: Vec<f32>,
    pub rms_db: f32,
    pub peak_db: f32,
    pub loudness_db: f32,
    pub duration_ms: f32,
    pub sample_rate: u32,
    pub channels: u8,
}

pub struct AudioProcessor {
    config: AudioProcessorConfig,
    resampler: Option<SincFixedIn<f32>>,
    loudness_history: Vec<f32>,
}

impl AudioProcessor {
    pub fn new(config: AudioProcessorConfig) -> MediaResult<Self> {
        let resampler = if config.input_sample_rate != config.output_sample_rate {
            let params = SincInterpolationParameters {
                sinc_len: 256,
                f_cutoff: 0.95,
                interpolation: SincInterpolationType::Linear,
                oversampling_factor: 256,
                window: WindowFunction::BlackmanHarris2,
            };

            let ratio = config.output_sample_rate as f64 / config.input_sample_rate as f64;

            let resampler = SincFixedIn::<f32>::new(
                ratio,
                2.0,
                params,
                1024,
                config.input_channels as usize,
            )
            .map_err(|e| MediaError::audio_processing_failed(format!("Resampler init failed: {}", e)))?;

            debug!("Resampler: {}Hz -> {}Hz", config.input_sample_rate, config.output_sample_rate);
            Some(resampler)
        } else {
            None
        };

        Ok(Self {
            config,
            resampler,
            loudness_history: Vec::with_capacity(100),
        })
    }

    pub fn process(&mut self, samples: &[i16]) -> MediaResult<ProcessedAudio> {
        let float_samples: Vec<f32> = samples.iter().map(|&s| s as f32 / 32768.0).collect();
        self.process_float(&float_samples)
    }

    pub fn process_float(&mut self, samples: &[f32]) -> MediaResult<ProcessedAudio> {
        let input_channels = self.config.input_channels as usize;
        let output_channels = self.config.output_channels as usize;

        let channel_converted = if input_channels != output_channels {
            self.convert_channels(samples, input_channels, output_channels)
        } else {
            samples.to_vec()
        };

        let resampled = if let Some(ref mut resampler) = self.resampler {
            Self::resample_internal(resampler, &channel_converted, output_channels)?
        } else {
            channel_converted
        };

        let (rms_db, peak_db) = self.calculate_levels(&resampled);
        let loudness_db = self.calculate_loudness(&resampled);

        let gained = if self.config.auto_gain {
            self.apply_auto_gain(&resampled, peak_db)
        } else {
            resampled
        };

        let limited = if self.config.limiter_enabled {
            self.apply_limiter(&gained)
        } else {
            gained
        };

        let samples_i16: Vec<i16> = limited
            .iter()
            .map(|&s| (s.clamp(-1.0, 1.0) * 32767.0) as i16)
            .collect();

        let duration_ms = (samples_i16.len() as f32 / output_channels as f32)
            / self.config.output_sample_rate as f32
            * 1000.0;

        Ok(ProcessedAudio {
            samples: samples_i16,
            samples_float: limited,
            rms_db,
            peak_db,
            loudness_db,
            duration_ms,
            sample_rate: self.config.output_sample_rate,
            channels: self.config.output_channels,
        })
    }

    fn convert_channels(&self, samples: &[f32], from: usize, to: usize) -> Vec<f32> {
        match (from, to) {
            (1, 2) => samples.iter().flat_map(|&s| [s, s]).collect(),
            (2, 1) => samples
                .chunks(2)
                .map(|c| if c.len() == 2 { (c[0] + c[1]) * 0.5 } else { c[0] })
                .collect(),
            _ => samples.to_vec(),
        }
    }

    fn resample_internal(
        resampler: &mut SincFixedIn<f32>,
        samples: &[f32],
        channels: usize,
    ) -> MediaResult<Vec<f32>> {
        let frames = samples.len() / channels;
        let mut deinterleaved: Vec<Vec<f32>> = (0..channels).map(|_| Vec::with_capacity(frames)).collect();

        for (i, sample) in samples.iter().enumerate() {
            deinterleaved[i % channels].push(*sample);
        }

        let resampled = resampler
            .process(&deinterleaved, None)
            .map_err(|e| MediaError::audio_processing_failed(format!("Resample failed: {}", e)))?;

        let output_frames = resampled[0].len();
        let mut interleaved = Vec::with_capacity(output_frames * channels);

        for i in 0..output_frames {
            for ch in 0..channels {
                interleaved.push(resampled[ch][i]);
            }
        }

        Ok(interleaved)
    }

    fn calculate_levels(&self, samples: &[f32]) -> (f32, f32) {
        if samples.is_empty() {
            return (-96.0, -96.0);
        }

        let mut sum_sq = 0.0f64;
        let mut peak = 0.0f32;

        for &sample in samples {
            let abs = sample.abs();
            sum_sq += (sample as f64) * (sample as f64);
            if abs > peak { peak = abs; }
        }

        let rms = (sum_sq / samples.len() as f64).sqrt() as f32;
        let rms_db = if rms > 0.0 { 20.0 * rms.log10() } else { -96.0 };
        let peak_db = if peak > 0.0 { 20.0 * peak.log10() } else { -96.0 };

        (rms_db.max(-96.0), peak_db.max(-96.0))
    }

    fn calculate_loudness(&mut self, samples: &[f32]) -> f32 {
        let (rms_db, _) = self.calculate_levels(samples);
        self.loudness_history.push(rms_db);
        if self.loudness_history.len() > 100 {
            self.loudness_history.remove(0);
        }
        self.loudness_history.iter().sum::<f32>() / self.loudness_history.len() as f32
    }

    fn apply_auto_gain(&self, samples: &[f32], current_peak_db: f32) -> Vec<f32> {
        let target = db_to_linear(self.config.target_peak_db);
        let current = db_to_linear(current_peak_db);

        if current < 0.001 {
            return samples.to_vec();
        }

        let gain = (target / current).min(10.0);
        samples.iter().map(|&s| s * gain).collect()
    }

    fn apply_limiter(&self, samples: &[f32]) -> Vec<f32> {
        let threshold = db_to_linear(self.config.limiter_threshold_db);

        samples.iter().map(|&s| {
            if s.abs() > threshold {
                let sign = s.signum();
                let abs_s = s.abs();
                sign * (threshold + (abs_s - threshold).tanh() * (1.0 - threshold))
            } else {
                s
            }
        }).collect()
    }

    pub fn config(&self) -> &AudioProcessorConfig {
        &self.config
    }

    pub fn reset(&mut self) {
        self.loudness_history.clear();
        if let Some(ref mut resampler) = self.resampler {
            resampler.reset();
        }
    }
}

pub fn db_to_linear(db: f32) -> f32 {
    10.0f32.powf(db / 20.0)
}

pub fn linear_to_db(linear: f32) -> f32 {
    if linear > 0.0 { 20.0 * linear.log10() } else { -96.0 }
}

pub fn i16_to_f32(samples: &[i16]) -> Vec<f32> {
    samples.iter().map(|&s| s as f32 / 32768.0).collect()
}

pub fn f32_to_i16(samples: &[f32]) -> Vec<i16> {
    samples.iter().map(|&s| (s.clamp(-1.0, 1.0) * 32767.0) as i16).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_channel_conversion() {
        let config = AudioProcessorConfig {
            input_channels: 1,
            output_channels: 2,
            ..Default::default()
        };
        let processor = AudioProcessor::new(config).unwrap();

        let mono = vec![0.5f32, -0.5, 0.25];
        let stereo = processor.convert_channels(&mono, 1, 2);
        assert_eq!(stereo, vec![0.5, 0.5, -0.5, -0.5, 0.25, 0.25]);
    }

    #[test]
    fn test_level_calculation() {
        let config = AudioProcessorConfig::default();
        let processor = AudioProcessor::new(config).unwrap();

        let samples = vec![1.0f32; 100];
        let (_, peak_db) = processor.calculate_levels(&samples);
        assert!((peak_db - 0.0).abs() < 0.1);
    }

    #[test]
    fn test_db_conversions() {
        assert!((db_to_linear(0.0) - 1.0).abs() < 0.001);
        assert!((db_to_linear(-6.0) - 0.501).abs() < 0.01);
        assert!((linear_to_db(1.0) - 0.0).abs() < 0.001);
    }
}
