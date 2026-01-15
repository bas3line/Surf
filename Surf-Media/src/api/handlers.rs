use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

use super::auth::validate_id;
use crate::media::MediaEngine;
use crate::recording::RecordingService;

/// Application state shared across handlers
pub struct AppState {
    pub media_engine: Arc<MediaEngine>,
    pub recording_service: Arc<RwLock<RecordingService>>,
}

/// Health check response
#[derive(Serialize)]
pub struct HealthResponse {
    pub status: String,
    pub version: String,
    pub services: ServicesHealth,
}

#[derive(Serialize)]
pub struct ServicesHealth {
    pub ai_service: bool,
}

/// Room stats response
#[derive(Serialize)]
pub struct RoomStatsResponse {
    pub room_id: String,
    pub participant_count: u32,
    pub participants: Vec<ParticipantInfoResponse>,
}

#[derive(Serialize)]
pub struct ParticipantInfoResponse {
    pub user_id: String,
    pub display_name: Option<String>,
    pub has_audio: bool,
    pub has_video: bool,
}

/// Error response
#[derive(Serialize)]
pub struct ErrorResponse {
    pub error: String,
    pub code: String,
}

/// Health check endpoint
/// Returns status: "UP" for compatibility with Surf-Service
pub async fn health(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let ai_healthy = state.media_engine.check_ai_service().await;

    Json(HealthResponse {
        status: "UP".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        services: ServicesHealth {
            ai_service: ai_healthy,
        },
    })
}

/// Readiness check
pub async fn ready(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let ai_healthy = state.media_engine.check_ai_service().await;

    if ai_healthy {
        (StatusCode::OK, Json(serde_json::json!({ "status": "ready" })))
    } else {
        (StatusCode::SERVICE_UNAVAILABLE, Json(serde_json::json!({ "status": "not ready", "reason": "AI service unavailable" })))
    }
}

/// Get server stats
pub async fn get_stats(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let stats = state.media_engine.get_stats();
    Json(stats)
}

/// Get room stats with participants
pub async fn get_room_stats(
    State(state): State<Arc<AppState>>,
    Path(room_id): Path<String>,
) -> Result<Json<RoomStatsResponse>, (StatusCode, Json<ErrorResponse>)> {
    // Validate room ID to prevent injection attacks
    if !validate_id(&room_id) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Invalid room ID format".to_string(),
                code: "INVALID_ROOM_ID".to_string(),
            }),
        ));
    }

    match state.media_engine.get_room_stats(&room_id) {
        Some(room) => {
            let participants = state.media_engine.get_room_participants(&room_id).await;
            Ok(Json(RoomStatsResponse {
                room_id: room.id,
                participant_count: room.participant_count,
                participants: participants.into_iter().map(|p| ParticipantInfoResponse {
                    user_id: p.user_id,
                    display_name: p.display_name,
                    has_audio: p.has_audio,
                    has_video: p.has_video,
                }).collect(),
            }))
        }
        None => {
            Err((
                StatusCode::NOT_FOUND,
                Json(ErrorResponse {
                    error: "Room not found".to_string(),
                    code: "ROOM_NOT_FOUND".to_string(),
                }),
            ))
        }
    }
}

/// Participants list response
#[derive(Serialize)]
pub struct ParticipantsListResponse {
    pub room_id: String,
    pub participants: Vec<ParticipantInfoResponse>,
}

/// Get room participants only
pub async fn get_room_participants(
    State(state): State<Arc<AppState>>,
    Path(room_id): Path<String>,
) -> Result<Json<ParticipantsListResponse>, (StatusCode, Json<ErrorResponse>)> {
    // Validate room ID to prevent injection attacks
    if !validate_id(&room_id) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Invalid room ID format".to_string(),
                code: "INVALID_ROOM_ID".to_string(),
            }),
        ));
    }

    // Get participants (returns empty if room doesn't exist yet - that's OK for pre-join checks)
    let participants = state.media_engine.get_room_participants(&room_id).await;

    Ok(Json(ParticipantsListResponse {
        room_id,
        participants: participants.into_iter().map(|p| ParticipantInfoResponse {
            user_id: p.user_id,
            display_name: p.display_name,
            has_audio: p.has_audio,
            has_video: p.has_video,
        }).collect(),
    }))
}

// ============ Recording Endpoints ============

/// Start recording request (optional body)
#[derive(Deserialize)]
pub struct StartRecordingRequest {
    pub recording_id: Option<String>,
}

/// Start recording response
#[derive(Serialize)]
pub struct StartRecordingResponse {
    pub recording_id: String,
    pub room_id: String,
    pub status: String,
}

/// Stop recording response
#[derive(Serialize)]
pub struct StopRecordingResponse {
    pub recording_id: String,
    pub room_id: String,
    pub duration_ms: u64,
    pub total_bytes: u64,
    pub participant_count: usize,
    pub audio_packets: usize,
    pub video_packets: usize,
    pub output_path: String,
    /// R2 storage key (if uploaded)
    pub r2_key: Option<String>,
    /// R2 URL (if uploaded)
    pub r2_url: Option<String>,
}

/// Download URL response
#[derive(Serialize)]
pub struct DownloadUrlResponse {
    pub recording_id: String,
    pub download_url: String,
    pub expires_in_secs: u64,
}

/// Recording stats response
#[derive(Serialize)]
pub struct RecordingStatsResponse {
    pub recording_id: String,
    pub room_id: String,
    pub duration_ms: u64,
    pub total_bytes: u64,
    pub participant_count: usize,
    pub audio_packets: usize,
    pub video_packets: usize,
    pub is_recording: bool,
}

/// Start server-side recording for a room
pub async fn start_recording(
    State(state): State<Arc<AppState>>,
    Path(room_id): Path<String>,
    body: Option<Json<StartRecordingRequest>>,
) -> Result<Json<StartRecordingResponse>, (StatusCode, Json<ErrorResponse>)> {
    // Validate room ID
    if !validate_id(&room_id) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Invalid room ID format".to_string(),
                code: "INVALID_ROOM_ID".to_string(),
            }),
        ));
    }

    // Check if room exists
    if state.media_engine.get_room_stats(&room_id).is_none() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(ErrorResponse {
                error: "Room not found".to_string(),
                code: "ROOM_NOT_FOUND".to_string(),
            }),
        ));
    }

    // Check if already recording
    let recording_service = state.recording_service.read().await;
    if recording_service.is_recording(&room_id) {
        return Err((
            StatusCode::CONFLICT,
            Json(ErrorResponse {
                error: "Recording already in progress".to_string(),
                code: "RECORDING_EXISTS".to_string(),
            }),
        ));
    }
    drop(recording_service);

    // Generate recording ID or use provided one
    let recording_id = body
        .and_then(|b| b.recording_id.clone())
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    // Start recording
    let recording_service = state.recording_service.read().await;
    if let Err(e) = recording_service.start_recording(&room_id, &recording_id).await {
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorResponse {
                error: format!("Failed to start recording: {}", e),
                code: "RECORDING_START_FAILED".to_string(),
            }),
        ));
    }

    Ok(Json(StartRecordingResponse {
        recording_id,
        room_id,
        status: "recording".to_string(),
    }))
}

/// Stop server-side recording for a room
pub async fn stop_recording(
    State(state): State<Arc<AppState>>,
    Path(room_id): Path<String>,
) -> Result<Json<StopRecordingResponse>, (StatusCode, Json<ErrorResponse>)> {
    // Validate room ID
    if !validate_id(&room_id) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Invalid room ID format".to_string(),
                code: "INVALID_ROOM_ID".to_string(),
            }),
        ));
    }

    // Check if recording exists
    let recording_service = state.recording_service.read().await;
    if !recording_service.is_recording(&room_id) {
        return Err((
            StatusCode::NOT_FOUND,
            Json(ErrorResponse {
                error: "No active recording for this room".to_string(),
                code: "RECORDING_NOT_FOUND".to_string(),
            }),
        ));
    }
    drop(recording_service);

    // Stop recording
    let recording_service = state.recording_service.read().await;
    match recording_service.stop_recording(&room_id).await {
        Ok(result) => Ok(Json(StopRecordingResponse {
            recording_id: result.recording_id,
            room_id: result.room_id,
            duration_ms: result.duration_ms,
            total_bytes: result.total_bytes,
            participant_count: result.participant_count,
            audio_packets: result.audio_packets,
            video_packets: result.video_packets,
            output_path: result.output_path.to_string_lossy().to_string(),
            r2_key: result.r2_key,
            r2_url: result.r2_url,
        })),
        Err(e) => Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorResponse {
                error: format!("Failed to stop recording: {}", e),
                code: "RECORDING_STOP_FAILED".to_string(),
            }),
        )),
    }
}

/// Get a presigned download URL for a recording
pub async fn get_recording_download_url(
    State(state): State<Arc<AppState>>,
    Path(recording_id): Path<String>,
) -> Result<Json<DownloadUrlResponse>, (StatusCode, Json<ErrorResponse>)> {
    // Validate recording ID
    if !validate_id(&recording_id) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Invalid recording ID format".to_string(),
                code: "INVALID_RECORDING_ID".to_string(),
            }),
        ));
    }

    let recording_service = state.recording_service.read().await;

    // Check if R2 storage is configured
    if !recording_service.has_r2_storage() {
        return Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(ErrorResponse {
                error: "R2 storage not configured".to_string(),
                code: "STORAGE_NOT_CONFIGURED".to_string(),
            }),
        ));
    }

    // Generate presigned URL (valid for 1 hour)
    let expires_in_secs = 3600;
    match recording_service.get_presigned_url(&recording_id, expires_in_secs).await {
        Ok(download_url) => Ok(Json(DownloadUrlResponse {
            recording_id,
            download_url,
            expires_in_secs,
        })),
        Err(e) => Err((
            StatusCode::NOT_FOUND,
            Json(ErrorResponse {
                error: format!("Failed to generate download URL: {}", e),
                code: "DOWNLOAD_URL_FAILED".to_string(),
            }),
        )),
    }
}

/// Get recording stats for a room
pub async fn get_recording_stats(
    State(state): State<Arc<AppState>>,
    Path(room_id): Path<String>,
) -> Result<Json<RecordingStatsResponse>, (StatusCode, Json<ErrorResponse>)> {
    // Validate room ID
    if !validate_id(&room_id) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Invalid room ID format".to_string(),
                code: "INVALID_ROOM_ID".to_string(),
            }),
        ));
    }

    let recording_service = state.recording_service.read().await;

    match recording_service.get_recording_stats(&room_id).await {
        Some(stats) => Ok(Json(RecordingStatsResponse {
            recording_id: stats.recording_id,
            room_id: stats.room_id,
            duration_ms: stats.duration_ms,
            total_bytes: stats.total_bytes,
            participant_count: stats.participant_count,
            audio_packets: stats.audio_packets,
            video_packets: stats.video_packets,
            is_recording: true,
        })),
        None => {
            // Check if room exists but just not recording
            if state.media_engine.get_room_stats(&room_id).is_some() {
                Ok(Json(RecordingStatsResponse {
                    recording_id: String::new(),
                    room_id,
                    duration_ms: 0,
                    total_bytes: 0,
                    participant_count: 0,
                    audio_packets: 0,
                    video_packets: 0,
                    is_recording: false,
                }))
            } else {
                Err((
                    StatusCode::NOT_FOUND,
                    Json(ErrorResponse {
                        error: "Room not found".to_string(),
                        code: "ROOM_NOT_FOUND".to_string(),
                    }),
                ))
            }
        }
    }
}
