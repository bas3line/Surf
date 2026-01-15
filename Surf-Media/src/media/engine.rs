#![allow(dead_code)]

use std::sync::Arc;
use tokio::sync::{RwLock, broadcast};
use webrtc::api::media_engine::MediaEngine as WebRTCMediaEngine;
use webrtc::api::APIBuilder;
use webrtc::api::interceptor_registry::register_default_interceptors;
use webrtc::ice_transport::ice_server::RTCIceServer;
use webrtc::interceptor::registry::Registry;
use webrtc::peer_connection::configuration::RTCConfiguration;
use webrtc::peer_connection::peer_connection_state::RTCPeerConnectionState;
use webrtc::peer_connection::signaling_state::RTCSignalingState;
use webrtc::peer_connection::sdp::session_description::RTCSessionDescription;
use webrtc::peer_connection::RTCPeerConnection;
use webrtc::track::track_remote::TrackRemote;
use webrtc::track::track_local::track_local_static_rtp::TrackLocalStaticRTP;
use webrtc::track::track_local::{TrackLocal, TrackLocalWriter};
use webrtc::rtp_transceiver::rtp_receiver::RTCRtpReceiver;
use webrtc::rtp_transceiver::rtp_codec::{RTPCodecType, RTCRtpCodecCapability};
use anyhow::Result;
use tracing::{info, warn, error, debug};
use dashmap::DashMap;
use bytes::Bytes;

use super::types::*;
use crate::ai::{AiServiceClient, AudioTrackData};
use crate::cache::{CacheManager, CachedSession, CachedParticipant};

/// Events emitted by the media engine
#[derive(Debug, Clone)]
pub enum MediaEvent {
    TrackAdded { room_id: String, user_id: String, track: MediaTrack },
    TrackRemoved { room_id: String, user_id: String, track_id: String },
    ParticipantJoined { room_id: String, user_id: String },
    ParticipantLeft { room_id: String, user_id: String },
    /// Real-time audio data available for processing
    AudioData { room_id: String, user_id: String, data: Bytes },
    /// Real-time video data available
    VideoData { room_id: String, user_id: String, data: Bytes, is_keyframe: bool },
    /// Transcription received from AI service
    TranscriptionReceived { room_id: String, user_id: String, text: String, timestamp: f64 },
    /// Recording started for a room
    RecordingStarted { room_id: String, recording_id: String },
    /// Recording stopped
    RecordingStopped { room_id: String, recording_id: String },
    /// Renegotiation needed - server sends new offer to client
    RenegotiationNeeded { room_id: String, user_id: String, sdp: String },
}

/// Local track for SFU forwarding
struct LocalTrackInfo {
    track: Arc<TrackLocalStaticRTP>,
    source_user_id: String,
    track_type: RTPCodecType,
}

/// Connection info for a participant
struct ParticipantConnection {
    user_id: String,
    room_id: String,
    display_name: Option<String>,
    peer_connection: Arc<RTCPeerConnection>,
    tracks: Vec<MediaTrack>,
    /// Local tracks added to this connection (for receiving from others)
    local_tracks: Vec<LocalTrackInfo>,
    /// Accumulated audio data for sending to AI service
    audio_buffer: Vec<u8>,
    audio_start_time: Option<u64>,
    /// Mute states
    audio_muted: bool,
    video_muted: bool,
    /// Flag indicating renegotiation is needed after current one completes
    pending_renegotiation: bool,
}

/// Participant info for room queries
#[derive(Debug, Clone)]
pub struct ParticipantState {
    pub user_id: String,
    pub display_name: Option<String>,
    pub has_audio: bool,
    pub has_video: bool,
    pub audio_muted: bool,
    pub video_muted: bool,
}

/// Media engine configuration
#[derive(Debug, Clone)]
pub struct MediaEngineConfig {
    pub ice_servers: Vec<String>,
    /// AI service URL (Surf-AI)
    pub ai_service_url: String,
    /// Maximum bitrate for video streams (bps)
    pub max_video_bitrate: u32,
    /// Maximum bitrate for audio streams (bps)
    pub max_audio_bitrate: u32,
    /// Audio sample rate (Hz)
    pub audio_sample_rate: u32,
    /// Audio channels (1 = mono, 2 = stereo)
    pub audio_channels: u8,
    /// Minimum jitter buffer delay (ms)
    pub jitter_buffer_min_ms: u32,
    /// Maximum jitter buffer delay (ms)
    pub jitter_buffer_max_ms: u32,
    /// Maximum audio buffer size per participant in bytes (default: 10MB)
    pub max_audio_buffer_bytes: usize,
}

impl Default for MediaEngineConfig {
    fn default() -> Self {
        Self {
            ice_servers: vec!["stun:stun.l.google.com:19302".to_string()],
            ai_service_url: "http://localhost:3001".to_string(),
            max_video_bitrate: 2_500_000,
            max_audio_bitrate: 64_000,
            audio_sample_rate: 48_000,
            audio_channels: 2,
            jitter_buffer_min_ms: 20,
            jitter_buffer_max_ms: 200,
            max_audio_buffer_bytes: 10 * 1024 * 1024, // 10MB
        }
    }
}

impl MediaEngineConfig {
    /// Create config from the main application Config
    pub fn from_config(config: &crate::config::Config) -> Self {
        Self {
            ice_servers: config.media.ice_servers.clone(),
            ai_service_url: config.services.ai_service_url.clone(),
            max_video_bitrate: config.media.max_video_bitrate,
            max_audio_bitrate: config.media.max_audio_bitrate,
            audio_sample_rate: config.media.audio_sample_rate,
            audio_channels: config.media.audio_channels,
            jitter_buffer_min_ms: config.media.jitter_buffer_min_ms,
            jitter_buffer_max_ms: config.media.jitter_buffer_max_ms,
            max_audio_buffer_bytes: 10 * 1024 * 1024, // 10MB
        }
    }
}

/// Active remote track being forwarded
struct ActiveTrack {
    remote_track: Arc<TrackRemote>,
    local_track: Arc<TrackLocalStaticRTP>,
    source_user_id: String,
    room_id: String,
    track_type: RTPCodecType,
}

/// Main media engine - handles WebRTC connections and routes media
///
/// Architecture:
/// - TypeScript Client <-> Rust Media Engine (WebSocket signaling + WebRTC media)
/// - Rust Media Engine -> Python AI Service (for transcription)
/// - Recording is handled client-side (MediaRecorder) using streams from this server
pub struct MediaEngine {
    config: MediaEngineConfig,
    rooms: DashMap<String, MediaRoom>,
    participants: DashMap<String, MediaParticipant>,
    connections: DashMap<String, Arc<RwLock<ParticipantConnection>>>,
    tracks: DashMap<String, MediaTrack>,
    /// Active tracks for SFU forwarding (track_id -> ActiveTrack)
    /// Wrapped in Arc to share between MediaEngine and MediaEngineRefs
    active_tracks: Arc<DashMap<String, Arc<ActiveTrack>>>,
    event_tx: broadcast::Sender<MediaEvent>,
    ai_client: Arc<AiServiceClient>,
    cache: Option<Arc<CacheManager>>,
}

impl MediaEngine {
    pub fn new(config: MediaEngineConfig) -> Self {
        Self::with_cache(config, None)
    }

    pub fn with_cache(config: MediaEngineConfig, cache: Option<Arc<CacheManager>>) -> Self {
        let (event_tx, _) = broadcast::channel(1000);
        let ai_client = Arc::new(AiServiceClient::new(&config.ai_service_url));

        Self {
            config,
            rooms: DashMap::new(),
            participants: DashMap::new(),
            connections: DashMap::new(),
            tracks: DashMap::new(),
            active_tracks: Arc::new(DashMap::new()),
            event_tx,
            ai_client,
            cache,
        }
    }

    /// Set the cache manager after initialization
    pub fn set_cache(&mut self, cache: Arc<CacheManager>) {
        self.cache = Some(cache);
    }

    /// Subscribe to media events
    pub fn subscribe(&self) -> broadcast::Receiver<MediaEvent> {
        self.event_tx.subscribe()
    }

    /// Create or get a room
    pub fn get_or_create_room(&self, room_id: &str) -> MediaRoom {
        self.rooms
            .entry(room_id.to_string())
            .or_insert_with(|| MediaRoom::new(room_id))
            .clone()
    }

    /// Handle a new participant joining with their SDP offer
    /// Called directly from WebSocket signaling
    pub async fn handle_participant_join(
        &self,
        room_id: &str,
        user_id: &str,
        display_name: Option<&str>,
        sdp_offer: &str,
    ) -> Result<String> {
        info!("Participant {} ({:?}) joining room {}", user_id, display_name, room_id);

        // Clean up any existing connection for this user (handles reconnection)
        // This is important to avoid stale connections and tracks
        if self.connections.contains_key(user_id) {
            info!("User {} already has a connection, cleaning up old connection first", user_id);
            
            // Close old peer connection
            if let Some((_, old_conn)) = self.connections.remove(user_id) {
                let old_conn_guard = old_conn.write().await;
                if let Err(e) = old_conn_guard.peer_connection.close().await {
                    warn!("Error closing old peer connection for {}: {}", user_id, e);
                }
                drop(old_conn_guard);
            }
            
            // Remove old tracks from this user
            let old_track_ids: Vec<String> = self.active_tracks.iter()
                .filter(|t| t.source_user_id == user_id)
                .map(|t| t.key().clone())
                .collect();
            
            for track_id in &old_track_ids {
                self.active_tracks.remove(track_id);
                self.tracks.remove(track_id);
                info!("Removed old track {} from user {}", track_id, user_id);
            }
        }

        // Ensure room exists
        self.get_or_create_room(room_id);

        // Create WebRTC peer connection
        let peer_connection = self.create_peer_connection().await?;
        let pc = Arc::new(peer_connection);

        // Set up track handler
        let engine_refs = self.clone_refs();
        let room_id_clone = room_id.to_string();
        let user_id_clone = user_id.to_string();

        pc.on_track(Box::new(move |track, receiver, _| {
            let refs = engine_refs.clone();
            let room_id = room_id_clone.clone();
            let user_id = user_id_clone.clone();

            Box::pin(async move {
                if let Err(e) = refs.handle_track(track, receiver, &room_id, &user_id).await {
                    error!("Error handling track: {}", e);
                }
            })
        }));

        // Handle connection state changes
        let connections = self.connections.clone();
        let active_tracks = self.active_tracks.clone();
        let event_tx = self.event_tx.clone();
        let conn_user_id = user_id.to_string();
        let conn_room_id = room_id.to_string();
        let pc_for_state = pc.clone();

        pc.on_peer_connection_state_change(Box::new(move |state| {
            info!("Peer connection state for {}: {:?}", conn_user_id, state);

            let connections = connections.clone();
            let active_tracks = active_tracks.clone();
            let event_tx = event_tx.clone();
            let user_id = conn_user_id.clone();
            let room_id = conn_room_id.clone();
            let pc = pc_for_state.clone();

            Box::pin(async move {
                if state == RTCPeerConnectionState::Connected {
                    // Connection is now established - add existing tracks and send renegotiation
                    info!("Connection established for {}, checking for existing tracks to forward", user_id);
                    
                    // Collect tracks to add (avoid holding iterator across await)
                    let tracks_to_add: Vec<_> = active_tracks.iter()
                        .filter(|t| t.room_id == room_id && t.source_user_id != user_id)
                        .map(|t| (t.local_track.clone(), t.source_user_id.clone(), t.local_track.id().to_string()))
                        .collect();
                    
                    let total_tracks = tracks_to_add.len();
                    if total_tracks == 0 {
                        info!("No existing tracks to forward to {}", user_id);
                        return;
                    }
                    
                    info!("Found {} existing tracks to forward to {}", total_tracks, user_id);
                    
                    let mut tracks_added = 0;
                    for (local_track, source_user, track_id) in tracks_to_add {
                        match pc.add_track(local_track as Arc<dyn TrackLocal + Send + Sync>).await {
                            Ok(_rtp_sender) => {
                                info!("Added existing track {} from {} to {}", 
                                      track_id, source_user, user_id);
                                tracks_added += 1;
                            }
                            Err(e) => {
                                warn!("Failed to add track {} to {}: {}", track_id, user_id, e);
                            }
                        }
                    }
                    
                    if tracks_added > 0 {
                        // Small delay to ensure tracks are properly added before renegotiation
                        tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;
                        
                        // Send renegotiation offer to the new participant
                        info!("Sending renegotiation offer to {} for {} existing tracks", user_id, tracks_added);
                        
                        let signaling_state = pc.signaling_state();
                        if signaling_state == RTCSignalingState::Stable {
                            match pc.create_offer(None).await {
                                Ok(offer) => {
                                    if let Err(e) = pc.set_local_description(offer.clone()).await {
                                        warn!("Failed to set local description for {}: {}", user_id, e);
                                    } else {
                                        info!("Renegotiation offer created for {}, SDP length: {}", user_id, offer.sdp.len());
                                        let _ = event_tx.send(MediaEvent::RenegotiationNeeded {
                                            room_id: room_id.clone(),
                                            user_id: user_id.clone(),
                                            sdp: offer.sdp,
                                        });
                                    }
                                }
                                Err(e) => {
                                    warn!("Failed to create offer for {}: {}", user_id, e);
                                }
                            }
                        } else {
                            warn!("Cannot send renegotiation to {} - signaling state is {:?}, not stable", user_id, signaling_state);
                            // Mark for pending renegotiation
                            if let Some(conn) = connections.get(&user_id) {
                                let mut conn = conn.write().await;
                                conn.pending_renegotiation = true;
                                info!("Marked {} for pending renegotiation", user_id);
                            }
                        }
                    }
                } else if state == RTCPeerConnectionState::Disconnected
                    || state == RTCPeerConnectionState::Failed
                    || state == RTCPeerConnectionState::Closed
                {
                    connections.remove(&user_id);
                    let _ = event_tx.send(MediaEvent::ParticipantLeft {
                        room_id,
                        user_id,
                    });
                }
            })
        }));

        // Set remote description (offer from client)
        let offer = RTCSessionDescription::offer(sdp_offer.to_string())?;
        pc.set_remote_description(offer).await?;

        // Create answer first without adding existing tracks
        // We'll add tracks via renegotiation after the connection is established
        let answer = pc.create_answer(None).await?;
        pc.set_local_description(answer.clone()).await?;

        // Store connection
        let connection = ParticipantConnection {
            user_id: user_id.to_string(),
            room_id: room_id.to_string(),
            display_name: display_name.map(String::from),
            peer_connection: pc.clone(),
            tracks: Vec::new(),
            local_tracks: Vec::new(),
            audio_buffer: Vec::new(),
            audio_start_time: None,
            audio_muted: false,
            video_muted: false,
            pending_renegotiation: false,
        };

        self.connections.insert(
            user_id.to_string(),
            Arc::new(RwLock::new(connection)),
        );

        // NOTE: We do NOT add existing tracks to the new participant here.
        // Instead, when the new participant's tracks arrive (via on_track callback),
        // the server will send renegotiation offers to existing participants.
        // The new participant will receive renegotiation offers when their peer connection
        // is in a stable state (after the initial answer is processed).
        //
        // This avoids the m-line ordering issues that occur when we add tracks
        // to a peer connection that already has a pending offer/answer exchange.

        // Store participant
        let participant = MediaParticipant {
            user_id: user_id.to_string(),
            room_id: room_id.to_string(),
            streams: Vec::new(),
            joined_at: chrono::Utc::now(),
            is_publisher: true,
        };
        self.participants.insert(user_id.to_string(), participant);

        // Update room count
        if let Some(mut room) = self.rooms.get_mut(room_id) {
            room.participant_count += 1;
        }

        // Update cache
        if let Some(cache) = &self.cache {
            let now = chrono::Utc::now().timestamp();

            // Cache session
            let session = CachedSession {
                user_id: user_id.to_string(),
                room_id: room_id.to_string(),
                display_name: display_name.map(String::from),
                connected_at: now,
                last_activity: now,
                has_audio: false,
                has_video: false,
                audio_muted: false,
                video_muted: false,
            };
            if let Err(e) = cache.set_session(&session).await {
                warn!("Failed to cache session: {}", e);
            }

            // Add participant to room in cache
            let participant = CachedParticipant {
                user_id: user_id.to_string(),
                room_id: room_id.to_string(),
                display_name: display_name.map(String::from),
                server_instance: cache.instance_id().to_string(),
                joined_at: now,
            };
            if let Err(e) = cache.add_participant_to_room(room_id, &participant).await {
                warn!("Failed to add participant to room cache: {}", e);
            }

            // Update room participant count in cache
            if let Err(e) = cache.incr_room_participants(room_id).await {
                warn!("Failed to increment room participant count: {}", e);
            }
        }

        // Emit event
        let _ = self.event_tx.send(MediaEvent::ParticipantJoined {
            room_id: room_id.to_string(),
            user_id: user_id.to_string(),
        });

        info!("Participant {} joined room {} successfully", user_id, room_id);

        Ok(answer.sdp)
    }

    /// Handle ICE candidate from client (via Go signal server)
    pub async fn handle_ice_candidate(
        &self,
        user_id: &str,
        candidate: &str,
        sdp_mid: Option<&str>,
        sdp_mline_index: Option<u16>,
    ) -> Result<()> {
        if let Some(conn) = self.connections.get(user_id) {
            let conn = conn.read().await;

            let ice_candidate = webrtc::ice_transport::ice_candidate::RTCIceCandidateInit {
                candidate: candidate.to_string(),
                sdp_mid: sdp_mid.map(String::from),
                sdp_mline_index,
                username_fragment: None,
            };

            conn.peer_connection.add_ice_candidate(ice_candidate).await?;
        }

        Ok(())
    }

    /// Handle renegotiation answer from client
    /// Called when client responds to a renegotiation offer (after new tracks were added)
    pub async fn handle_renegotiation_answer(
        &self,
        user_id: &str,
        sdp_answer: &str,
    ) -> Result<()> {
        let mut should_renegotiate = false;
        
        if let Some(conn_ref) = self.connections.get(user_id) {
            // First, set the remote description with a read lock
            let room_id = {
                let conn = conn_ref.read().await;
                let answer = RTCSessionDescription::answer(sdp_answer.to_string())?;
                conn.peer_connection.set_remote_description(answer).await?;
                conn.room_id.clone()
            };
            
            // Now check and clear pending renegotiation flag with a write lock
            {
                let mut conn = conn_ref.write().await;
                if conn.pending_renegotiation {
                    conn.pending_renegotiation = false;
                    should_renegotiate = true;
                }
            }

            info!("Renegotiation completed for user {}", user_id);
            
            // If there's pending renegotiation, trigger it now
            if should_renegotiate {
                info!("Triggering pending renegotiation for user {}", user_id);
                let conn = conn_ref.read().await;
                let pc = &conn.peer_connection;
                
                // Check signaling state again
                if pc.signaling_state() == RTCSignalingState::Stable {
                    match pc.create_offer(None).await {
                        Ok(offer) => {
                            if let Err(e) = pc.set_local_description(offer.clone()).await {
                                warn!("Failed to set local description for pending renegotiation to {}: {}", user_id, e);
                            } else {
                                info!("Sending pending renegotiation offer to {}", user_id);
                                let _ = self.event_tx.send(MediaEvent::RenegotiationNeeded {    
                                    room_id,
                                    user_id: user_id.to_string(),
                                    sdp: offer.sdp,
                                });
                            }
                        }
                        Err(e) => {
                            warn!("Failed to create pending renegotiation offer for {}: {}", user_id, e);
                        }
                    }
                } else {
                    warn!("Cannot trigger pending renegotiation for {} - signaling state is not stable", user_id);
                    // Re-mark for pending renegotiation
                    drop(conn);
                    if let Some(conn_ref) = self.connections.get(user_id) {
                        let mut conn = conn_ref.write().await;
                        conn.pending_renegotiation = true;
                    }
                }
            }
        } else {
            warn!("No connection found for user {} during renegotiation", user_id);
        }

        Ok(())
    }

    /// Handle participant leaving
    pub async fn handle_participant_leave(&self, room_id: &str, user_id: &str) -> Result<()> {
        info!("Participant {} leaving room {}", user_id, room_id);

        // Close peer connection (use write lock to ensure exclusive access)
        if let Some((_, conn)) = self.connections.remove(user_id) {
            let conn_guard = conn.write().await;
            if let Err(e) = conn_guard.peer_connection.close().await {
                warn!("Error closing peer connection for {}: {}", user_id, e);
            }
            drop(conn_guard);
        }

        // Remove participant
        self.participants.remove(user_id);

        // Remove tracks and active tracks atomically
        // First, collect from self.tracks (MediaTrack)
        let track_ids: Vec<String> = self.tracks
            .iter()
            .filter(|t| t.user_id == user_id)
            .map(|t| t.id.clone())
            .collect();

        info!("Found {} tracks in self.tracks for user {} to remove", track_ids.len(), user_id);

        // Also collect from active_tracks (ActiveTrack) - these might have different IDs
        let active_track_ids: Vec<String> = self.active_tracks
            .iter()
            .filter(|t| t.source_user_id == user_id)
            .map(|t| t.key().clone())
            .collect();

        info!("Found {} active_tracks for user {} to remove", active_track_ids.len(), user_id);

        // Remove from both maps
        for track_id in &track_ids {
            self.tracks.remove(track_id);
            info!("Removed track {} from self.tracks", track_id);
        }

        for track_id in &active_track_ids {
            self.active_tracks.remove(track_id);
            info!("Removed track {} from active_tracks, remaining: {}", track_id, self.active_tracks.len());
            
            // Emit track removed event
            let _ = self.event_tx.send(MediaEvent::TrackRemoved {
                room_id: room_id.to_string(),
                user_id: user_id.to_string(),
                track_id: track_id.clone(),
            });
        }

        // Update room count atomically and cleanup empty rooms
        let should_remove_room = if let Some(mut room) = self.rooms.get_mut(room_id) {
            if room.participant_count > 0 {
                room.participant_count -= 1;
            }
            room.participant_count == 0
        } else {
            false
        };

        // Remove empty room to prevent memory leak
        if should_remove_room {
            self.rooms.remove(room_id);
            info!("Removed empty room {}", room_id);
        }

        // Update cache
        if let Some(cache) = &self.cache {
            // Remove session from cache
            if let Err(e) = cache.delete_session(user_id).await {
                warn!("Failed to delete session from cache: {}", e);
            }

            // Remove participant from room in cache
            if let Err(e) = cache.remove_participant_from_room(room_id, user_id).await {
                warn!("Failed to remove participant from room cache: {}", e);
            }

            // Decrement room participant count in cache
            if let Err(e) = cache.decr_room_participants(room_id).await {
                warn!("Failed to decrement room participant count: {}", e);
            }
        }

        // Emit event
        let _ = self.event_tx.send(MediaEvent::ParticipantLeft {
            room_id: room_id.to_string(),
            user_id: user_id.to_string(),
        });

        info!("Participant {} successfully left room {}", user_id, room_id);
        Ok(())
    }

    /// Send accumulated audio to AI service for transcription
    /// Called when transcription is requested for a room
    pub async fn send_audio_for_transcription(
        &self,
        call_id: &str,
        tracks: Vec<AudioTrackData>,
    ) -> Result<Vec<crate::ai::TranscriptEntry>> {
        let recording_start_time = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        let result = self.ai_client
            .transcribe_tracks(call_id, recording_start_time, tracks)
            .await?;

        // Emit transcription events
        for entry in &result.structured_transcript {
            let _ = self.event_tx.send(MediaEvent::TranscriptionReceived {
                room_id: call_id.to_string(),
                user_id: entry.speaker.clone(),
                text: entry.text.clone(),
                timestamp: entry.timestamp,
            });
        }

        Ok(result.structured_transcript)
    }

    /// Get room stats
    pub fn get_room_stats(&self, room_id: &str) -> Option<MediaRoom> {
        self.rooms.get(room_id).map(|r| r.clone())
    }

    /// Get server stats
    pub fn get_stats(&self) -> ServerStats {
        ServerStats {
            rooms: self.rooms.len() as u32,
            participants: self.participants.len() as u32,
            tracks: self.tracks.len() as u32,
            ..Default::default()
        }
    }

    /// Check AI service health
    pub async fn check_ai_service(&self) -> bool {
        self.ai_client.health_check().await.unwrap_or(false)
    }

    /// Get all participants in a room
    pub async fn get_room_participants(&self, room_id: &str) -> Vec<ParticipantState> {
        let mut participants = Vec::new();

        for conn_ref in self.connections.iter() {
            // Use async read to avoid race conditions
            let conn = conn_ref.value().read().await;
            if conn.room_id == room_id {
                let has_audio = conn.tracks.iter().any(|t| t.media_type == MediaType::Audio);
                let has_video = conn.tracks.iter().any(|t| t.media_type == MediaType::Video || t.media_type == MediaType::ScreenShare);

                participants.push(ParticipantState {
                    user_id: conn.user_id.clone(),
                    display_name: conn.display_name.clone(),
                    has_audio,
                    has_video,
                    audio_muted: conn.audio_muted,
                    video_muted: conn.video_muted,
                });
            }
        }

        participants
    }

    /// Handle mute/unmute for a participant
    pub async fn handle_mute(&self, room_id: &str, user_id: &str, track_type: &str, muted: bool) {
        if let Some(conn_ref) = self.connections.get(user_id) {
            let mut conn = conn_ref.write().await;
            if conn.room_id == room_id {
                match track_type {
                    "audio" => conn.audio_muted = muted,
                    "video" => conn.video_muted = muted,
                    _ => {}
                }
                info!("User {} {} {} in room {}", user_id, if muted { "muted" } else { "unmuted" }, track_type, room_id);
            }
        }
    }

    /// Start recording for a room
    /// Returns a recording_id that can be used to stop recording
    pub fn start_recording(&self, room_id: &str) -> String {
        let recording_id = uuid::Uuid::new_v4().to_string();

        if let Some(mut room) = self.rooms.get_mut(room_id) {
            room.is_recording = true;
        }

        info!("Started recording {} for room {}", recording_id, room_id);

        let _ = self.event_tx.send(MediaEvent::RecordingStarted {
            room_id: room_id.to_string(),
            recording_id: recording_id.clone(),
        });

        recording_id
    }

    /// Stop recording for a room
    pub fn stop_recording(&self, room_id: &str, recording_id: &str) {
        if let Some(mut room) = self.rooms.get_mut(room_id) {
            room.is_recording = false;
        }

        info!("Stopped recording {} for room {}", recording_id, room_id);

        let _ = self.event_tx.send(MediaEvent::RecordingStopped {
            room_id: room_id.to_string(),
            recording_id: recording_id.to_string(),
        });
    }

    /// Check if room is currently recording
    pub fn is_recording(&self, room_id: &str) -> bool {
        self.rooms.get(room_id).map(|r| r.is_recording).unwrap_or(false)
    }

    /// Get all audio buffers for a room (for batch transcription)
    pub async fn get_room_audio_buffers(&self, room_id: &str) -> Vec<(String, Vec<u8>)> {
        let mut buffers = Vec::new();

        for conn_ref in self.connections.iter() {
            // Use async read to avoid race conditions
            let conn = conn_ref.value().read().await;
            if conn.room_id == room_id && !conn.audio_buffer.is_empty() {
                buffers.push((conn.user_id.clone(), conn.audio_buffer.clone()));
            }
        }

        buffers
    }

    // Private methods

    async fn create_peer_connection(&self) -> Result<RTCPeerConnection> {
        let mut m = WebRTCMediaEngine::default();
        m.register_default_codecs()?;

        let mut registry = Registry::new();
        registry = register_default_interceptors(registry, &mut m)?;

        let api = APIBuilder::new()
            .with_media_engine(m)
            .with_interceptor_registry(registry)
            .build();

        let ice_servers: Vec<RTCIceServer> = self.config.ice_servers
            .iter()
            .map(|url| RTCIceServer {
                urls: vec![url.clone()],
                ..Default::default()
            })
            .collect();

        let config = RTCConfiguration {
            ice_servers,
            ..Default::default()
        };

        let peer_connection = api.new_peer_connection(config).await?;

        Ok(peer_connection)
    }

    fn clone_refs(&self) -> MediaEngineRefs {
        MediaEngineRefs {
            rooms: self.rooms.clone(),
            tracks: self.tracks.clone(),
            connections: self.connections.clone(),
            active_tracks: self.active_tracks.clone(),
            event_tx: self.event_tx.clone(),
            max_audio_buffer_bytes: self.config.max_audio_buffer_bytes,
        }
    }
}

/// Reference-counted handles for async callbacks
#[derive(Clone)]
struct MediaEngineRefs {
    rooms: DashMap<String, MediaRoom>,
    tracks: DashMap<String, MediaTrack>,
    connections: DashMap<String, Arc<RwLock<ParticipantConnection>>>,
    active_tracks: Arc<DashMap<String, Arc<ActiveTrack>>>,
    event_tx: broadcast::Sender<MediaEvent>,
    max_audio_buffer_bytes: usize,
}

impl MediaEngineRefs {
    async fn handle_track(
        &self,
        track: Arc<TrackRemote>,
        _receiver: Arc<RTCRtpReceiver>,
        room_id: &str,
        user_id: &str,
    ) -> Result<()> {
        let track_id = track.id();
        let ssrc = track.ssrc();
        let kind = track.kind();

        info!(
            "Track received: id={}, ssrc={}, kind={:?} from {} in {}",
            track_id, ssrc, kind, user_id, room_id
        );

        // Create media track record
        let media_track = if kind == RTPCodecType::Audio {
            MediaTrack::new_audio(&track_id, user_id, room_id, ssrc)
        } else {
            MediaTrack::new_video(&track_id, user_id, room_id, ssrc, false)
        };

        self.tracks.insert(track_id.clone(), media_track.clone());

        // Create a local track for SFU forwarding
        // This local track will be added to other participants' peer connections
        let codec = track.codec();
        let local_track_id = format!("{}_{}", user_id, track_id);
        let stream_id = format!("stream_{}", user_id);

        let local_track = Arc::new(TrackLocalStaticRTP::new(
            RTCRtpCodecCapability {
                mime_type: codec.capability.mime_type.clone(),
                clock_rate: codec.capability.clock_rate,
                channels: codec.capability.channels,
                sdp_fmtp_line: codec.capability.sdp_fmtp_line.clone(),
                rtcp_feedback: codec.capability.rtcp_feedback.clone(),
            },
            local_track_id.clone(),
            stream_id,
        ));

        // Store the active track for forwarding
        let active_track = Arc::new(ActiveTrack {
            remote_track: track.clone(),
            local_track: local_track.clone(),
            source_user_id: user_id.to_string(),
            room_id: room_id.to_string(),
            track_type: kind,
        });
        self.active_tracks.insert(track_id.clone(), active_track.clone());
        info!("Inserted active track {}, total active_tracks now: {}", track_id, self.active_tracks.len());

        // Add this local track to all OTHER participants in the room
        // Collect participants that need renegotiation
        let mut needs_renegotiation: Vec<(String, String, Arc<RTCPeerConnection>)> = Vec::new();

        // First, collect all connections in the same room (except the source)
        let connections_in_room: Vec<_> = self.connections.iter()
            .filter(|c| c.key() != user_id)
            .map(|c| c.key().clone())
            .collect();
        
        info!("Track from {} - checking {} other connections for forwarding", user_id, connections_in_room.len());

        for conn_user_id in connections_in_room {
            let conn_ref = match self.connections.get(&conn_user_id) {
                Some(c) => c,
                None => continue,
            };

            // Use async read to avoid race conditions
            let conn = conn_ref.value().read().await;
            if conn.room_id == room_id {
                // Check if peer connection is in a good state
                let pc = &conn.peer_connection;
                let pc_state = pc.connection_state();
                
                if pc_state != webrtc::peer_connection::peer_connection_state::RTCPeerConnectionState::Connected {
                    info!("Skipping track forward to {} - connection state is {:?}", conn_user_id, pc_state);
                    continue;
                }
                
                // Add local track to this participant's peer connection
                match pc.add_track(local_track.clone() as Arc<dyn TrackLocal + Send + Sync>).await {
                    Ok(_rtp_sender) => {
                        info!("Added track {} from {} to {}'s peer connection", 
                              local_track.id(), user_id, conn_user_id);
                        // Mark for renegotiation
                        needs_renegotiation.push((conn_user_id.clone(), conn.room_id.clone(), pc.clone()));
                    }
                    Err(e) => {
                        warn!("Failed to add track to {}: {}", conn_user_id, e);
                    }
                }
            }
        }

        // Trigger renegotiation for all affected participants
        // This creates new offers that include the newly added tracks
        for (target_user_id, target_room_id, pc) in needs_renegotiation {
            // Only create offer if peer connection is in stable state
            // Otherwise, the offer/answer exchange might conflict with an ongoing negotiation
            let signaling_state = pc.signaling_state();
            if signaling_state != RTCSignalingState::Stable {
                warn!(
                    "Skipping renegotiation for {} - signaling state is {:?}, not stable. Marking for pending renegotiation.",
                    target_user_id, signaling_state
                );
                // Mark this connection for renegotiation when current one completes
                if let Some(conn) = self.connections.get(&target_user_id) {
                    let mut conn = conn.write().await;
                    conn.pending_renegotiation = true;
                }
                continue;
            }

            match pc.create_offer(None).await {
                Ok(offer) => {
                    if let Err(e) = pc.set_local_description(offer.clone()).await {
                        warn!("Failed to set local description for renegotiation to {}: {}", target_user_id, e);
                        continue;
                    }
                    info!("Sending renegotiation offer to {} for new track from {}", target_user_id, user_id);
                    let _ = self.event_tx.send(MediaEvent::RenegotiationNeeded {
                        room_id: target_room_id,
                        user_id: target_user_id,
                        sdp: offer.sdp,
                    });
                }
                Err(e) => {
                    warn!("Failed to create renegotiation offer for {}: {}", target_user_id, e);
                }
            }
        }

        // Emit event
        let _ = self.event_tx.send(MediaEvent::TrackAdded {
            room_id: room_id.to_string(),
            user_id: user_id.to_string(),
            track: media_track,
        });

        // Process track - read RTP packets and forward to local track
        let event_tx = self.event_tx.clone();
        let connections = self.connections.clone();
        let room_id = room_id.to_string();
        let user_id = user_id.to_string();
        let track_id_clone = track_id.clone();
        let is_audio = kind == RTPCodecType::Audio;
        let local_track_for_forward = local_track.clone();
        let max_audio_buffer_bytes = self.max_audio_buffer_bytes;

        tokio::spawn(async move {
            let mut buf = vec![0u8; 1500];

            loop {
                match track.read(&mut buf).await {
                    Ok((packet, _attributes)) => {
                        // Forward the RTP packet to the local track (SFU forwarding)
                        if let Err(e) = local_track_for_forward.write_rtp(&packet).await {
                            // This can happen if no one is subscribed to the track
                            debug!("Failed to forward RTP packet: {}", e);
                        }

                        // Convert packet payload to bytes for other processing
                        let rtp_data = Bytes::copy_from_slice(&packet.payload);

                        if rtp_data.is_empty() {
                            continue;
                        }

                        if is_audio {
                            // Accumulate audio in connection buffer for AI transcription
                            if let Some(conn) = connections.get(&user_id) {
                                let mut conn = conn.write().await;
                                
                                // Limit audio buffer size to prevent memory exhaustion
                                if conn.audio_buffer.len() + rtp_data.len() > max_audio_buffer_bytes {
                                    // Remove oldest data to make room (keep last 90% of buffer)
                                    let drain_amount = conn.audio_buffer.len() / 10;
                                    conn.audio_buffer.drain(0..drain_amount);
                                    debug!("Audio buffer limit reached for user {}, drained {} bytes", user_id, drain_amount);
                                }
                                
                                conn.audio_buffer.extend_from_slice(&rtp_data);
                                if conn.audio_start_time.is_none() {
                                    conn.audio_start_time = Some(
                                        std::time::SystemTime::now()
                                            .duration_since(std::time::UNIX_EPOCH)
                                            .unwrap()
                                            .as_millis() as u64
                                    );
                                }
                            }

                            // Emit audio data event for real-time processing/recording
                            let _ = event_tx.send(MediaEvent::AudioData {
                                room_id: room_id.clone(),
                                user_id: user_id.clone(),
                                data: rtp_data,
                            });
                        } else {
                            // Video/screenshare data
                            // Detect keyframe from VP8/VP9 payload descriptor
                            // VP8: Check S bit (0x10) for start of partition, then check frame type in payload
                            // VP9: Check B bit (0x08) for beginning of frame
                            let is_keyframe = if rtp_data.len() >= 3 {
                                let first_byte = rtp_data[0];
                                let has_extension = (first_byte & 0x80) != 0;
                                let is_start = (first_byte & 0x10) != 0; // S bit for VP8
                                
                                if is_start {
                                    // Skip VP8 payload descriptor to get to actual frame data
                                    let mut offset = 1;
                                    if has_extension && rtp_data.len() > offset {
                                        let ext_byte = rtp_data[offset];
                                        offset += 1;
                                        // Skip I (PictureID)
                                        if (ext_byte & 0x80) != 0 && rtp_data.len() > offset {
                                            let pic_id = rtp_data[offset];
                                            offset += 1;
                                            if (pic_id & 0x80) != 0 && rtp_data.len() > offset {
                                                offset += 1;
                                            }
                                        }
                                        // Skip L (TL0PICIDX)
                                        if (ext_byte & 0x40) != 0 && rtp_data.len() > offset {
                                            offset += 1;
                                        }
                                        // Skip T/K
                                        if ((ext_byte & 0x20) != 0 || (ext_byte & 0x10) != 0) && rtp_data.len() > offset {
                                            offset += 1;
                                        }
                                    }
                                    // VP8 keyframe: first bit of frame data is 0
                                    rtp_data.len() > offset && (rtp_data[offset] & 0x01) == 0
                                } else {
                                    false
                                }
                            } else {
                                false
                            };

                            // Emit video data event for recording
                            let _ = event_tx.send(MediaEvent::VideoData {
                                room_id: room_id.clone(),
                                user_id: user_id.clone(),
                                data: rtp_data,
                                is_keyframe,
                            });
                        }
                    }
                    Err(e) => {
                        warn!("Track {} read error: {}", track_id_clone, e);
                        break;
                    }
                }
            }

            debug!("Track {} ended", track_id_clone);
        });

        Ok(())
    }
}
