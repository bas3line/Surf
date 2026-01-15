#![allow(dead_code)]

use std::collections::HashMap;

use super::processor::{db_to_linear, linear_to_db};

#[derive(Debug, Clone)]
pub struct AudioMixerConfig {
    pub sample_rate: u32,
    pub channels: u8,
    pub frame_size: usize,
    pub max_sources: usize,
    pub auto_gain_reduction: bool,
    pub headroom_db: f32,
}

impl Default for AudioMixerConfig {
    fn default() -> Self {
        Self {
            sample_rate: 48000,
            channels: 2,
            frame_size: 960,
            max_sources: 32,
            auto_gain_reduction: true,
            headroom_db: -3.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct AudioSource {
    pub id: String,
    pub samples: Vec<f32>,
    pub volume: f32,
    pub muted: bool,
    pub pan: f32,
}

impl AudioSource {
    pub fn new(id: impl Into<String>, samples: Vec<f32>) -> Self {
        Self {
            id: id.into(),
            samples,
            volume: 1.0,
            muted: false,
            pan: 0.0,
        }
    }

    pub fn with_volume(mut self, volume: f32) -> Self {
        self.volume = volume;
        self
    }

    pub fn with_pan(mut self, pan: f32) -> Self {
        self.pan = pan.clamp(-1.0, 1.0);
        self
    }

    pub fn muted(mut self) -> Self {
        self.muted = true;
        self
    }
}

#[derive(Debug, Clone)]
pub struct MixedAudio {
    pub samples: Vec<f32>,
    pub samples_i16: Vec<i16>,
    pub source_count: usize,
    pub contributing_sources: Vec<String>,
    pub peak_db: f32,
    pub gain_reduction_db: f32,
}

pub struct AudioMixer {
    config: AudioMixerConfig,
    source_volumes: HashMap<String, f32>,
    mix_buffer: Vec<f32>,
}

impl AudioMixer {
    pub fn new(config: AudioMixerConfig) -> Self {
        let buffer_size = config.frame_size * config.channels as usize;
        Self {
            config,
            source_volumes: HashMap::new(),
            mix_buffer: vec![0.0; buffer_size],
        }
    }

    pub fn mix(&mut self, sources: &[AudioSource]) -> MixedAudio {
        let buffer_size = self.config.frame_size * self.config.channels as usize;
        self.mix_buffer.fill(0.0);

        let mut contributing_sources = Vec::new();
        let mut active_count = 0;

        for source in sources {
            if source.muted || source.samples.is_empty() {
                continue;
            }

            active_count += 1;
            contributing_sources.push(source.id.clone());

            let volume = self.source_volumes
                .entry(source.id.clone())
                .or_insert(source.volume);
            *volume = source.volume;

            self.mix_source(source, buffer_size);
        }

        let gain_reduction_db = if self.config.auto_gain_reduction && active_count > 1 {
            self.apply_gain_reduction(active_count)
        } else {
            0.0
        };

        let headroom_linear = db_to_linear(self.config.headroom_db);
        for sample in &mut self.mix_buffer {
            *sample *= headroom_linear;
        }

        let peak = self.mix_buffer.iter().map(|s| s.abs()).fold(0.0f32, f32::max);
        let peak_db = linear_to_db(peak);

        self.soft_clip();

        let samples_i16: Vec<i16> = self.mix_buffer
            .iter()
            .map(|&s| (s.clamp(-1.0, 1.0) * 32767.0) as i16)
            .collect();

        MixedAudio {
            samples: self.mix_buffer.clone(),
            samples_i16,
            source_count: active_count,
            contributing_sources,
            peak_db,
            gain_reduction_db,
        }
    }

    pub fn mix_for_participant(&mut self, sources: &[AudioSource], exclude_id: &str) -> MixedAudio {
        let filtered: Vec<AudioSource> = sources
            .iter()
            .filter(|s| s.id != exclude_id)
            .cloned()
            .collect();
        self.mix(&filtered)
    }

    fn mix_source(&mut self, source: &AudioSource, buffer_size: usize) {
        let channels = self.config.channels as usize;
        let sample_len = source.samples.len().min(buffer_size);

        if channels == 2 && source.pan != 0.0 {
            let left_gain = source.volume * (1.0 - source.pan.max(0.0));
            let right_gain = source.volume * (1.0 + source.pan.min(0.0));

            for i in 0..sample_len / 2 {
                let left_idx = i * 2;
                let right_idx = i * 2 + 1;

                if right_idx < sample_len && right_idx < self.mix_buffer.len() {
                    self.mix_buffer[left_idx] += source.samples[left_idx] * left_gain;
                    self.mix_buffer[right_idx] += source.samples[right_idx] * right_gain;
                }
            }
        } else {
            for i in 0..sample_len {
                if i < self.mix_buffer.len() {
                    self.mix_buffer[i] += source.samples[i] * source.volume;
                }
            }
        }
    }

    fn apply_gain_reduction(&mut self, source_count: usize) -> f32 {
        let reduction_db = -3.0 * (source_count as f32).log2();
        let reduction_linear = db_to_linear(reduction_db);

        for sample in &mut self.mix_buffer {
            *sample *= reduction_linear;
        }

        reduction_db
    }

    fn soft_clip(&mut self) {
        for sample in &mut self.mix_buffer {
            if sample.abs() > 0.9 {
                *sample = sample.signum() * (0.9 + (sample.abs() - 0.9).tanh() * 0.1);
            }
        }
    }

    pub fn set_source_volume(&mut self, source_id: &str, volume: f32) {
        self.source_volumes.insert(source_id.to_string(), volume);
    }

    pub fn get_source_volume(&self, source_id: &str) -> Option<f32> {
        self.source_volumes.get(source_id).copied()
    }

    pub fn remove_source(&mut self, source_id: &str) {
        self.source_volumes.remove(source_id);
    }

    pub fn reset(&mut self) {
        self.source_volumes.clear();
        self.mix_buffer.fill(0.0);
    }

    pub fn config(&self) -> &AudioMixerConfig {
        &self.config
    }
}

pub fn create_silence(config: &AudioMixerConfig) -> Vec<f32> {
    vec![0.0f32; config.frame_size * config.channels as usize]
}

pub fn create_comfort_noise(config: &AudioMixerConfig, level_db: f32) -> Vec<f32> {
    let size = config.frame_size * config.channels as usize;
    let amplitude = db_to_linear(level_db);

    (0..size)
        .map(|i| {
            let white = (rand_simple(i as u32) * 2.0 - 1.0) * amplitude;
            white * 0.7
        })
        .collect()
}

fn rand_simple(seed: u32) -> f32 {
    let mut x = seed.wrapping_add(0x9E3779B9);
    x = (x ^ (x >> 16)).wrapping_mul(0x85EBCA6B);
    x = (x ^ (x >> 13)).wrapping_mul(0xC2B2AE35);
    x = x ^ (x >> 16);
    (x as f32) / (u32::MAX as f32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_simple_mixing() {
        let config = AudioMixerConfig {
            frame_size: 10,
            channels: 1,
            ..Default::default()
        };
        let mut mixer = AudioMixer::new(config);

        let source1 = AudioSource::new("user1", vec![0.5; 10]);
        let source2 = AudioSource::new("user2", vec![0.3; 10]);

        let mixed = mixer.mix(&[source1, source2]);

        assert_eq!(mixed.source_count, 2);
        assert_eq!(mixed.contributing_sources.len(), 2);
    }

    #[test]
    fn test_n1_mixing() {
        let config = AudioMixerConfig {
            frame_size: 10,
            channels: 1,
            auto_gain_reduction: false,
            headroom_db: 0.0,
            ..Default::default()
        };
        let mut mixer = AudioMixer::new(config);

        let source1 = AudioSource::new("user1", vec![0.5; 10]);
        let source2 = AudioSource::new("user2", vec![0.3; 10]);
        let source3 = AudioSource::new("user3", vec![0.2; 10]);

        let mixed = mixer.mix_for_participant(&[source1, source2, source3], "user1");

        assert_eq!(mixed.source_count, 2);
        assert!(!mixed.contributing_sources.contains(&"user1".to_string()));
    }

    #[test]
    fn test_muted_source() {
        let config = AudioMixerConfig {
            frame_size: 10,
            channels: 1,
            ..Default::default()
        };
        let mut mixer = AudioMixer::new(config);

        let source1 = AudioSource::new("user1", vec![0.5; 10]);
        let source2 = AudioSource::new("user2", vec![0.3; 10]).muted();

        let mixed = mixer.mix(&[source1, source2]);

        assert_eq!(mixed.source_count, 1);
    }
}
