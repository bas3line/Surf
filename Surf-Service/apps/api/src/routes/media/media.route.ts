import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { mediaService } from "../../services/media/media.service.js";
import { ServiceError } from "../../services/base.service.js";

const mediaRoutes = new Hono<{ Variables: ReqVariables }>();

// ============ Health & Stats Endpoints ============

/**
 * GET /health - Check media server health
 * Limited info for unauthenticated requests to prevent info disclosure
 */
mediaRoutes.get("/health", async (c) => {
  try {
    const health = await mediaService.healthCheck();
    const user = c.get("user");

    // For authenticated users, return full health info
    if (user?.id) {
      return c.json({
        status: health.healthy ? "healthy" : "unhealthy",
        message: health.healthy
          ? "Media server is running"
          : "Media server is unavailable",
        version: health.version,
        uptime: health.uptime,
        activeRooms: health.activeRooms,
        activeParticipants: health.activeParticipants,
      });
    }

    // For unauthenticated requests, return minimal info
    return c.json({
      status: health.healthy ? "healthy" : "unhealthy",
    });
  } catch (error) {
    console.error("[GET /media/health] Error:", error);
    return c.json({ status: "unhealthy" }, 500);
  }
});

/**
 * GET /stats - Get media server statistics
 */
mediaRoutes.get("/stats", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const stats = await mediaService.getServiceStats();
    return c.json(stats);
  } catch (error) {
    console.error("[GET /media/stats] Error:", error);
    return c.json({ message: "Failed to get statistics" }, 500);
  }
});

// ============ Room Management Endpoints ============

/**
 * GET /rooms/:roomId - Get room state
 */
mediaRoutes.get("/rooms/:roomId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const roomState = await mediaService.getRoomState(roomId);
    if (!roomState) {
      return c.json({ message: "Room not found" }, 404);
    }
    return c.json(roomState);
  } catch (error) {
    console.error("[GET /media/rooms/:roomId] Error:", error);
    return c.json({ message: "Failed to get room state" }, 500);
  }
});

/**
 * GET /rooms/:roomId/stats - Get room statistics
 */
mediaRoutes.get("/rooms/:roomId/stats", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const stats = await mediaService.getRoomStats(roomId);
    if (!stats) {
      return c.json({ message: "Room not found" }, 404);
    }
    return c.json(stats);
  } catch (error) {
    console.error("[GET /media/rooms/:roomId/stats] Error:", error);
    return c.json({ message: "Failed to get room statistics" }, 500);
  }
});

/**
 * GET /rooms/:roomId/participants - Get room participants
 */
mediaRoutes.get("/rooms/:roomId/participants", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const participants = await mediaService.getRoomParticipants(roomId);
    return c.json({ participants });
  } catch (error) {
    console.error("[GET /media/rooms/:roomId/participants] Error:", error);
    return c.json({ message: "Failed to get participants" }, 500);
  }
});

/**
 * POST /rooms/:roomId/sync - Sync participants with media server
 */
mediaRoutes.post("/rooms/:roomId/sync", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const participants = await mediaService.syncParticipants(roomId);
    return c.json({ participants, synced: true });
  } catch (error) {
    console.error("[POST /media/rooms/:roomId/sync] Error:", error);
    return c.json({ message: "Failed to sync participants" }, 500);
  }
});

// ============ Signaling Endpoints ============

/**
 * GET /signaling-url - Get WebSocket URL for signaling (legacy)
 */
mediaRoutes.get("/signaling-url", async (c) => {
  try {
    const url = mediaService.getBaseSignalingUrl();
    return c.json({ url });
  } catch (error) {
    console.error("[GET /media/signaling-url] Error:", error);
    return c.json({ message: "Failed to get signaling URL" }, 500);
  }
});

/**
 * GET /rooms/:roomId/signaling - Get signaling URL for specific room
 */
mediaRoutes.get("/rooms/:roomId/signaling", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const url = mediaService.getSignalingUrl(user.id, roomId);
    return c.json({ url, roomId, userId: user.id });
  } catch (error) {
    console.error("[GET /media/rooms/:roomId/signaling] Error:", error);
    return c.json({ message: "Failed to get signaling URL" }, 500);
  }
});

// ============ Recording Endpoints ============

const startRecordingSchema = z.object({});

/**
 * POST /rooms/:roomId/recording/start - Start recording
 */
mediaRoutes.post(
  "/rooms/:roomId/recording/start",
  zValidator("json", startRecordingSchema),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ message: "Unauthorized" }, 401);
    }

    const roomId = c.req.param("roomId");
    if (!roomId) {
      return c.json({ message: "Room ID is required" }, 400);
    }

    try {
      const result = await mediaService.startRecording(roomId, user.id);
      if (!result) {
        return c.json({ message: "Failed to start recording" }, 500);
      }
      return c.json(result);
    } catch (error) {
      console.error("[POST /media/rooms/:roomId/recording/start] Error:", error);
      if (error instanceof Error && "code" in error && error.code === "FORBIDDEN") {
        return c.json({ message: error.message }, 403);
      }
      return c.json({ message: "Failed to start recording" }, 500);
    }
  }
);

/**
 * POST /rooms/:roomId/recording/stop - Stop recording
 */
mediaRoutes.post("/rooms/:roomId/recording/stop", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const success = await mediaService.stopRecording(roomId, user.id);
    if (!success) {
      return c.json({ message: "Failed to stop recording" }, 500);
    }
    return c.json({ success: true });
  } catch (error) {
    console.error("[POST /media/rooms/:roomId/recording/stop] Error:", error);
    return c.json({ message: "Failed to stop recording" }, 500);
  }
});

/**
 * GET /rooms/:roomId/recording/status - Get recording status
 */
mediaRoutes.get("/rooms/:roomId/recording/status", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const isRecording = await mediaService.isRecording(roomId);
    const recordingId = mediaService.getRecordingId(roomId);
    return c.json({ isRecording, recordingId });
  } catch (error) {
    console.error("[GET /media/rooms/:roomId/recording/status] Error:", error);
    return c.json({ message: "Failed to get recording status" }, 500);
  }
});

// ============ Transcription Endpoints ============

/**
 * POST /rooms/:roomId/transcribe - Request transcription
 */
mediaRoutes.post("/rooms/:roomId/transcribe", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const transcription = await mediaService.requestTranscription(roomId);
    if (!transcription) {
      return c.json({ message: "Failed to generate transcription" }, 500);
    }
    return c.json(transcription);
  } catch (error) {
    console.error("[POST /media/rooms/:roomId/transcribe] Error:", error);
    return c.json({ message: "Failed to generate transcription" }, 500);
  }
});

/**
 * GET /rooms/:roomId/transcription - Get cached transcription
 */
mediaRoutes.get("/rooms/:roomId/transcription", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const transcription = await mediaService.getCachedTranscription(roomId);
    if (!transcription) {
      return c.json({ message: "No transcription available" }, 404);
    }
    return c.json(transcription);
  } catch (error) {
    console.error("[GET /media/rooms/:roomId/transcription] Error:", error);
    return c.json({ message: "Failed to get transcription" }, 500);
  }
});

// ============ Admin Endpoints ============

/**
 * POST /rooms/:roomId/kick/:participantId - Kick a participant (admin)
 */
mediaRoutes.post("/rooms/:roomId/kick/:participantId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  const participantId = c.req.param("participantId");

  if (!roomId || !participantId) {
    return c.json({ message: "Room ID and Participant ID are required" }, 400);
  }

  try {
    const success = await mediaService.kickParticipant(roomId, participantId, user.id);
    if (!success) {
      return c.json({ message: "Failed to kick participant" }, 500);
    }
    return c.json({ success: true });
  } catch (error) {
    console.error("[POST /media/rooms/:roomId/kick/:participantId] Error:", error);
    return c.json({ message: "Failed to kick participant" }, 500);
  }
});

/**
 * POST /rooms/:roomId/close - Force close a room (admin)
 */
mediaRoutes.post("/rooms/:roomId/close", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const success = await mediaService.closeRoom(roomId, user.id);
    if (!success) {
      return c.json({ message: "Failed to close room" }, 500);
    }
    return c.json({ success: true });
  } catch (error) {
    console.error("[POST /media/rooms/:roomId/close] Error:", error);
    return c.json({ message: "Failed to close room" }, 500);
  }
});

// Legacy endpoint aliases for backwards compatibility
mediaRoutes.get("/stats/:roomId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  const roomId = c.req.param("roomId");
  if (!roomId) {
    return c.json({ message: "Room ID is required" }, 400);
  }

  try {
    const stats = await mediaService.getRoomStats(roomId);
    if (!stats) {
      return c.json({ message: "Room not found" }, 404);
    }
    return c.json(stats);
  } catch (error) {
    console.error("[GET /media/stats/:roomId] Error:", error);
    return c.json({ message: "Failed to get room statistics" }, 500);
  }
});

export default mediaRoutes;
