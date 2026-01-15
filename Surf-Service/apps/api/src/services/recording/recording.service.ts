import {
  callRecordings,
  calls,
  callParticipants,
  user as userTable,
} from "@surf/db/schema";
import { eq, and, desc, lt } from "drizzle-orm";
import { FullService, ServiceError } from "../base.service";
// import { compressionService } from "../compression/compression.service"; // Available for post-processing

// Recording expiration: 7 days
const RECORDING_EXPIRATION_DAYS = 7;

// Rust media server URL for server-side recording
const MEDIA_SERVER_URL = process.env.MEDIA_SERVER_URL || "http://localhost:8090";

// Internal API key for service-to-service calls
// Must match INTERNAL_API_KEY in Surf-Media config
const INTERNAL_API_KEY = process.env.MEDIA_SERVER_API_KEY || process.env.INTERNAL_API_KEY || "";

/**
 * Recording Service
 * Manages call recordings via Rust media server with R2 storage
 * All recordings are handled server-side by the Rust media engine
 */
export class RecordingService extends FullService {
  /**
   * Start recording a call (triggers Rust media server)
   */
  async startRecording(callId: string, userId: string) {
    // Check if call exists and user is creator
    const callResult = await this.db
      .select({ creatorId: calls.creatorId, isRecording: calls.isRecording })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0) {
      throw ServiceError.notFound("Call", callId);
    }

    const call = callResult[0];
    if (!call) {
      throw ServiceError.notFound("Call", callId);
    }

    if (call.creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can start recording");
    }

    if (call.isRecording) {
      throw ServiceError.badRequest("Recording is already in progress");
    }

    // Create recording entry in database
    const [recording] = await this.db
      .insert(callRecordings)
      .values({
        callId,
        recorderId: userId,
        status: "recording",
        startedAt: new Date(),
      })
      .returning();

    if (!recording) {
      throw ServiceError.badRequest("Failed to create recording entry");
    }

    // Start server-side recording on Rust media server (using internal endpoint)
    const mediaServerResponse = await fetch(`${MEDIA_SERVER_URL}/internal/recording/${callId}/start`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": INTERNAL_API_KEY,
      },
      body: JSON.stringify({ recording_id: recording.id }),
    });

    if (!mediaServerResponse.ok) {
      // Rollback the recording entry
      await this.db.delete(callRecordings).where(eq(callRecordings.id, recording.id));
      
      let errorMessage = "Failed to start recording on media server";
      try {
        const errorData = await mediaServerResponse.json() as { error?: string; code?: string };
        if (errorData.error) {
          errorMessage = errorData.error;
          // Provide more user-friendly messages
          if (errorData.code === "ROOM_NOT_FOUND") {
            errorMessage = "No active participants in the call. Please ensure someone has joined before starting recording.";
          }
        }
      } catch {
        // If JSON parsing fails, use text
        const errorText = await mediaServerResponse.text().catch(() => "Unknown error");
        errorMessage = errorText || errorMessage;
      }
      
      throw ServiceError.badRequest(errorMessage);
    }

    console.log(`[RecordingService] Server-side recording started for room ${callId}`);

    // Update call recording status
    await this.db
      .update(calls)
      .set({ isRecording: true })
      .where(eq(calls.id, callId));

    // Emit recording started event
    await this.emit("surf.recording.started", {
      recordingId: recording.id,
      callId,
      recorderId: userId,
    }, { userId });

    // Invalidate recording status cache
    await this.invalidate(
      `recording:${callId}:status`,
      `call:${callId}:details`
    );

    return { success: true, recording };
  }

  /**
   * Stop recording a call (Rust media server uploads to R2)
   * Note: recordingData parameter is ignored - all data comes from Rust server
   */
  async stopRecording(callId: string, userId: string, _recordingData?: Record<string, unknown>) {
    // Check if call exists and user is creator
    const callResult = await this.db
      .select({ creatorId: calls.creatorId, isRecording: calls.isRecording })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0) {
      throw ServiceError.notFound("Call", callId);
    }

    const call = callResult[0];
    if (!call) {
      throw ServiceError.notFound("Call", callId);
    }

    if (call.creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can stop recording");
    }

    if (!call.isRecording) {
      throw ServiceError.badRequest("No recording in progress");
    }

    // Find active recording
    const [activeRecording] = await this.db
      .select()
      .from(callRecordings)
      .where(
        and(
          eq(callRecordings.callId, callId),
          eq(callRecordings.status, "recording")
        )
      )
      .limit(1);

    if (!activeRecording) {
      throw ServiceError.notFound("Active recording");
    }

    // Stop server-side recording on Rust media server (this uploads to R2) - using internal endpoint
    const mediaServerResponse = await fetch(`${MEDIA_SERVER_URL}/internal/recording/${callId}/stop`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": INTERNAL_API_KEY,
      },
    });

    if (!mediaServerResponse.ok) {
      let errorMessage = "Failed to stop recording on media server";
      try {
        const errorData = await mediaServerResponse.json() as { error?: string; code?: string };
        if (errorData.error) {
          errorMessage = errorData.error;
        }
      } catch {
        const errorText = await mediaServerResponse.text().catch(() => "Unknown error");
        errorMessage = errorText || errorMessage;
      }
      throw ServiceError.badRequest(errorMessage);
    }

    const serverResult = await mediaServerResponse.json() as {
      recording_id: string;
      room_id: string;
      duration_ms: number;
      total_bytes: number;
      participant_count: number;
      audio_packets: number;
      video_packets: number;
      output_path: string;
      r2_key?: string;
      r2_url?: string;
      storage_provider?: string;
    };

    console.log(`[RecordingService] Server-side recording stopped for room ${callId}:`, serverResult);
    
    // NOTE: Compression is handled by the Rust media server during upload
    // The Rust server uploads to Backblaze B2 (primary) or Cloudflare R2 (backup)
    // Post-processing compression can be added here if needed using compressionService

    // Calculate expiration date
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + RECORDING_EXPIRATION_DAYS);

    // Determine if recording actually has content
    // A recording is only "completed" if it has actual data (total_bytes > 0 or has audio/video packets)
    const hasContent = serverResult.total_bytes > 0 || 
                       serverResult.audio_packets > 0 || 
                       serverResult.video_packets > 0;
    const recordingStatus = (serverResult.r2_key && hasContent) ? "completed" : "failed";
    
    if (!hasContent) {
      console.warn(`[RecordingService] Recording ${activeRecording.id} has no content (0 bytes, 0 packets). Marking as failed. ` +
        `This usually means all participants had their cameras and microphones muted during the recording. ` +
        `Ensure at least one participant has their camera or microphone enabled for recording to capture content.`);
    }

    // Update recording with data from Rust server
    const [updatedRecording] = await this.db
      .update(callRecordings)
      .set({
        status: recordingStatus,
        endedAt: new Date(),
        fileSize: serverResult.total_bytes,
        duration: Math.floor(serverResult.duration_ms / 1000),
        storageUrl: serverResult.r2_url,
        storageKey: serverResult.r2_key,
        expiresAt: (serverResult.r2_key && hasContent) ? expiresAt : undefined,
      })
      .where(eq(callRecordings.id, activeRecording.id))
      .returning();

    // Update call recording status
    await this.db
      .update(calls)
      .set({ isRecording: false })
      .where(eq(calls.id, callId));

    // Invalidate recording status cache
    await this.invalidate(
      `recording:${callId}:status`,
      `call:${callId}:details`
    );

    // Emit recording stopped event
    await this.emit("surf.recording.stopped", {
      recordingId: activeRecording.id,
      callId,
      recorderId: userId,
      status: recordingStatus,
      r2Key: serverResult.r2_key,
    }, { userId });

    return { success: true, recording: updatedRecording };
  }

  /**
   * Get recordings for a call
   */
  async getCallRecordings(callId: string, userId: string) {
    // Check if call exists
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0) {
      throw ServiceError.notFound("Call", callId);
    }

    const call = callResult[0];
    if (!call) {
      throw ServiceError.notFound("Call", callId);
    }

    // Verify user has access (is creator or participant)
    const isCreator = call.creatorId === userId;
    if (!isCreator) {
      const participation = await this.db
        .select()
        .from(callParticipants)
        .where(
          and(
            eq(callParticipants.callId, callId),
            eq(callParticipants.userId, userId)
          )
        )
        .limit(1);

      if (participation.length === 0) {
        throw ServiceError.forbidden("Access denied: not a participant");
      }
    }

    const recordings = await this.db
      .select({
        id: callRecordings.id,
        callId: callRecordings.callId,
        recorderId: callRecordings.recorderId,
        recorderName: userTable.name,
        status: callRecordings.status,
        fileName: callRecordings.fileName,
        fileSize: callRecordings.fileSize,
        duration: callRecordings.duration,
        storageUrl: callRecordings.storageUrl,
        storageKey: callRecordings.storageKey,
        thumbnailUrl: callRecordings.thumbnailUrl,
        expiresAt: callRecordings.expiresAt,
        startedAt: callRecordings.startedAt,
        endedAt: callRecordings.endedAt,
      })
      .from(callRecordings)
      .innerJoin(userTable, eq(callRecordings.recorderId, userTable.id))
      .where(eq(callRecordings.callId, callId))
      .orderBy(desc(callRecordings.startedAt));

    return recordings;
  }

  /**
   * Get all recordings for a user
   * Cached for 5 minutes (recordings list doesn't change often)
   */
  async getUserRecordings(userId: string) {
    return await this.cached(
      `user:${userId}:recordings`,
      async () => {
        const recordings = await this.db
          .select({
            id: callRecordings.id,
            callId: callRecordings.callId,
            callName: calls.name,
            status: callRecordings.status,
            fileName: callRecordings.fileName,
            fileSize: callRecordings.fileSize,
            duration: callRecordings.duration,
            storageUrl: callRecordings.storageUrl,
            storageKey: callRecordings.storageKey,
            thumbnailUrl: callRecordings.thumbnailUrl,
            expiresAt: callRecordings.expiresAt,
            startedAt: callRecordings.startedAt,
            endedAt: callRecordings.endedAt,
          })
          .from(callRecordings)
          .innerJoin(calls, eq(callRecordings.callId, calls.id))
          .where(eq(callRecordings.recorderId, userId))
          .orderBy(desc(callRecordings.startedAt));

        return recordings;
      },
      300 // 5 minutes
    );
  }

  /**
   * Delete a recording
   */
  async deleteRecording(recordingId: string, userId: string) {
    const [recording] = await this.db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    if (!recording) {
      throw ServiceError.notFound("Recording", recordingId);
    }

    // Invalidate user's recordings cache
    await this.invalidate(`user:${userId}:recordings`);

    if (recording.recorderId !== userId) {
      throw ServiceError.forbidden("Only the recorder can delete the recording");
    }

    // Note: R2 cleanup is handled by the Rust media server or expiration
    // We just delete the database entry here

    await this.db
      .delete(callRecordings)
      .where(eq(callRecordings.id, recordingId));

    return { success: true };
  }

  /**
   * Get recording status for a call
   */
  /**
   * Get recording status for a call
   * Cached for 10 seconds (polled frequently)
   */
  async getRecordingStatus(callId: string, userId: string) {
    return await this.cached(
      `recording:${callId}:status`,
      async () => {
        const callResult = await this.db
          .select({ isRecording: calls.isRecording, creatorId: calls.creatorId })
          .from(calls)
          .where(eq(calls.id, callId))
          .limit(1);

        if (!callResult || callResult.length === 0) {
          throw ServiceError.notFound("Call", callId);
        }

        const call = callResult[0];
        if (!call) {
          throw ServiceError.notFound("Call", callId);
        }

        // Verify user has access (is creator or participant)
        const isCreator = call.creatorId === userId;
        if (!isCreator) {
          const participation = await this.db
            .select()
            .from(callParticipants)
            .where(
              and(
                eq(callParticipants.callId, callId),
                eq(callParticipants.userId, userId)
              )
            )
            .limit(1);

          if (participation.length === 0) {
            throw ServiceError.forbidden("Access denied: not a participant");
          }
        }

        const activeRecording = await this.db
          .select()
          .from(callRecordings)
          .where(
            and(
          eq(callRecordings.callId, callId),
          eq(callRecordings.status, "recording")
        )
      )
      .limit(1);

        return {
          isRecording: call.isRecording,
          activeRecording: activeRecording[0] || null,
        };
      },
      10 // 10 second cache (polled frequently)
    );
  }

  /**
   * Get download URL for a recording (via Rust media server presigned URL)
   */
  async getDownloadUrl(recordingId: string, userId: string) {
    const [recording] = await this.db
      .select({
        id: callRecordings.id,
        callId: callRecordings.callId,
        recorderId: callRecordings.recorderId,
        storageKey: callRecordings.storageKey,
        status: callRecordings.status,
      })
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    if (!recording) {
      throw ServiceError.notFound("Recording", recordingId);
    }

    if (recording.status !== "completed") {
      throw ServiceError.badRequest("Recording is not available for download");
    }

    // Check access - must be recorder or participant
    if (recording.recorderId !== userId) {
      const participation = await this.db
        .select()
        .from(callParticipants)
        .where(
          and(
            eq(callParticipants.callId, recording.callId),
            eq(callParticipants.userId, userId)
          )
        )
        .limit(1);

      if (participation.length === 0) {
        throw ServiceError.forbidden("Access denied");
      }
    }

    // Get presigned download URL from Rust media server (using internal endpoint)
    const mediaServerResponse = await fetch(
      `${MEDIA_SERVER_URL}/internal/recording/${recordingId}/download`,
      {
        method: "GET",
        headers: {
          "X-API-Key": INTERNAL_API_KEY,
        },
      }
    );

    if (!mediaServerResponse.ok) {
      const errorText = await mediaServerResponse.text();
      throw ServiceError.badRequest(`Failed to get download URL: ${errorText}`);
    }

    const result = await mediaServerResponse.json() as {
      recording_id: string;
      download_url: string;
      expires_in_secs: number;
    };

    return {
      url: result.download_url,
      expiresIn: result.expires_in_secs,
    };
  }

  /**
   * Update recording metadata
   */
  async updateRecording(
    recordingId: string,
    userId: string,
    data: {
      status?: "processing" | "completed" | "failed";
      fileName?: string;
      fileSize?: number;
      duration?: number;
      storageUrl?: string;
    }
  ) {
    const [recording] = await this.db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    if (!recording) {
      throw ServiceError.notFound("Recording", recordingId);
    }

    if (recording.recorderId !== userId) {
      throw ServiceError.forbidden("Only the recorder can update the recording");
    }

    const [updated] = await this.db
      .update(callRecordings)
      .set(data)
      .where(eq(callRecordings.id, recordingId))
      .returning();

    return { success: true, recording: updated };
  }

  /**
   * Upload recording file (deprecated - Rust server handles this now)
   * Kept for backwards compatibility
   */
  async uploadRecording(
    recordingId: string,
    userId: string,
    _buffer: Buffer,
    _fileName: string,
    _mimeType: string,
    _duration?: number
  ) {
    const [recording] = await this.db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    if (!recording) {
      throw ServiceError.notFound("Recording", recordingId);
    }

    if (recording.recorderId !== userId) {
      throw ServiceError.forbidden("Only the recorder can upload the recording");
    }

    // Recording uploads are now handled server-side by the Rust media engine
    throw ServiceError.badRequest(
      "Direct uploads are no longer supported. Recordings are captured server-side by the media engine."
    );
  }

  /**
   * Get upload URL (deprecated - Rust server handles uploads now)
   * Kept for backwards compatibility
   */
  async getUploadUrl(recordingId: string, userId: string, _contentType: string) {
    const [recording] = await this.db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    if (!recording) {
      throw ServiceError.notFound("Recording", recordingId);
    }

    if (recording.recorderId !== userId) {
      throw ServiceError.forbidden("Only the recorder can get upload URL");
    }

    // Recording uploads are now handled server-side by the Rust media engine
    throw ServiceError.badRequest(
      "Direct uploads are no longer supported. Recordings are captured server-side by the media engine."
    );
  }

  /**
   * Confirm upload (deprecated - Rust server handles uploads now)
   * Kept for backwards compatibility
   */
  async confirmUpload(
    recordingId: string,
    userId: string,
    _key: string,
    _fileSize: number,
    _duration?: number
  ) {
    const [recording] = await this.db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    if (!recording) {
      throw ServiceError.notFound("Recording", recordingId);
    }

    if (recording.recorderId !== userId) {
      throw ServiceError.forbidden("Only the recorder can confirm upload");
    }

    // Recording uploads are now handled server-side by the Rust media engine
    throw ServiceError.badRequest(
      "Direct uploads are no longer supported. Recordings are captured server-side by the media engine."
    );
  }

  /**
   * Get recording stream info for download
   */
  async getRecordingStream(recordingId: string, userId: string) {
    const [recording] = await this.db
      .select({
        id: callRecordings.id,
        callId: callRecordings.callId,
        recorderId: callRecordings.recorderId,
        storageUrl: callRecordings.storageUrl,
        storageKey: callRecordings.storageKey,
        fileName: callRecordings.fileName,
        status: callRecordings.status,
      })
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    if (!recording) {
      throw ServiceError.notFound("Recording", recordingId);
    }

    if (recording.status !== "completed") {
      throw ServiceError.badRequest("Recording is not available for download");
    }

    // Check access - must be recorder or participant
    if (recording.recorderId !== userId) {
      const participation = await this.db
        .select()
        .from(callParticipants)
        .where(
          and(
            eq(callParticipants.callId, recording.callId),
            eq(callParticipants.userId, userId)
          )
        )
        .limit(1);

      if (participation.length === 0) {
        throw ServiceError.forbidden("Access denied");
      }
    }

    // Get presigned URL from Rust media server for streaming (using internal endpoint)
    const mediaServerResponse = await fetch(
      `${MEDIA_SERVER_URL}/internal/recording/${recordingId}/download`,
      {
        method: "GET",
        headers: {
          "X-API-Key": INTERNAL_API_KEY,
        },
      }
    );

    if (!mediaServerResponse.ok) {
      const errorText = await mediaServerResponse.text();
      throw ServiceError.badRequest(`Failed to get stream URL: ${errorText}`);
    }

    const result = await mediaServerResponse.json() as {
      recording_id: string;
      download_url: string;
      expires_in_secs: number;
    };

    return {
      storageUrl: result.download_url,
      fileName: recording.fileName || `recording-${recordingId}.webm`,
    };
  }

  /**
   * Upload thumbnail for a recording
   */
  async uploadThumbnail(
    recordingId: string,
    userId: string,
    _buffer: Buffer,
    _mimeType: string
  ) {
    const [recording] = await this.db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    if (!recording) {
      throw ServiceError.notFound("Recording", recordingId);
    }

    if (recording.recorderId !== userId) {
      throw ServiceError.forbidden("Only the recorder can upload thumbnail");
    }

    // Thumbnails are not currently supported with server-side recording
    // This could be implemented in the future via the Rust media server
    throw ServiceError.badRequest(
      "Thumbnail uploads are not currently supported for server-side recordings"
    );
  }

  /**
   * Clean up expired recordings from database
   * (R2 files are deleted by expiration policy or manual cleanup)
   */
  async cleanupExpiredRecordings() {
    const now = new Date();

    // Find and delete expired recordings from database
    const expiredRecordings = await this.db
      .select({ id: callRecordings.id })
      .from(callRecordings)
      .where(lt(callRecordings.expiresAt, now));

    let deleted = 0;
    for (const recording of expiredRecordings) {
      await this.db.delete(callRecordings).where(eq(callRecordings.id, recording.id));
      deleted++;
    }

    console.log(`[RecordingService] Cleaned up ${deleted} expired recordings`);
    return { deleted };
  }
}

export const recordingService = new RecordingService();
