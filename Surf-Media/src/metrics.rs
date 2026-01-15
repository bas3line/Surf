#![allow(dead_code)]

use metrics::{counter, gauge, histogram, describe_counter, describe_gauge, describe_histogram, Unit};
use metrics_exporter_prometheus::PrometheusBuilder;
use std::net::SocketAddr;
use std::time::{Duration, Instant};
use tracing::info;

pub fn init_metrics(addr: SocketAddr) -> anyhow::Result<()> {
    PrometheusBuilder::new()
        .with_http_listener(addr)
        .install()
        .map_err(|e| anyhow::anyhow!("Failed to install metrics: {}", e))?;

    describe_counters();
    describe_gauges();
    describe_histograms();

    info!("Metrics server running on http://{}/metrics", addr);
    Ok(())
}

fn describe_counters() {
    describe_counter!("surf_connections_total", Unit::Count, "Total WebSocket connections");
    describe_counter!("surf_rooms_created_total", Unit::Count, "Total rooms created");
    describe_counter!("surf_participants_joined_total", Unit::Count, "Total participants joined");
    describe_counter!("surf_participants_left_total", Unit::Count, "Total participants left");
    describe_counter!("surf_packets_received_total", Unit::Count, "Total RTP packets received");
    describe_counter!("surf_packets_sent_total", Unit::Count, "Total RTP packets sent");
    describe_counter!("surf_bytes_received_total", Unit::Bytes, "Total bytes received");
    describe_counter!("surf_bytes_sent_total", Unit::Bytes, "Total bytes sent");
    describe_counter!("surf_transcriptions_total", Unit::Count, "Total transcription requests");
    describe_counter!("surf_transcription_errors_total", Unit::Count, "Total transcription errors");
    describe_counter!("surf_recordings_started_total", Unit::Count, "Total recordings started");
    describe_counter!("surf_recordings_stopped_total", Unit::Count, "Total recordings stopped");
    describe_counter!("surf_errors_total", Unit::Count, "Total errors by type");
}

fn describe_gauges() {
    describe_gauge!("surf_active_connections", Unit::Count, "Current active connections");
    describe_gauge!("surf_active_rooms", Unit::Count, "Current active rooms");
    describe_gauge!("surf_active_participants", Unit::Count, "Current active participants");
    describe_gauge!("surf_active_tracks", Unit::Count, "Current active tracks");
    describe_gauge!("surf_active_recordings", Unit::Count, "Current active recordings");
    describe_gauge!("surf_ai_service_healthy", Unit::Count, "AI service health (1=up, 0=down)");
    describe_gauge!("surf_audio_buffer_size", Unit::Bytes, "Audio buffer size per participant");
}

fn describe_histograms() {
    describe_histogram!("surf_webrtc_setup_duration", Unit::Seconds, "WebRTC connection setup time");
    describe_histogram!("surf_transcription_duration", Unit::Seconds, "Transcription request duration");
    describe_histogram!("surf_packet_jitter", Unit::Seconds, "Packet jitter");
    describe_histogram!("surf_audio_level_db", "Audio level in dBFS");
}

pub fn connection_opened() {
    counter!("surf_connections_total").increment(1);
    gauge!("surf_active_connections").increment(1.0);
}

pub fn connection_closed() {
    gauge!("surf_active_connections").decrement(1.0);
}

pub fn room_created(room_id: &str) {
    counter!("surf_rooms_created_total", "room_id" => room_id.to_string()).increment(1);
    gauge!("surf_active_rooms").increment(1.0);
}

pub fn room_closed(_room_id: &str) {
    gauge!("surf_active_rooms").decrement(1.0);
}

pub fn participant_joined(room_id: &str, user_id: &str) {
    counter!("surf_participants_joined_total",
        "room_id" => room_id.to_string(),
        "user_id" => user_id.to_string()
    ).increment(1);
    gauge!("surf_active_participants").increment(1.0);
}

pub fn participant_left(room_id: &str, user_id: &str) {
    counter!("surf_participants_left_total",
        "room_id" => room_id.to_string(),
        "user_id" => user_id.to_string()
    ).increment(1);
    gauge!("surf_active_participants").decrement(1.0);
}

pub fn track_added(track_type: &str) {
    gauge!("surf_active_tracks", "type" => track_type.to_string()).increment(1.0);
}

pub fn track_removed(track_type: &str) {
    gauge!("surf_active_tracks", "type" => track_type.to_string()).decrement(1.0);
}

pub fn packets_received(count: u64, bytes: u64, track_type: &str) {
    counter!("surf_packets_received_total", "type" => track_type.to_string()).increment(count);
    counter!("surf_bytes_received_total", "type" => track_type.to_string()).increment(bytes);
}

pub fn packets_sent(count: u64, bytes: u64, track_type: &str) {
    counter!("surf_packets_sent_total", "type" => track_type.to_string()).increment(count);
    counter!("surf_bytes_sent_total", "type" => track_type.to_string()).increment(bytes);
}

pub fn transcription_requested() {
    counter!("surf_transcriptions_total").increment(1);
}

pub fn transcription_completed(duration: Duration) {
    histogram!("surf_transcription_duration").record(duration.as_secs_f64());
}

pub fn transcription_error() {
    counter!("surf_transcription_errors_total").increment(1);
}

pub fn recording_started() {
    counter!("surf_recordings_started_total").increment(1);
    gauge!("surf_active_recordings").increment(1.0);
}

pub fn recording_stopped() {
    counter!("surf_recordings_stopped_total").increment(1);
    gauge!("surf_active_recordings").decrement(1.0);
}

pub fn webrtc_setup_time(duration: Duration) {
    histogram!("surf_webrtc_setup_duration").record(duration.as_secs_f64());
}

pub fn packet_jitter(jitter_ms: f64) {
    histogram!("surf_packet_jitter").record(jitter_ms / 1000.0);
}

pub fn audio_level(db: f32, user_id: &str) {
    histogram!("surf_audio_level_db", "user_id" => user_id.to_string()).record(db as f64);
}

pub fn ai_service_status(healthy: bool) {
    gauge!("surf_ai_service_healthy").set(if healthy { 1.0 } else { 0.0 });
}

pub fn audio_buffer_size(user_id: &str, size: usize) {
    gauge!("surf_audio_buffer_size", "user_id" => user_id.to_string()).set(size as f64);
}

pub fn error_occurred(error_type: &str) {
    counter!("surf_errors_total", "type" => error_type.to_string()).increment(1);
}

pub struct Timer {
    start: Instant,
    name: &'static str,
}

impl Timer {
    pub fn new(name: &'static str) -> Self {
        Self { start: Instant::now(), name }
    }

    pub fn elapsed(&self) -> Duration {
        self.start.elapsed()
    }
}

impl Drop for Timer {
    fn drop(&mut self) {
        let duration = self.start.elapsed();
        histogram!(self.name).record(duration.as_secs_f64());
    }
}

#[macro_export]
macro_rules! timed {
    ($name:expr, $block:expr) => {{
        let _timer = $crate::metrics::Timer::new($name);
        $block
    }};
}
