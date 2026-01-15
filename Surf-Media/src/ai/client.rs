#![allow(dead_code)]

use anyhow::{Result, anyhow};
use bytes::Bytes;
use reqwest::{Client, multipart};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::time::{Duration, Instant};
use tracing::{info, warn, error, debug};
use backoff::{ExponentialBackoff, backoff::Backoff};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackMeta {
    #[serde(rename = "participantId")]
    pub participant_id: String,
    #[serde(rename = "displayName")]
    pub display_name: String,
    #[serde(rename = "hasAudio")]
    pub has_audio: bool,
    pub segments: Vec<AudioSegment>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioSegment {
    #[serde(rename = "startTime")]
    pub start_time: u64,
    #[serde(rename = "endTime")]
    pub end_time: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TranscriptEntry {
    pub speaker: String,
    pub text: String,
    pub timestamp: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TranscribeTracksResponse {
    pub success: bool,
    pub data: Option<TranscribeTracksData>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TranscribeTracksData {
    #[serde(rename = "callId")]
    pub call_id: String,
    #[serde(rename = "structuredTranscript")]
    pub structured_transcript: Vec<TranscriptEntry>,
    #[serde(rename = "rawTranscripts")]
    pub raw_transcripts: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatRequest {
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub context: Option<ChatContext>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatContext {
    #[serde(rename = "previousMessages")]
    pub previous_messages: Vec<ChatMessage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatResponse {
    pub success: bool,
    pub data: Option<ChatData>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatData {
    /// AI response message - matches Surf-AI's response format
    pub message: String,
}

pub struct AudioTrackData {
    pub participant_id: String,
    pub display_name: String,
    pub audio_data: Bytes,
    pub segments: Vec<AudioSegment>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CircuitState {
    Closed,
    Open,
    HalfOpen,
}

struct CircuitBreaker {
    state: AtomicU32,
    failure_count: AtomicU32,
    success_count: AtomicU32,
    last_failure_time: AtomicU64,
    failure_threshold: u32,
    success_threshold: u32,
    timeout_ms: u64,
}

impl CircuitBreaker {
    fn new(failure_threshold: u32, success_threshold: u32, timeout_ms: u64) -> Self {
        Self {
            state: AtomicU32::new(0),
            failure_count: AtomicU32::new(0),
            success_count: AtomicU32::new(0),
            last_failure_time: AtomicU64::new(0),
            failure_threshold,
            success_threshold,
            timeout_ms,
        }
    }

    fn state(&self) -> CircuitState {
        match self.state.load(Ordering::SeqCst) {
            0 => CircuitState::Closed,
            1 => CircuitState::Open,
            2 => CircuitState::HalfOpen,
            _ => CircuitState::Closed,
        }
    }

    fn can_execute(&self) -> bool {
        match self.state() {
            CircuitState::Closed => true,
            CircuitState::HalfOpen => true,
            CircuitState::Open => {
                let now = Instant::now().elapsed().as_millis() as u64;
                let last = self.last_failure_time.load(Ordering::SeqCst);
                if now - last > self.timeout_ms {
                    self.state.store(2, Ordering::SeqCst);
                    true
                } else {
                    false
                }
            }
        }
    }

    fn record_success(&self) {
        self.failure_count.store(0, Ordering::SeqCst);

        if self.state() == CircuitState::HalfOpen {
            let count = self.success_count.fetch_add(1, Ordering::SeqCst) + 1;
            if count >= self.success_threshold {
                self.state.store(0, Ordering::SeqCst);
                self.success_count.store(0, Ordering::SeqCst);
                info!("Circuit breaker closed after {} successes", count);
            }
        }
    }

    fn record_failure(&self) {
        self.last_failure_time.store(
            Instant::now().elapsed().as_millis() as u64,
            Ordering::SeqCst,
        );

        if self.state() == CircuitState::HalfOpen {
            self.state.store(1, Ordering::SeqCst);
            self.success_count.store(0, Ordering::SeqCst);
            warn!("Circuit breaker opened from half-open state");
            return;
        }

        let count = self.failure_count.fetch_add(1, Ordering::SeqCst) + 1;
        if count >= self.failure_threshold && self.state() == CircuitState::Closed {
            self.state.store(1, Ordering::SeqCst);
            warn!("Circuit breaker opened after {} failures", count);
        }
    }

    fn reset(&self) {
        self.state.store(0, Ordering::SeqCst);
        self.failure_count.store(0, Ordering::SeqCst);
        self.success_count.store(0, Ordering::SeqCst);
    }
}

#[derive(Debug, Clone)]
pub struct AiClientConfig {
    pub base_url: String,
    pub timeout: Duration,
    pub max_retries: u32,
    pub initial_backoff_ms: u64,
    pub max_backoff_ms: u64,
    pub circuit_failure_threshold: u32,
    pub circuit_success_threshold: u32,
    pub circuit_timeout_ms: u64,
}

impl Default for AiClientConfig {
    fn default() -> Self {
        Self {
            base_url: "http://localhost:3001".to_string(),
            timeout: Duration::from_secs(300),
            max_retries: 3,
            initial_backoff_ms: 100,
            max_backoff_ms: 10000,
            circuit_failure_threshold: 5,
            circuit_success_threshold: 3,
            circuit_timeout_ms: 30000,
        }
    }
}

pub struct AiServiceClient {
    client: Client,
    config: AiClientConfig,
    circuit_breaker: CircuitBreaker,
    stats: ClientStats,
}

struct ClientStats {
    requests_total: AtomicU64,
    requests_success: AtomicU64,
    requests_failed: AtomicU64,
    retries_total: AtomicU64,
    circuit_opens: AtomicU64,
    last_request_time: AtomicU64,
    last_success_time: AtomicU64,
}

impl Default for ClientStats {
    fn default() -> Self {
        Self {
            requests_total: AtomicU64::new(0),
            requests_success: AtomicU64::new(0),
            requests_failed: AtomicU64::new(0),
            retries_total: AtomicU64::new(0),
            circuit_opens: AtomicU64::new(0),
            last_request_time: AtomicU64::new(0),
            last_success_time: AtomicU64::new(0),
        }
    }
}

impl AiServiceClient {
    pub fn new(base_url: &str) -> Self {
        let config = AiClientConfig {
            base_url: base_url.trim_end_matches('/').to_string(),
            ..Default::default()
        };
        Self::with_config(config)
    }

    pub fn with_config(config: AiClientConfig) -> Self {
        let client = Client::builder()
            .timeout(config.timeout)
            .pool_max_idle_per_host(10)
            .pool_idle_timeout(Duration::from_secs(60))
            .tcp_keepalive(Duration::from_secs(30))
            .build()
            .expect("Failed to create HTTP client");

        let circuit_breaker = CircuitBreaker::new(
            config.circuit_failure_threshold,
            config.circuit_success_threshold,
            config.circuit_timeout_ms,
        );

        Self {
            client,
            config,
            circuit_breaker,
            stats: ClientStats::default(),
        }
    }

    pub async fn transcribe_tracks(
        &self,
        call_id: &str,
        recording_start_time: u64,
        tracks: Vec<AudioTrackData>,
    ) -> Result<TranscribeTracksData> {
        self.execute_with_retry(|| async {
            self.do_transcribe_tracks(call_id, recording_start_time, &tracks).await
        }).await
    }

    async fn do_transcribe_tracks(
        &self,
        call_id: &str,
        recording_start_time: u64,
        tracks: &[AudioTrackData],
    ) -> Result<TranscribeTracksData> {
        info!("Sending {} tracks to AI service for transcription", tracks.len());

        let track_metas: Vec<TrackMeta> = tracks.iter().map(|t| TrackMeta {
            participant_id: t.participant_id.clone(),
            display_name: t.display_name.clone(),
            has_audio: !t.audio_data.is_empty(),
            segments: t.segments.clone(),
        }).collect();

        let mut form = multipart::Form::new()
            .text("callId", call_id.to_string())
            .text("recordingStartTime", recording_start_time.to_string())
            .text("tracks", serde_json::to_string(&track_metas)?);

        for track in tracks {
            if !track.audio_data.is_empty() {
                let field_name = format!("audio_{}", track.participant_id);
                let part = multipart::Part::bytes(track.audio_data.to_vec())
                    .file_name(format!("{}.webm", track.participant_id))
                    .mime_str("audio/webm")?;
                form = form.part(field_name, part);
            }
        }

        let url = format!("{}/api/recordings/transcribe-tracks", self.config.base_url);
        debug!("POST {}", url);

        let response = self.client
            .post(&url)
            .multipart(form)
            .send()
            .await?;

        let status = response.status();
        if !status.is_success() {
            let error_text = response.text().await.unwrap_or_default();
            error!("AI service returned error {}: {}", status, error_text);
            return Err(anyhow!("AI service error: {} - {}", status, error_text));
        }

        let result: TranscribeTracksResponse = response.json().await?;

        if !result.success {
            return Err(anyhow!("Transcription failed: {}", result.error.unwrap_or_default()));
        }

        result.data.ok_or_else(|| anyhow!("No data in transcription response"))
    }

    pub async fn chat(&self, message: &str, context: Option<Vec<ChatMessage>>) -> Result<String> {
        self.execute_with_retry(|| async {
            self.do_chat(message, context.as_ref()).await
        }).await
    }

    async fn do_chat(&self, message: &str, context: Option<&Vec<ChatMessage>>) -> Result<String> {
        let request = ChatRequest {
            message: message.to_string(),
            context: context.map(|msgs| ChatContext {
                previous_messages: msgs.clone(),
            }),
        };

        let url = format!("{}/api/chat", self.config.base_url);

        let response = self.client
            .post(&url)
            .json(&request)
            .send()
            .await?;

        let status = response.status();
        if !status.is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(anyhow!("Chat failed: {} - {}", status, error_text));
        }

        let result: ChatResponse = response.json().await?;

        if !result.success {
            return Err(anyhow!("Chat failed: {}", result.error.unwrap_or_default()));
        }

        result.data
            .map(|d| d.message)
            .ok_or_else(|| anyhow!("No response in chat result"))
    }

    pub async fn health_check(&self) -> Result<bool> {
        let url = format!("{}/health", self.config.base_url);

        match self.client.get(&url).timeout(Duration::from_secs(5)).send().await {
            Ok(response) => Ok(response.status().is_success()),
            Err(_) => Ok(false)
        }
    }

    async fn execute_with_retry<F, Fut, T>(&self, operation: F) -> Result<T>
    where
        F: Fn() -> Fut,
        Fut: std::future::Future<Output = Result<T>>,
    {
        if !self.circuit_breaker.can_execute() {
            return Err(anyhow!("Circuit breaker is open - service unavailable"));
        }

        self.stats.requests_total.fetch_add(1, Ordering::SeqCst);
        self.stats.last_request_time.store(
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_millis() as u64,
            Ordering::SeqCst,
        );

        let mut backoff = ExponentialBackoff {
            initial_interval: Duration::from_millis(self.config.initial_backoff_ms),
            max_interval: Duration::from_millis(self.config.max_backoff_ms),
            max_elapsed_time: Some(Duration::from_secs(60)),
            ..Default::default()
        };

        let mut attempts = 0;
        let mut last_error: Option<anyhow::Error> = None;

        while attempts < self.config.max_retries {
            match operation().await {
                Ok(result) => {
                    self.circuit_breaker.record_success();
                    self.stats.requests_success.fetch_add(1, Ordering::SeqCst);
                    self.stats.last_success_time.store(
                        std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .unwrap()
                            .as_millis() as u64,
                        Ordering::SeqCst,
                    );
                    return Ok(result);
                }
                Err(e) => {
                    attempts += 1;
                    last_error = Some(e);

                    if attempts < self.config.max_retries {
                        if let Some(duration) = backoff.next_backoff() {
                            self.stats.retries_total.fetch_add(1, Ordering::SeqCst);
                            warn!("Request failed, retrying in {:?} (attempt {}/{})",
                                  duration, attempts, self.config.max_retries);
                            tokio::time::sleep(duration).await;
                        }
                    }
                }
            }
        }

        self.circuit_breaker.record_failure();
        self.stats.requests_failed.fetch_add(1, Ordering::SeqCst);

        Err(last_error.unwrap_or_else(|| anyhow!("Request failed after {} attempts", attempts)))
    }

    pub fn circuit_state(&self) -> CircuitState {
        self.circuit_breaker.state()
    }

    pub fn reset_circuit(&self) {
        self.circuit_breaker.reset();
    }

    pub fn stats(&self) -> AiClientStats {
        AiClientStats {
            requests_total: self.stats.requests_total.load(Ordering::SeqCst),
            requests_success: self.stats.requests_success.load(Ordering::SeqCst),
            requests_failed: self.stats.requests_failed.load(Ordering::SeqCst),
            retries_total: self.stats.retries_total.load(Ordering::SeqCst),
            circuit_state: self.circuit_state(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct AiClientStats {
    pub requests_total: u64,
    pub requests_success: u64,
    pub requests_failed: u64,
    pub retries_total: u64,
    pub circuit_state: CircuitState,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_circuit_breaker() {
        let cb = CircuitBreaker::new(3, 2, 1000);

        assert_eq!(cb.state(), CircuitState::Closed);
        assert!(cb.can_execute());

        cb.record_failure();
        cb.record_failure();
        assert_eq!(cb.state(), CircuitState::Closed);

        cb.record_failure();
        assert_eq!(cb.state(), CircuitState::Open);
        assert!(!cb.can_execute());
    }

    #[test]
    fn test_track_meta_serialization() {
        let meta = TrackMeta {
            participant_id: "user1".to_string(),
            display_name: "Alice".to_string(),
            has_audio: true,
            segments: vec![
                AudioSegment { start_time: 0, end_time: Some(30000) },
                AudioSegment { start_time: 35000, end_time: None },
            ],
        };

        let json = serde_json::to_string(&meta).unwrap();
        assert!(json.contains("participantId"));
        assert!(json.contains("displayName"));
        assert!(json.contains("hasAudio"));
    }

    #[test]
    fn test_client_creation() {
        let client = AiServiceClient::new("http://localhost:3001");
        assert_eq!(client.circuit_state(), CircuitState::Closed);

        let stats = client.stats();
        assert_eq!(stats.requests_total, 0);
    }
}
