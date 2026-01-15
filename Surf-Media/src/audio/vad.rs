#![allow(dead_code)]

use std::collections::VecDeque;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum VadState {
    Silence,
    Speech,
    Uncertain,
}

#[derive(Debug, Clone)]
pub struct VadResult {
    pub state: VadState,
    pub is_speech: bool,
    pub energy_db: f32,
    pub zero_crossing_rate: f32,
    pub speech_probability: f32,
}

#[derive(Debug, Clone)]
pub struct VadConfig {
    pub sample_rate: u32,
    pub frame_size: usize,
    pub energy_threshold_db: f32,
    pub zcr_threshold: f32,
    pub hangover_frames: usize,
    pub min_speech_frames: usize,
}

impl Default for VadConfig {
    fn default() -> Self {
        Self {
            sample_rate: 48000,
            frame_size: 960,
            energy_threshold_db: -40.0,
            zcr_threshold: 0.15,
            hangover_frames: 10,
            min_speech_frames: 3,
        }
    }
}

pub struct VoiceActivityDetector {
    config: VadConfig,
    energy_history: VecDeque<f32>,
    state: VadState,
    speech_frames: usize,
    silence_frames: usize,
    hangover_count: usize,
    noise_floor_db: f32,
}

impl VoiceActivityDetector {
    pub fn new(config: VadConfig) -> Self {
        Self {
            config,
            energy_history: VecDeque::with_capacity(50),
            state: VadState::Silence,
            speech_frames: 0,
            silence_frames: 0,
            hangover_count: 0,
            noise_floor_db: -60.0,
        }
    }

    pub fn process(&mut self, samples: &[f32]) -> VadResult {
        let energy_db = self.calculate_energy_db(samples);
        let zcr = self.calculate_zcr(samples);

        self.update_noise_floor(energy_db);

        let energy_above_threshold = energy_db > self.config.energy_threshold_db;
        let energy_above_noise = energy_db > (self.noise_floor_db + 10.0);
        let zcr_in_speech_range = zcr > 0.02 && zcr < self.config.zcr_threshold;

        let speech_indicators = [
            energy_above_threshold,
            energy_above_noise,
            zcr_in_speech_range,
        ];
        let speech_score = speech_indicators.iter().filter(|&&x| x).count();

        let is_likely_speech = speech_score >= 2;

        self.update_state(is_likely_speech);

        let speech_probability = match self.state {
            VadState::Speech => 0.8 + (speech_score as f32 * 0.067),
            VadState::Uncertain => 0.4 + (speech_score as f32 * 0.1),
            VadState::Silence => speech_score as f32 * 0.1,
        };

        VadResult {
            state: self.state,
            is_speech: self.state == VadState::Speech,
            energy_db,
            zero_crossing_rate: zcr,
            speech_probability: speech_probability.min(1.0),
        }
    }

    fn calculate_energy_db(&mut self, samples: &[f32]) -> f32 {
        if samples.is_empty() {
            return -96.0;
        }

        let sum_sq: f64 = samples.iter().map(|&s| (s as f64) * (s as f64)).sum();
        let rms = (sum_sq / samples.len() as f64).sqrt() as f32;

        let db = if rms > 0.0 { 20.0 * rms.log10() } else { -96.0 };

        self.energy_history.push_back(db);
        if self.energy_history.len() > 50 {
            self.energy_history.pop_front();
        }

        db
    }

    fn calculate_zcr(&self, samples: &[f32]) -> f32 {
        if samples.len() < 2 {
            return 0.0;
        }

        let crossings: usize = samples.windows(2)
            .filter(|w| (w[0] >= 0.0) != (w[1] >= 0.0))
            .count();

        crossings as f32 / (samples.len() - 1) as f32
    }

    fn update_noise_floor(&mut self, _energy_db: f32) {
        if self.state == VadState::Silence && self.energy_history.len() >= 10 {
            let min_energy = self.energy_history.iter()
                .copied()
                .fold(f32::INFINITY, f32::min);

            self.noise_floor_db = self.noise_floor_db * 0.99 + min_energy * 0.01;
            self.noise_floor_db = self.noise_floor_db.max(-70.0).min(-30.0);
        }
    }

    fn update_state(&mut self, is_likely_speech: bool) {
        match self.state {
            VadState::Silence => {
                if is_likely_speech {
                    self.speech_frames += 1;
                    if self.speech_frames >= self.config.min_speech_frames {
                        self.state = VadState::Speech;
                        self.hangover_count = self.config.hangover_frames;
                    } else {
                        self.state = VadState::Uncertain;
                    }
                } else {
                    self.speech_frames = 0;
                }
            }
            VadState::Uncertain => {
                if is_likely_speech {
                    self.speech_frames += 1;
                    if self.speech_frames >= self.config.min_speech_frames {
                        self.state = VadState::Speech;
                        self.hangover_count = self.config.hangover_frames;
                    }
                } else {
                    self.speech_frames = 0;
                    self.state = VadState::Silence;
                }
            }
            VadState::Speech => {
                if is_likely_speech {
                    self.hangover_count = self.config.hangover_frames;
                    self.silence_frames = 0;
                } else {
                    self.silence_frames += 1;
                    if self.hangover_count > 0 {
                        self.hangover_count -= 1;
                    } else {
                        self.state = VadState::Silence;
                        self.speech_frames = 0;
                    }
                }
            }
        }
    }

    pub fn reset(&mut self) {
        self.energy_history.clear();
        self.state = VadState::Silence;
        self.speech_frames = 0;
        self.silence_frames = 0;
        self.hangover_count = 0;
    }

    pub fn state(&self) -> VadState {
        self.state
    }

    pub fn noise_floor_db(&self) -> f32 {
        self.noise_floor_db
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_silence_detection() {
        let config = VadConfig::default();
        let mut vad = VoiceActivityDetector::new(config);

        let silence = vec![0.0001f32; 960];
        let result = vad.process(&silence);

        assert!(!result.is_speech);
        assert!(result.energy_db < -40.0);
    }

    #[test]
    fn test_speech_detection() {
        let config = VadConfig {
            min_speech_frames: 1,
            ..Default::default()
        };
        let mut vad = VoiceActivityDetector::new(config);

        let mut speech = Vec::with_capacity(960);
        for i in 0..960 {
            let t = i as f32 / 48000.0;
            speech.push((t * 440.0 * 2.0 * std::f32::consts::PI).sin() * 0.3);
        }

        for _ in 0..5 {
            vad.process(&speech);
        }

        let result = vad.process(&speech);
        assert!(result.energy_db > -40.0);
    }

    #[test]
    fn test_hangover() {
        let config = VadConfig {
            min_speech_frames: 1,
            hangover_frames: 3,
            ..Default::default()
        };
        let mut vad = VoiceActivityDetector::new(config);

        let speech = vec![0.3f32; 960];
        let silence = vec![0.0001f32; 960];

        for _ in 0..5 {
            vad.process(&speech);
        }

        assert!(vad.state() == VadState::Speech);

        vad.process(&silence);
        assert!(vad.state() == VadState::Speech);

        for _ in 0..5 {
            vad.process(&silence);
        }

        assert!(vad.state() == VadState::Silence);
    }
}
