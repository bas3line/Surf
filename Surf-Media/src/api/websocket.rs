use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Extension, Query, State,
    },
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use futures::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::mpsc;
use tracing::{info, warn, error, debug};

use super::auth::{AuthUser, validate_id, sanitize_display_name};
use super::handlers::AppState;
use crate::media::engine::MediaEvent;

/// WebSocket connection parameters
/// Note: user_id is now extracted from authenticated session, not query params
#[derive(Deserialize)]
pub struct WsParams {
    #[serde(alias = "roomId")]
    pub room_id: String,
    #[serde(default, alias = "displayName")]
    pub display_name: Option<String>,
}

/// Error response for WebSocket upgrade failures
#[derive(Serialize)]
struct WsError {
    error: String,
    code: String,
}

/// Signaling message types (client <-> server)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum SignalingMessage {
    // === Client -> Server ===

    /// Client sends SDP offer to join room
    #[serde(rename = "offer")]
    Offer {
        sdp: String,
    },

    /// Client sends ICE candidate
    #[serde(rename = "ice_candidate")]
    IceCandidate {
        candidate: String,
        #[serde(rename = "sdpMid")]
        sdp_mid: Option<String>,
        #[serde(rename = "sdpMLineIndex")]
        sdp_mline_index: Option<u16>,
    },

    /// Client wants to leave
    #[serde(rename = "leave")]
    Leave,

    /// Client mutes/unmutes track
    #[serde(rename = "mute")]
    Mute {
        track_type: String, // "audio" or "video"
        muted: bool,
    },

    /// Start recording the room
    #[serde(rename = "start_recording")]
    StartRecording,

    /// Stop recording the room
    #[serde(rename = "stop_recording")]
    StopRecording {
        recording_id: String,
    },

    // === Server -> Client ===

    /// Server sends SDP answer
    #[serde(rename = "answer")]
    Answer {
        sdp: String,
    },

    /// Server sends renegotiation offer (when new tracks are added)
    #[serde(rename = "renegotiate")]
    Renegotiate {
        sdp: String,
    },

    // === Client -> Server (renegotiation) ===

    /// Client answers renegotiation offer
    #[serde(rename = "renegotiate_answer")]
    RenegotiateAnswer {
        sdp: String,
    },

    /// Server sends ICE candidate
    #[serde(rename = "server_ice_candidate")]
    ServerIceCandidate {
        candidate: String,
        #[serde(rename = "sdpMid")]
        sdp_mid: Option<String>,
        #[serde(rename = "sdpMLineIndex")]
        sdp_mline_index: Option<u16>,
    },

    /// Participant joined the room
    #[serde(rename = "participant_joined")]
    ParticipantJoined {
        user_id: String,
        display_name: Option<String>,
    },

    /// Participant left the room
    #[serde(rename = "participant_left")]
    ParticipantLeft {
        user_id: String,
    },

    /// New track available from participant
    #[serde(rename = "track_added")]
    TrackAdded {
        user_id: String,
        track_id: String,
        track_type: String,
    },

    /// Track removed
    #[serde(rename = "track_removed")]
    TrackRemoved {
        user_id: String,
        track_id: String,
    },

    /// Participant muted/unmuted
    #[serde(rename = "participant_muted")]
    ParticipantMuted {
        user_id: String,
        track_type: String,
        muted: bool,
    },

    /// Transcription result (from AI service)
    #[serde(rename = "transcription")]
    Transcription {
        user_id: String,
        text: String,
        timestamp: f64,
        is_final: bool,
    },

    /// Room info on join
    #[serde(rename = "room_info")]
    RoomInfo {
        room_id: String,
        participants: Vec<ParticipantInfo>,
    },

    /// Recording started notification
    #[serde(rename = "recording_started")]
    RecordingStarted {
        recording_id: String,
    },

    /// Recording stopped notification
    #[serde(rename = "recording_stopped")]
    RecordingStopped {
        recording_id: String,
    },

    /// Error
    #[serde(rename = "error")]
    Error {
        code: String,
        message: String,
    },

    /// Ping/Pong for keepalive
    #[serde(rename = "ping")]
    Ping,

    #[serde(rename = "pong")]
    Pong,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParticipantInfo {
    pub user_id: String,
    pub display_name: Option<String>,
    pub has_audio: bool,
    pub has_video: bool,
    pub audio_muted: bool,
    pub video_muted: bool,
}

/// Handle WebSocket upgrade request for signaling
/// Authentication is handled by middleware - user is extracted from Extension
pub async fn ws_handler(
    ws: WebSocketUpgrade,
    Query(params): Query<WsParams>,
    Extension(auth_user): Extension<AuthUser>,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    // Validate room ID to prevent injection attacks
    if !validate_id(&params.room_id) {
        return (
            StatusCode::BAD_REQUEST,
            Json(WsError {
                error: "Invalid room ID format".to_string(),
                code: "INVALID_ROOM_ID".to_string(),
            }),
        ).into_response();
    }

    // Sanitize display name if provided
    let display_name = params.display_name.map(|n| sanitize_display_name(&n));

    // Use authenticated user ID (cannot be spoofed)
    let user_id = auth_user.id;

    info!(
        "WebSocket signaling connection: room={} user={} name={:?}",
        params.room_id, user_id, display_name
    );

    // Create validated params for the handler
    let validated_params = ValidatedWsParams {
        room_id: params.room_id,
        user_id,
        display_name,
    };

    ws.on_upgrade(move |socket| handle_signaling(socket, validated_params, state)).into_response()
}

/// Validated WebSocket parameters after authentication
struct ValidatedWsParams {
    pub room_id: String,
    pub user_id: String,
    pub display_name: Option<String>,
}

/// Handle WebSocket signaling connection
async fn handle_signaling(socket: WebSocket, params: ValidatedWsParams, state: Arc<AppState>) {
    let (mut ws_sender, mut ws_receiver) = socket.split();

    let room_id = params.room_id.clone();
    let user_id = params.user_id.clone();
    let display_name = params.display_name.clone();

    // Subscribe to media events for this room
    let mut event_rx = state.media_engine.subscribe();

    // Channel for sending messages to this client
    let (tx, mut rx) = mpsc::channel::<SignalingMessage>(100);

    // Spawn task to send messages to WebSocket
    let _tx_clone = tx.clone();
    let send_task = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            match serde_json::to_string(&msg) {
                Ok(json) => {
                    if ws_sender.send(Message::Text(json)).await.is_err() {
                        break;
                    }
                }
                Err(e) => {
                    warn!("Failed to serialize signaling message: {}", e);
                }
            }
        }
    });

    // Spawn task to forward media events to client
    let room_id_events = room_id.clone();
    let user_id_events = user_id.clone();
    let tx_events = tx.clone();
    let event_task = tokio::spawn(async move {
        loop {
            match event_rx.recv().await {
                Ok(event) => {
                    if let Some(msg) = event_to_signaling_message(&event, &room_id_events, &user_id_events) {
                        if tx_events.send(msg).await.is_err() {
                            break;
                        }
                    }
                }
                Err(_) => break,
            }
        }
    });

    // Send current room info
    let participants = state.media_engine.get_room_participants(&room_id).await;
    let room_info = SignalingMessage::RoomInfo {
        room_id: room_id.clone(),
        participants: participants.into_iter().map(|p| ParticipantInfo {
            user_id: p.user_id,
            display_name: p.display_name,
            has_audio: p.has_audio,
            has_video: p.has_video,
            audio_muted: p.audio_muted,
            video_muted: p.video_muted,
        }).collect(),
    };
    let _ = tx.send(room_info).await;

    // Handle incoming signaling messages
    while let Some(result) = ws_receiver.next().await {
        match result {
            Ok(Message::Text(text)) => {
                match serde_json::from_str::<SignalingMessage>(&text) {
                    Ok(SignalingMessage::Offer { sdp }) => {
                        info!("Received SDP offer from {} in room {}", user_id, room_id);

                        match state.media_engine
                            .handle_participant_join(&room_id, &user_id, display_name.as_deref(), &sdp)
                            .await
                        {
                            Ok(answer_sdp) => {
                                let _ = tx.send(SignalingMessage::Answer { sdp: answer_sdp }).await;
                            }
                            Err(e) => {
                                error!("Failed to process offer: {}", e);
                                let _ = tx.send(SignalingMessage::Error {
                                    code: "OFFER_FAILED".to_string(),
                                    message: e.to_string(),
                                }).await;
                            }
                        }
                    }

                    Ok(SignalingMessage::IceCandidate { candidate, sdp_mid, sdp_mline_index }) => {
                        debug!("Received ICE candidate from {}", user_id);

                        if let Err(e) = state.media_engine
                            .handle_ice_candidate(&user_id, &candidate, sdp_mid.as_deref(), sdp_mline_index)
                            .await
                        {
                            warn!("Failed to add ICE candidate: {}", e);
                        }
                    }

                    Ok(SignalingMessage::Leave) => {
                        info!("User {} leaving room {}", user_id, room_id);
                        let _ = state.media_engine.handle_participant_leave(&room_id, &user_id).await;
                        break;
                    }

                    Ok(SignalingMessage::Mute { track_type, muted }) => {
                        debug!("User {} {} {}", user_id, if muted { "muted" } else { "unmuted" }, track_type);
                        state.media_engine.handle_mute(&room_id, &user_id, &track_type, muted).await;
                    }

                    Ok(SignalingMessage::StartRecording) => {
                        info!("User {} starting recording in room {}", user_id, room_id);
                        let recording_id = state.media_engine.start_recording(&room_id);
                        let _ = tx.send(SignalingMessage::RecordingStarted { recording_id }).await;
                    }

                    Ok(SignalingMessage::StopRecording { recording_id }) => {
                        info!("User {} stopping recording {} in room {}", user_id, recording_id, room_id);
                        state.media_engine.stop_recording(&room_id, &recording_id);
                        let _ = tx.send(SignalingMessage::RecordingStopped { recording_id }).await;
                    }

                    Ok(SignalingMessage::Ping) => {
                        let _ = tx.send(SignalingMessage::Pong).await;
                    }

                    Ok(SignalingMessage::RenegotiateAnswer { sdp }) => {
                        debug!("Received renegotiation answer from {}", user_id);

                        if let Err(e) = state.media_engine
                            .handle_renegotiation_answer(&user_id, &sdp)
                            .await
                        {
                            warn!("Failed to process renegotiation answer: {}", e);
                        }
                    }

                    Ok(_) => {
                        // Server-to-client messages received from client - ignore
                    }

                    Err(e) => {
                        // Check if it's a known non-signaling message type (chat, reaction, etc.)
                        // These are handled by the TS backend, not the media server
                        let error_msg = e.to_string();
                        if error_msg.contains("unknown variant `chat`") 
                            || error_msg.contains("unknown variant `reaction`")
                            || error_msg.contains("unknown variant `typing`")
                            || error_msg.contains("unknown variant `presence`") {
                            // Silently ignore - these messages are for the TS backend
                            debug!("Ignoring non-signaling message from {}", user_id);
                        } else {
                            warn!("Invalid signaling message from {}: {}", user_id, e);
                        }
                    }
                }
            }

            Ok(Message::Close(_)) => {
                info!("WebSocket closed for user {}", user_id);
                break;
            }

            Ok(Message::Ping(_)) => {
                // Axum handles pong automatically
            }

            Err(e) => {
                error!("WebSocket error for {}: {}", user_id, e);
                break;
            }

            _ => {}
        }
    }

    // Clean up on disconnect
    let _ = state.media_engine.handle_participant_leave(&room_id, &user_id).await;
    send_task.abort();
    event_task.abort();

    info!("Signaling connection ended for user {} in room {}", user_id, room_id);
}

/// Convert media event to signaling message (only for relevant room, excluding self)
fn event_to_signaling_message(event: &MediaEvent, room_id: &str, self_user_id: &str) -> Option<SignalingMessage> {
    match event {
        MediaEvent::ParticipantJoined { room_id: rid, user_id } if rid == room_id => {
            Some(SignalingMessage::ParticipantJoined {
                user_id: user_id.clone(),
                display_name: None, // TODO: get from participant info
            })
        }

        MediaEvent::ParticipantLeft { room_id: rid, user_id } if rid == room_id => {
            Some(SignalingMessage::ParticipantLeft {
                user_id: user_id.clone(),
            })
        }

        MediaEvent::TrackAdded { room_id: rid, user_id, track } if rid == room_id => {
            Some(SignalingMessage::TrackAdded {
                user_id: user_id.clone(),
                track_id: track.id.clone(),
                track_type: track.media_type.as_str().to_string(),
            })
        }

        MediaEvent::TrackRemoved { room_id: rid, user_id, track_id } if rid == room_id => {
            Some(SignalingMessage::TrackRemoved {
                user_id: user_id.clone(),
                track_id: track_id.clone(),
            })
        }

        MediaEvent::TranscriptionReceived { room_id: rid, user_id, text, timestamp } if rid == room_id => {
            Some(SignalingMessage::Transcription {
                user_id: user_id.clone(),
                text: text.clone(),
                timestamp: *timestamp,
                is_final: true,
            })
        }

        MediaEvent::RecordingStarted { room_id: rid, recording_id } if rid == room_id => {
            Some(SignalingMessage::RecordingStarted {
                recording_id: recording_id.clone(),
            })
        }

        MediaEvent::RecordingStopped { room_id: rid, recording_id } if rid == room_id => {
            Some(SignalingMessage::RecordingStopped {
                recording_id: recording_id.clone(),
            })
        }

        // Renegotiation needed - only send to the targeted user
        MediaEvent::RenegotiationNeeded { room_id: rid, user_id, sdp }
            if rid == room_id && user_id == self_user_id => {
            Some(SignalingMessage::Renegotiate {
                sdp: sdp.clone(),
            })
        }

        // Internal events - not sent to clients
        MediaEvent::AudioData { .. } => None,
        MediaEvent::VideoData { .. } => None,

        _ => None,
    }
}
