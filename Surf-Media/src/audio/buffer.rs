#![allow(dead_code)]

use bytes::Bytes;
use std::collections::VecDeque;

#[derive(Debug, Clone)]
pub struct AudioBuffer {
    samples: Vec<f32>,
    sample_rate: u32,
    channels: u8,
    capacity_samples: usize,
}

impl AudioBuffer {
    pub fn new(sample_rate: u32, channels: u8, duration_ms: u32) -> Self {
        let capacity = (sample_rate * duration_ms / 1000) as usize * channels as usize;
        Self {
            samples: Vec::with_capacity(capacity),
            sample_rate,
            channels,
            capacity_samples: capacity,
        }
    }

    pub fn push(&mut self, samples: &[f32]) {
        self.samples.extend_from_slice(samples);
        if self.samples.len() > self.capacity_samples {
            let excess = self.samples.len() - self.capacity_samples;
            self.samples.drain(0..excess);
        }
    }

    pub fn push_i16(&mut self, samples: &[i16]) {
        let float: Vec<f32> = samples.iter().map(|&s| s as f32 / 32768.0).collect();
        self.push(&float);
    }

    pub fn take(&mut self, count: usize) -> Vec<f32> {
        let count = count.min(self.samples.len());
        self.samples.drain(0..count).collect()
    }

    pub fn take_all(&mut self) -> Vec<f32> {
        std::mem::take(&mut self.samples)
    }

    pub fn peek(&self, count: usize) -> &[f32] {
        let count = count.min(self.samples.len());
        &self.samples[0..count]
    }

    pub fn len(&self) -> usize {
        self.samples.len()
    }

    pub fn is_empty(&self) -> bool {
        self.samples.is_empty()
    }

    pub fn duration_ms(&self) -> f32 {
        (self.samples.len() as f32 / self.channels as f32) / self.sample_rate as f32 * 1000.0
    }

    pub fn clear(&mut self) {
        self.samples.clear();
    }

    pub fn as_slice(&self) -> &[f32] {
        &self.samples
    }

    pub fn to_i16(&self) -> Vec<i16> {
        self.samples.iter().map(|&s| (s.clamp(-1.0, 1.0) * 32767.0) as i16).collect()
    }

    pub fn to_bytes(&self) -> Bytes {
        let i16_samples = self.to_i16();
        let bytes: Vec<u8> = i16_samples.iter()
            .flat_map(|&s| s.to_le_bytes())
            .collect();
        Bytes::from(bytes)
    }
}

pub struct AudioRingBuffer {
    buffer: VecDeque<f32>,
    capacity: usize,
    sample_rate: u32,
    channels: u8,
}

impl AudioRingBuffer {
    pub fn new(sample_rate: u32, channels: u8, duration_ms: u32) -> Self {
        let capacity = (sample_rate * duration_ms / 1000) as usize * channels as usize;
        Self {
            buffer: VecDeque::with_capacity(capacity),
            capacity,
            sample_rate,
            channels,
        }
    }

    pub fn push(&mut self, samples: &[f32]) {
        for &sample in samples {
            if self.buffer.len() >= self.capacity {
                self.buffer.pop_front();
            }
            self.buffer.push_back(sample);
        }
    }

    pub fn push_i16(&mut self, samples: &[i16]) {
        for &sample in samples {
            if self.buffer.len() >= self.capacity {
                self.buffer.pop_front();
            }
            self.buffer.push_back(sample as f32 / 32768.0);
        }
    }

    pub fn read(&mut self, count: usize) -> Vec<f32> {
        let count = count.min(self.buffer.len());
        self.buffer.drain(0..count).collect()
    }

    pub fn peek(&self, count: usize) -> Vec<f32> {
        let count = count.min(self.buffer.len());
        self.buffer.iter().take(count).copied().collect()
    }

    pub fn len(&self) -> usize {
        self.buffer.len()
    }

    pub fn is_empty(&self) -> bool {
        self.buffer.is_empty()
    }

    pub fn available_frames(&self) -> usize {
        self.buffer.len() / self.channels as usize
    }

    pub fn duration_ms(&self) -> f32 {
        (self.buffer.len() as f32 / self.channels as f32) / self.sample_rate as f32 * 1000.0
    }

    pub fn clear(&mut self) {
        self.buffer.clear();
    }

    pub fn capacity(&self) -> usize {
        self.capacity
    }

    pub fn fill_level(&self) -> f32 {
        self.buffer.len() as f32 / self.capacity as f32
    }
}

#[derive(Debug)]
pub struct FrameBuffer {
    frames: VecDeque<Vec<f32>>,
    frame_size: usize,
    max_frames: usize,
}

impl FrameBuffer {
    pub fn new(frame_size: usize, max_frames: usize) -> Self {
        Self {
            frames: VecDeque::with_capacity(max_frames),
            frame_size,
            max_frames,
        }
    }

    pub fn push_frame(&mut self, frame: Vec<f32>) {
        if self.frames.len() >= self.max_frames {
            self.frames.pop_front();
        }
        self.frames.push_back(frame);
    }

    pub fn pop_frame(&mut self) -> Option<Vec<f32>> {
        self.frames.pop_front()
    }

    pub fn peek_frame(&self) -> Option<&Vec<f32>> {
        self.frames.front()
    }

    pub fn len(&self) -> usize {
        self.frames.len()
    }

    pub fn is_empty(&self) -> bool {
        self.frames.is_empty()
    }

    pub fn clear(&mut self) {
        self.frames.clear();
    }

    pub fn frame_size(&self) -> usize {
        self.frame_size
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_audio_buffer() {
        let mut buffer = AudioBuffer::new(48000, 2, 100);

        let samples = vec![0.5f32; 1920];
        buffer.push(&samples);

        assert_eq!(buffer.len(), 1920);
        assert!((buffer.duration_ms() - 20.0).abs() < 0.1);

        let taken = buffer.take(960);
        assert_eq!(taken.len(), 960);
        assert_eq!(buffer.len(), 960);
    }

    #[test]
    fn test_ring_buffer() {
        let mut buffer = AudioRingBuffer::new(48000, 2, 50);

        for _ in 0..100 {
            buffer.push(&[0.5f32; 96]);
        }

        assert!(buffer.len() <= buffer.capacity());
    }

    #[test]
    fn test_frame_buffer() {
        let mut buffer = FrameBuffer::new(960, 10);

        for i in 0..15 {
            buffer.push_frame(vec![i as f32; 960]);
        }

        assert_eq!(buffer.len(), 10);

        let frame = buffer.pop_frame().unwrap();
        assert_eq!(frame[0], 5.0);
    }
}
