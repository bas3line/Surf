/**
 * Media Service - Core Integration with Shonen-Media (Rust WebRTC SFU)
 *
 * This is the PRIMARY interface for all media operations in Shonen-Service.
 * All call-related media functionality flows through this service.
 *
 * Responsibilities:
 * - Room lifecycle management (create, join, leave, close)
 * - WebRTC signaling coordination
 * - Recording orchestration
 * - Participant state management
 * - Media quality monitoring
 * - Real-time transcription coordination
 *
 * Service Boundary (from SERVICE_BOUNDARIES.md):
 * - Shonen-Service: API, orchestration, call metadata, business logic
 * - Shonen-Media: WebRTC SFU, real-time media transport, recording capture
 *
 * WebSocket Protocol:
 * - Connection: ws://media-server/ws?user_id=xxx&room_id=xxx
 * - Messages: JSON with type, data fields (see SERVICE_BOUNDARIES.md)
 *
 * NATS Events Published:
 * - surf.media.room.created
 * - surf.media.room.closed
 * - surf.media.participant.joined
 * - surf.media.participant.left
 * - surf.media.recording.started
 * - surf.media.recording.stopped
 * - surf.media.quality.changed
 *
 * NATS Events Subscribed (from Shonen-Media):
 * - surf.media.participant.connected
 * - surf.media.participant.disconnected
 * - surf.media.recording.chunk
 * - surf.media.transcription.ready
 */

import { FullService, ServiceError, SUBJECTS, getNats } from "../base.service";
import { thirdPartyCircuitConfig } from "@surf/circuit-breaker";

// ============ Configuration ============

/**
 * Media server configuration from environment
 * Default to localhost for development
 */
const MEDIA_SERVER_HTTP_URL =
  process.env.MEDIA_SERVER_URL || "http://localhost:9091";
const MEDIA_SERVER_WS_URL =
  process.env.MEDIA_WS_URL || "ws://localhost:9091/ws";
/**
 * Internal API key for service-to-service calls to media server
 * This must match INTERNAL_API_KEY in Shonen-Media config
 */
const MEDIA_SERVER_API_KEY = process.env.MEDIA_SERVER_API_KEY || "";

// ============ Types ============

export interface MediaServerHealth {
  healthy: boolean;
  version?: string;
  uptime?: number;
  activeRooms?: number;
  activeParticipants?: number;
}

export interface RoomStats {
  roomId: string;
  participantCount: number;
  createdAt: Date;
  isRecording: boolean;
  bitrate?: {
    inbound: number;
    outbound: number;
  };
}

export interface ParticipantStats {
  participantId: string;
  userId: string;
  displayName?: string;
  joinedAt: Date;
  audioEnabled: boolean;
  videoEnabled: boolean;
  audioMuted: boolean;
  videoMuted: boolean;
  screenSharing: boolean;
  connectionQuality: "excellent" | "good" | "fair" | "poor";
}

export interface MediaServiceStats {
  totalRooms: number;
  totalParticipants: number;
  cpuUsage?: number;
  memoryUsage?: number;
  bandwidth?: {
    inbound: number;
    outbound: number;
  };
}

// ============ Room Management Types ============

export interface CreateRoomOptions {
  roomId: string;
  creatorId: string;
  creatorName?: string;
  maxParticipants?: number;
  recordingEnabled?: boolean;
}

export interface CreateRoomResult {
  roomId: string;
  signalingUrl: string;
  created: boolean;
}

export interface JoinRoomOptions {
  roomId: string;
  userId: string;
  displayName?: string;
}

export interface JoinRoomResult {
  signalingUrl: string;
  participants: ParticipantStats[];
  isRecording: boolean;
}

export interface RoomState {
  roomId: string;
  participantCount: number;
  participants: ParticipantStats[];
  isRecording: boolean;
  recordingId?: string;
  createdAt: Date;
}

export interface TranscriptionResult {
  callId: string;
  transcript: Array<{
    speaker: string;
    text: string;
    timestamp: number;
  }>;
}

// ============ Service ============

/**
 * Media Service
 * Core orchestration layer for Shonen-Media Rust server
 *
 * This service acts as the bridge between Shonen-Service business logic
 * and the Shonen-Media WebRTC SFU. All media operations should flow through here.
 */
export class MediaService extends FullService {
  private circuitName = "media-server";
  private activeRooms = new Map<string, { recordingId?: string; createdAt: Date }>();

  // ============ Room Lifecycle Management ============

  /**
   * Create or ensure a media room exists for a call
   * Called when a new call is created in CallService
   *
   * @param options - Room creation options
   * @returns Room creation result with signaling URL
   */
  async createRoom(options: CreateRoomOptions): Promise<CreateRoomResult> {
    const { roomId, creatorId, creatorName, maxParticipants, recordingEnabled } = options;

    try {
      // Check if room already exists
      const existingStats = await this.getRoomStats(roomId);
      if (existingStats) {
        console.log(`[MediaService] Room ${roomId} already exists`);
        return {
          roomId,
          signalingUrl: this.getSignalingUrl(creatorId, roomId),
          created: false,
        };
      }

      // Notify media server to prepare room (optional - media server creates on first join)
      await this.withCircuitBreaker(
        this.circuitName,
        async () => {
          const res = await fetch(`${MEDIA_SERVER_HTTP_URL}/api/rooms`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              room_id: roomId,
              creator_id: creatorId,
              creator_name: creatorName,
              max_participants: maxParticipants,
              recording_enabled: recordingEnabled,
            }),
            signal: AbortSignal.timeout(5000),
          });

          // 201 = created, 200 = already exists
          if (!res.ok && res.status !== 409) {
            throw new Error(`Failed to create room: ${res.status}`);
          }

          return res.json();
        },
        thirdPartyCircuitConfig
      ).catch(() => {
        // Media server may create room on first join - this is optional
        console.log(`[MediaService] Room ${roomId} will be created on first join`);
      });

      // Track room locally
      this.activeRooms.set(roomId, { createdAt: new Date() });

      // Emit room created event
      await this.events.callCreated({
        callId: roomId,
        creatorId,
        name: creatorName || "Call",
        accessType: "open",
        waitingRoomEnabled: false,
        recordingEnabled: recordingEnabled || false,
      }, { userId: creatorId });

      console.log(`[MediaService] Room ${roomId} created for user ${creatorId}`);

      return {
        roomId,
        signalingUrl: this.getSignalingUrl(creatorId, roomId),
        created: true,
      };
    } catch (error) {
      console.error("[MediaService] Failed to create room:", error);
      throw ServiceError.internal("Failed to create media room");
    }
  }

  /**
   * Prepare for a participant to join a room
   * Returns connection info for the client
   *
   * @param options - Join options
   * @returns Join result with signaling URL and current state
   */
  async prepareJoin(options: JoinRoomOptions): Promise<JoinRoomResult> {
    const { roomId, userId, displayName } = options;

    try {
      // Get current room state
      const participants = await this.getRoomParticipants(roomId);
      const roomStats = await this.getRoomStats(roomId);

      // Cache participant info for the media server
      await this.setCache(`media:participant:${userId}:room`, roomId, 3600);
      await this.setCache(`media:participant:${userId}:name`, displayName || "", 3600);

      // Emit participant joining event
      await this.emit("surf.media.participant.joining", {
        roomId,
        userId,
        displayName,
      }, { userId });

      console.log(`[MediaService] User ${userId} preparing to join room ${roomId}`);

      return {
        signalingUrl: this.getSignalingUrl(userId, roomId),
        participants,
        isRecording: roomStats?.isRecording || false,
      };
    } catch (error) {
      console.error("[MediaService] Failed to prepare join:", error);
      throw ServiceError.internal("Failed to prepare room join");
    }
  }

  /**
   * Record that a participant has joined a room
   * Called after WebSocket connection is established
   *
   * @param roomId - Room ID
   * @param userId - User ID
   * @param displayName - Display name
   */
  async recordParticipantJoined(roomId: string, userId: string, displayName?: string): Promise<void> {
    try {
      // Update cache
      await this.setCache(`media:room:${roomId}:participant:${userId}`, {
        joinedAt: new Date(),
        displayName,
      }, 86400); // 24 hours

      // Invalidate room stats and participants cache (critical for UI updates)
      await this.invalidate(
        `media:room:${roomId}:stats`,
        `media:room:${roomId}:participants`
      );

      // Emit event
      await this.events.participantJoined({
        callId: roomId,
        participantId: `participant_${userId}`,
        userId,
        userName: displayName || userId,
      }, { userId });

      console.log(`[MediaService] User ${userId} joined room ${roomId}`);
    } catch (error) {
      console.error("[MediaService] Failed to record participant joined:", error);
    }
  }

  /**
   * Record that a participant has left a room
   *
   * @param roomId - Room ID
   * @param userId - User ID
   */
  async recordParticipantLeft(roomId: string, userId: string): Promise<void> {
    try {
      // Clean up participant cache
      await this.invalidate(
        `media:room:${roomId}:participant:${userId}`,
        `media:participant:${userId}:room`,
        `media:participant:${userId}:name`
      );

      // Invalidate room stats and participants cache (critical for UI updates)
      await this.invalidate(
        `media:room:${roomId}:stats`,
        `media:room:${roomId}:participants`
      );

      // Emit event
      await this.events.participantLeft({
        callId: roomId,
        participantId: `participant_${userId}`,
        userId,
      }, { userId });

      console.log(`[MediaService] User ${userId} left room ${roomId}`);
    } catch (error) {
      console.error("[MediaService] Failed to record participant left:", error);
    }
  }

  /**
   * Get the current state of a room
   *
   * @param roomId - Room ID
   * @returns Current room state or null if not found
   */
  async getRoomState(roomId: string): Promise<RoomState | null> {
    try {
      const stats = await this.getRoomStats(roomId);
      if (!stats) return null;

      const participants = await this.getRoomParticipants(roomId);
      const localRoom = this.activeRooms.get(roomId);

      return {
        roomId,
        participantCount: stats.participantCount,
        participants,
        isRecording: stats.isRecording,
        recordingId: localRoom?.recordingId,
        createdAt: localRoom?.createdAt || new Date(),
      };
    } catch (error) {
      console.error("[MediaService] Failed to get room state:", error);
      return null;
    }
  }

  /**
   * Sync participant state between Shonen-Service and Shonen-Media
   * Useful for reconciliation after disconnections
   *
   * @param roomId - Room ID
   * @returns Synced participant list
   */
  async syncParticipants(roomId: string): Promise<ParticipantStats[]> {
    try {
      const participants = await this.getRoomParticipants(roomId);

      // Update cache for each participant
      for (const p of participants) {
        await this.setCache(`media:room:${roomId}:participant:${p.userId}`, {
          ...p,
          syncedAt: new Date(),
        }, 300);
      }

      // Invalidate old stats
      await this.invalidate(`media:room:${roomId}:stats`);

      return participants;
    } catch (error) {
      console.error("[MediaService] Failed to sync participants:", error);
      return [];
    }
  }

  /**
   * Check if media server is healthy
   * Uses circuit breaker for fault tolerance
   */
  async healthCheck(): Promise<MediaServerHealth> {
    try {
      const result = await this.withCircuitBreaker(
        this.circuitName,
        async () => {
          const response = await fetch(`${MEDIA_SERVER_HTTP_URL}/health`, {
            method: "GET",
            signal: AbortSignal.timeout(5000),
          });

          if (!response.ok) {
            throw new Error(`Health check failed: ${response.status}`);
          }

          return response.json() as Promise<MediaServerHealth>;
        },
        thirdPartyCircuitConfig
      );

      return {
        ...result,
        healthy: true,
      };
    } catch (error) {
      console.error("[MediaService] Health check failed:", error);
      return { healthy: false };
    }
  }

  /**
   * Get overall media server statistics
   */
  async getServiceStats(): Promise<MediaServiceStats | null> {
    try {
      return await this.cached(
        "media:service:stats",
        async () => {
          const response = await this.withCircuitBreaker(
            this.circuitName,
            async () => {
              const res = await fetch(`${MEDIA_SERVER_HTTP_URL}/api/stats`, {
                method: "GET",
                signal: AbortSignal.timeout(5000),
              });

              if (!res.ok) {
                throw new Error(`Failed to get stats: ${res.status}`);
              }

              return res.json() as Promise<MediaServiceStats>;
            },
            thirdPartyCircuitConfig
          );
          return response;
        },
        30 // Cache for 30 seconds
      );
    } catch (error) {
      console.error("[MediaService] Failed to get service stats:", error);
      return null;
    }
  }

  /**
   * Get statistics for a specific room
   * @param roomId - Room ID to get stats for
   */
  async getRoomStats(roomId: string): Promise<RoomStats | null> {
    try {
      return await this.cached(
        `media:room:${roomId}:stats`,
        async () => {
          const response = await this.withCircuitBreaker(
            this.circuitName,
            async () => {
              // Use internal endpoint with API key for service-to-service calls
              const headers: Record<string, string> = {};
              if (MEDIA_SERVER_API_KEY) {
                headers["X-API-Key"] = MEDIA_SERVER_API_KEY;
              }

              const res = await fetch(
                `${MEDIA_SERVER_HTTP_URL}/internal/rooms/${encodeURIComponent(roomId)}/stats`,
                {
                  method: "GET",
                  headers,
                  signal: AbortSignal.timeout(5000),
                }
              );

              if (!res.ok) {
                if (res.status === 404) return null;
                throw new Error(`Failed to get room stats: ${res.status}`);
              }

              return res.json() as Promise<RoomStats>;
            },
            thirdPartyCircuitConfig
          );
          return response;
        },
        10 // Cache for 10 seconds (room stats change frequently)
      );
    } catch (error) {
      console.error("[MediaService] Failed to get room stats:", error);
      return null;
    }
  }

  /**
   * Get participants in a room
   * Uses cache with 30s TTL for performance
   */
  async getRoomParticipants(roomId: string): Promise<ParticipantStats[]> {
    try {
      // Use cached method with shorter TTL (30s) since participants change frequently
      return await this.cached(
        `media:room:${roomId}:participants`,
        async () => {
          const response = await this.withCircuitBreaker(
            this.circuitName,
            async () => {
              // Use internal endpoint with API key for service-to-service calls
              const headers: Record<string, string> = {};
              if (MEDIA_SERVER_API_KEY) {
                headers["X-API-Key"] = MEDIA_SERVER_API_KEY;
                headers["X-Internal-API-Key"] = MEDIA_SERVER_API_KEY;
              }

              const res = await fetch(
                `${MEDIA_SERVER_HTTP_URL}/internal/rooms/${encodeURIComponent(roomId)}/participants`,
                {
                  method: "GET",
                  headers,
                  signal: AbortSignal.timeout(5000),
                }
              );

              if (!res.ok) {
                if (res.status === 404) return [];
                throw new Error(`Failed to get participants: ${res.status}`);
              }

              // Response format: { room_id, participants: [...] }
              const data = await res.json() as { room_id: string; participants: ParticipantStats[] };
              return data.participants || [];
            },
            thirdPartyCircuitConfig
          );
          return response;
        },
        30 // 30 second cache for participant list
      );
    } catch (error) {
      console.error("[MediaService] Failed to get room participants:", error);
      return [];
    }
  }

  /**
   * Get the WebSocket URL for signaling
   * Clients connect directly to Shonen-Media for WebRTC
   *
   * @param userId - User ID for the connection
   * @param roomId - Room ID to join
   * @returns WebSocket URL with authentication params
   */
  getSignalingUrl(userId: string, roomId: string): string {
    // Shonen-Media expects user_id and room_id as query params
    return `${MEDIA_SERVER_WS_URL}?user_id=${encodeURIComponent(userId)}&room_id=${encodeURIComponent(roomId)}`;
  }

  /**
   * Get the base WebSocket URL (without params)
   * Used by frontend to construct the full URL
   */
  getBaseSignalingUrl(): string {
    return MEDIA_SERVER_WS_URL;
  }

  // ============ Recording Management ============

  /**
   * Request room recording to start
   * Sends command to Shonen-Media to begin recording
   *
   * @param roomId - Room ID to record
   * @param userId - User initiating the recording
   * @returns Recording ID or null if failed
   */
  async startRecording(roomId: string, userId: string): Promise<{ recordingId: string } | null> {
    // Check feature flag
    const enabled = await this.isFeatureEnabled("call-recording", { userId });
    if (!enabled) {
      throw ServiceError.forbidden("Recording feature is not enabled");
    }

    // Check if already recording
    const localRoom = this.activeRooms.get(roomId);
    if (localRoom?.recordingId) {
      console.log(`[MediaService] Room ${roomId} is already recording`);
      return { recordingId: localRoom.recordingId };
    }

    try {
      const response = await this.withCircuitBreaker(
        this.circuitName,
        async () => {
          const res = await fetch(
            `${MEDIA_SERVER_HTTP_URL}/api/rooms/${encodeURIComponent(roomId)}/recording/start`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ initiated_by: userId }),
              signal: AbortSignal.timeout(10000),
            }
          );

          if (!res.ok) {
            throw new Error(`Failed to start recording: ${res.status}`);
          }

          return res.json() as Promise<{ recording_id: string }>;
        },
        thirdPartyCircuitConfig
      );

      // Track recording ID locally
      if (localRoom) {
        localRoom.recordingId = response.recording_id;
      } else {
        this.activeRooms.set(roomId, { recordingId: response.recording_id, createdAt: new Date() });
      }

      // Emit event for tracking
      await this.events.recordingStarted({
        recordingId: response.recording_id,
        callId: roomId,
        recorderId: userId,
      }, { userId });

      // Invalidate room stats cache
      await this.invalidate(`media:room:${roomId}:stats`);

      console.log(`[MediaService] Recording ${response.recording_id} started for room ${roomId}`);

      return { recordingId: response.recording_id };
    } catch (error) {
      console.error("[MediaService] Failed to start recording:", error);
      return null;
    }
  }

  /**
   * Request room recording to stop
   *
   * @param roomId - Room ID
   * @param userId - User stopping the recording
   * @returns True if successful
   */
  async stopRecording(roomId: string, userId: string): Promise<boolean> {
    const localRoom = this.activeRooms.get(roomId);
    const recordingId = localRoom?.recordingId;

    try {
      await this.withCircuitBreaker(
        this.circuitName,
        async () => {
          const res = await fetch(
            `${MEDIA_SERVER_HTTP_URL}/api/rooms/${encodeURIComponent(roomId)}/recording/stop`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ initiated_by: userId, recording_id: recordingId }),
              signal: AbortSignal.timeout(10000),
            }
          );

          if (!res.ok) {
            throw new Error(`Failed to stop recording: ${res.status}`);
          }

          return res.json();
        },
        thirdPartyCircuitConfig
      );

      // Clear recording ID locally
      if (localRoom) {
        delete localRoom.recordingId;
      }

      // Emit event for tracking
      await this.events.recordingStopped({
        recordingId: recordingId || "",
        callId: roomId,
      }, { userId });

      // Invalidate room stats cache
      await this.invalidate(`media:room:${roomId}:stats`);

      console.log(`[MediaService] Recording stopped for room ${roomId}`);

      return true;
    } catch (error) {
      console.error("[MediaService] Failed to stop recording:", error);
      return false;
    }
  }

  /**
   * Check if room is currently recording
   *
   * @param roomId - Room ID
   * @returns True if recording
   */
  async isRecording(roomId: string): Promise<boolean> {
    const localRoom = this.activeRooms.get(roomId);
    if (localRoom?.recordingId) return true;

    const stats = await this.getRoomStats(roomId);
    return stats?.isRecording || false;
  }

  /**
   * Get current recording ID for a room
   *
   * @param roomId - Room ID
   * @returns Recording ID or null
   */
  getRecordingId(roomId: string): string | undefined {
    return this.activeRooms.get(roomId)?.recordingId;
  }

  // ============ Transcription Integration ============

  /**
   * Request transcription for a call's audio
   * Coordinates with Shonen-AI service via Shonen-Media
   *
   * @param roomId - Room/Call ID
   * @returns Transcription result
   */
  async requestTranscription(roomId: string): Promise<TranscriptionResult | null> {
    try {
      const response = await this.withCircuitBreaker(
        this.circuitName,
        async () => {
          const res = await fetch(
            `${MEDIA_SERVER_HTTP_URL}/api/rooms/${encodeURIComponent(roomId)}/transcribe`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: AbortSignal.timeout(60000), // 60s timeout for transcription
            }
          );

          if (!res.ok) {
            throw new Error(`Failed to request transcription: ${res.status}`);
          }

          return res.json() as Promise<{
            call_id: string;
            transcript: Array<{ speaker: string; text: string; timestamp: number }>;
          }>;
        },
        thirdPartyCircuitConfig
      );

      console.log(`[MediaService] Transcription received for room ${roomId}`);

      return {
        callId: response.call_id,
        transcript: response.transcript,
      };
    } catch (error) {
      console.error("[MediaService] Failed to request transcription:", error);
      return null;
    }
  }

  /**
   * Get cached transcription for a room if available
   *
   * @param roomId - Room ID
   * @returns Cached transcription or null
   */
  async getCachedTranscription(roomId: string): Promise<TranscriptionResult | null> {
    return this.getFromCache<TranscriptionResult>(`media:transcription:${roomId}`);
  }

  /**
   * Cache a transcription result
   *
   * @param roomId - Room ID
   * @param transcription - Transcription to cache
   */
  async cacheTranscription(roomId: string, transcription: TranscriptionResult): Promise<void> {
    await this.setCache(`media:transcription:${roomId}`, transcription, 86400); // 24 hours
  }

  /**
   * Kick a participant from a room (admin action)
   */
  async kickParticipant(
    roomId: string,
    participantId: string,
    adminUserId: string
  ): Promise<boolean> {
    try {
      await this.withCircuitBreaker(
        this.circuitName,
        async () => {
          const res = await fetch(
            `${MEDIA_SERVER_HTTP_URL}/api/rooms/${encodeURIComponent(roomId)}/participants/${encodeURIComponent(participantId)}/kick`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ kicked_by: adminUserId }),
              signal: AbortSignal.timeout(5000),
            }
          );

          if (!res.ok) {
            throw new Error(`Failed to kick participant: ${res.status}`);
          }

          return true;
        },
        thirdPartyCircuitConfig
      );

      return true;
    } catch (error) {
      console.error("[MediaService] Failed to kick participant:", error);
      return false;
    }
  }

  /**
   * Force-close a room (admin action)
   */
  async closeRoom(roomId: string, adminUserId: string): Promise<boolean> {
    try {
      await this.withCircuitBreaker(
        this.circuitName,
        async () => {
          const res = await fetch(
            `${MEDIA_SERVER_HTTP_URL}/api/rooms/${encodeURIComponent(roomId)}/close`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ closed_by: adminUserId }),
              signal: AbortSignal.timeout(5000),
            }
          );

          if (!res.ok) {
            throw new Error(`Failed to close room: ${res.status}`);
          }

          return true;
        },
        thirdPartyCircuitConfig
      );

      // Invalidate all caches for this room
      await this.invalidatePattern(`media:room:${roomId}:*`);

      // Clean up local tracking to prevent memory leak
      this.activeRooms.delete(roomId);

      return true;
    } catch (error) {
      console.error("[MediaService] Failed to close room:", error);
      return false;
    }
  }

  /**
   * Clean up stale rooms from local tracking
   * Call periodically to prevent memory leaks
   *
   * @param maxAgeMs - Maximum age of rooms to keep (default 24 hours)
   * @returns Number of rooms cleaned up
   */
  async cleanupStaleRooms(maxAgeMs = 86400000): Promise<number> {
    const now = Date.now();
    let cleaned = 0;
    const roomsToCheck: string[] = [];

    // Collect rooms to check first to avoid modification during iteration
    for (const [roomId, room] of this.activeRooms.entries()) {
      if (now - room.createdAt.getTime() > maxAgeMs) {
        roomsToCheck.push(roomId);
      }
    }

    // Check each room and remove if no longer active on media server
    for (const roomId of roomsToCheck) {
      try {
        const stats = await this.getRoomStats(roomId);
        if (!stats || stats.participantCount === 0) {
          this.activeRooms.delete(roomId);
          cleaned++;
        }
      } catch {
        // Room doesn't exist on media server, clean up local reference
        this.activeRooms.delete(roomId);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      console.log(`[MediaService] Cleaned up ${cleaned} stale rooms from local tracking`);
    }

    return cleaned;
  }

  /**
   * Get count of locally tracked active rooms
   */
  getActiveRoomsCount(): number {
    return this.activeRooms.size;
  }
}

// Singleton instance
let mediaServiceInstance: MediaService | null = null;
let natsSubscriptionsInitialized = false;
// Store subscription unsubscribe handlers for cleanup
const natsSubscriptionHandlers: Array<{ unsubscribe: () => void }> = [];

/**
 * Get the media service singleton
 */
export function getMediaService(): MediaService {
  if (!mediaServiceInstance) {
    mediaServiceInstance = new MediaService();
  }
  return mediaServiceInstance;
}

/**
 * Initialize NATS subscriptions for Shonen-Media events
 * Call this at application startup after NATS is connected
 */
export async function initializeMediaEventSubscriptions(): Promise<void> {
  if (natsSubscriptionsInitialized) {
    console.log("[MediaService] NATS subscriptions already initialized");
    return;
  }

  const service = getMediaService();

  try {
    const nats = getNats();

    // Subscribe to participant connected events from media server
    const unsub1 = await nats.subscribe("surf.media.participant.connected", async (msg: string) => {
      try {
        const data = JSON.parse(msg) as {
          payload: { roomId: string; userId: string; displayName?: string };
        };
        const { roomId, userId, displayName } = data.payload;
        await service.recordParticipantJoined(roomId, userId, displayName);
      } catch (error) {
        console.error("[MediaService] Error handling participant connected:", error);
      }
    });
    natsSubscriptionHandlers.push(unsub1);

    // Subscribe to participant disconnected events from media server
    const unsub2 = await nats.subscribe("surf.media.participant.disconnected", async (msg: string) => {
      try {
        const data = JSON.parse(msg) as {
          payload: { roomId: string; userId: string };
        };
        const { roomId, userId } = data.payload;
        await service.recordParticipantLeft(roomId, userId);
      } catch (error) {
        console.error("[MediaService] Error handling participant disconnected:", error);
      }
    });
    natsSubscriptionHandlers.push(unsub2);

    // Subscribe to recording chunk events (for processing/storage)
    const unsub3 = await nats.subscribe("surf.media.recording.chunk", async (msg: string) => {
      try {
        const data = JSON.parse(msg) as {
          payload: { roomId: string; recordingId: string; chunkIndex: number; data: string };
        };
        console.log(`[MediaService] Recording chunk ${data.payload.chunkIndex} for ${data.payload.roomId}`);
        // Recording chunks are typically handled by a separate recording service
        // This subscription is for monitoring/logging purposes
      } catch (error) {
        console.error("[MediaService] Error handling recording chunk:", error);
      }
    });
    natsSubscriptionHandlers.push(unsub3);

    // Subscribe to transcription ready events
    const unsub4 = await nats.subscribe("surf.media.transcription.ready", async (msg: string) => {
      try {
        const data = JSON.parse(msg) as {
          payload: { roomId: string; transcript: Array<{ speaker: string; text: string; timestamp: number }> };
        };
        const { roomId, transcript } = data.payload;

        // Cache the transcription
        await service.cacheTranscription(roomId, { callId: roomId, transcript });

        console.log(`[MediaService] Transcription ready for room ${roomId}`);
      } catch (error) {
        console.error("[MediaService] Error handling transcription ready:", error);
      }
    });
    natsSubscriptionHandlers.push(unsub4);

    // Subscribe to quality change events
    const unsub5 = await nats.subscribe("surf.media.quality.changed", async (msg: string) => {
      try {
        const data = JSON.parse(msg) as {
          payload: { roomId: string; userId: string; quality: string };
        };
        console.log(`[MediaService] Quality changed for ${data.payload.userId}: ${data.payload.quality}`);
        // Quality changes can be used for monitoring/alerting
      } catch (error) {
        console.error("[MediaService] Error handling quality changed:", error);
      }
    });
    natsSubscriptionHandlers.push(unsub5);

    natsSubscriptionsInitialized = true;
    console.log("[MediaService] NATS subscriptions initialized successfully");
  } catch (error) {
    console.error("[MediaService] Failed to initialize NATS subscriptions:", error);
    // Don't throw - service should work without NATS subscriptions
  }
}

/**
 * Clean up NATS subscriptions
 * Call this during graceful shutdown
 */
export function cleanupMediaEventSubscriptions(): void {
  for (const handler of natsSubscriptionHandlers) {
    try {
      handler.unsubscribe();
    } catch (error) {
      console.error("[MediaService] Error unsubscribing:", error);
    }
  }
  natsSubscriptionHandlers.length = 0;
  natsSubscriptionsInitialized = false;
  console.log("[MediaService] NATS subscriptions cleaned up");
}

// Export singleton for backwards compatibility
export const mediaService = getMediaService();
