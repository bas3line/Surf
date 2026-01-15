use axum::{
    middleware,
    routing::{get, post},
    Router,
};
use std::sync::Arc;
use tokio::sync::RwLock;
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;

use super::auth::{require_auth, require_api_key, AuthState};
use super::handlers::{self, AppState};
use super::websocket::ws_handler;
use crate::media::MediaEngine;
use crate::recording::RecordingService;

/// Create the HTTP router with all endpoints
///
/// Architecture: TS Client -> Rust Media Engine (WebSocket signaling + WebRTC media) -> AI Service
///
/// The client connects via WebSocket for signaling, then establishes WebRTC for media.
/// All media flows through this server (SFU architecture), enabling:
/// - Server-side recording (captures all participant streams directly)
/// - Real-time AI processing (audio forwarded to Python AI service)
pub fn create_router(
    media_engine: Arc<MediaEngine>,
    recording_service: Arc<RwLock<RecordingService>>,
    auth_state: Arc<AuthState>,
) -> Router {
    let app_state = Arc::new(AppState {
        media_engine,
        recording_service,
    });

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    // Public routes (no auth required)
    let public_routes = Router::new()
        .route("/health", get(handlers::health))
        .route("/api/health", get(handlers::health))
        .route("/ready", get(handlers::ready));

    // Protected routes (require user authentication)
    let protected_routes = Router::new()
        // Stats endpoints - require authentication
        .route("/api/stats", get(handlers::get_stats))
        .route("/api/rooms/:room_id/stats", get(handlers::get_room_stats))
        .route("/api/stats/room/:room_id", get(handlers::get_room_stats))
        // Recording endpoints - require authentication
        .route("/api/recording/:room_id/start", post(handlers::start_recording))
        .route("/api/recording/:room_id/stop", post(handlers::stop_recording))
        .route("/api/recording/:room_id/stats", get(handlers::get_recording_stats))
        // Recording download - private presigned URL for owner access
        .route("/api/recording/:recording_id/download", get(handlers::get_recording_download_url))
        // WebSocket signaling endpoint - requires authentication
        .route("/ws", get(ws_handler))
        .route("/signaling", get(ws_handler))
        .layer(middleware::from_fn_with_state(auth_state.clone(), require_auth));

    // Internal routes (require API key for service-to-service calls)
    let internal_routes = Router::new()
        .route("/internal/stats", get(handlers::get_stats))
        .route("/internal/rooms/:room_id/stats", get(handlers::get_room_stats))
        .route("/internal/rooms/:room_id/participants", get(handlers::get_room_participants))
        // Internal recording endpoints for service-to-service calls
        .route("/internal/recording/:room_id/start", post(handlers::start_recording))
        .route("/internal/recording/:room_id/stop", post(handlers::stop_recording))
        .route("/internal/recording/:room_id/stats", get(handlers::get_recording_stats))
        .route("/internal/recording/:recording_id/download", get(handlers::get_recording_download_url))
        .layer(middleware::from_fn_with_state(auth_state.clone(), require_api_key));

    Router::new()
        .merge(public_routes)
        .merge(protected_routes)
        .merge(internal_routes)
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(app_state)
}
