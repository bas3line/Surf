import { Hono } from "hono";
import { z } from "zod";
import { timingSafeEqual } from "crypto";
import type { ReqVariables } from "../../index.js";
import { recordingService } from "../../services/recording/recording.service.js";

/**
 * Constant-time string comparison to prevent timing attacks
 */
function secureCompare(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const maxLength = Math.max(a.length, b.length);
  const aPadded = a.padEnd(maxLength, "\0");
  const bPadded = b.padEnd(maxLength, "\0");
  try {
    return timingSafeEqual(Buffer.from(aPadded), Buffer.from(bPadded)) && a.length === b.length;
  } catch {
    return false;
  }
}

// Allowed MIME types for recording uploads
const ALLOWED_VIDEO_MIME_TYPES = new Set([
  "video/webm",
  "video/mp4",
  "video/x-matroska",
  "video/quicktime",
]);

// Allowed MIME types for thumbnail uploads
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const recordingRoutes = new Hono<{ Variables: ReqVariables }>();

const updateRecordingSchema = z.object({
  status: z.enum(["processing", "completed", "failed"]).optional(),
  fileName: z.string().optional(),
  fileSize: z.number().optional(),
  duration: z.number().optional(),
  storageUrl: z.string().optional(),
});

const stopRecordingSchema = z.object({
  fileName: z.string().optional(),
  fileSize: z.number().optional(),
  duration: z.number().optional(),
  storageUrl: z.string().optional(),
});

const confirmUploadSchema = z.object({
  key: z.string(),
  fileSize: z.number(),
  duration: z.number().optional(),
});

/**
 * POST /start/:callId - Start recording a call
 */
recordingRoutes.post("/start/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await recordingService.startRecording(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("[POST /recording/start/:callId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to start recording";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 400;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /stop/:callId - Stop recording a call
 */
recordingRoutes.post("/stop/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const body = await c.req.json().catch(() => ({}));
    const parse = stopRecordingSchema.safeParse(body);
    const recordingData = parse.success ? parse.data : {};

    const result = await recordingService.stopRecording(callId, user.id, recordingData);
    return c.json(result);
  } catch (error) {
    console.error("[POST /recording/stop/:callId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to stop recording";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 400;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * PATCH /:id - Update recording info
 */
recordingRoutes.patch("/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordingId = c.req.param("id");
    if (!recordingId) {
      return c.json({ error: "Recording ID is required" }, 400);
    }

    const body = await c.req.json();
    const parse = updateRecordingSchema.safeParse(body);
    if (!parse.success) {
      return c.json({ error: parse.error.issues[0]?.message || "Invalid input" }, 400);
    }

    const result = await recordingService.updateRecording(recordingId, user.id, parse.data);
    return c.json(result);
  } catch (error) {
    console.error("[PATCH /recording/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to update recording";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 400;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /call/:callId - Get recordings for a call
 */
recordingRoutes.get("/call/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const recordings = await recordingService.getCallRecordings(callId, user.id);
    return c.json({ recordings });
  } catch (error) {
    console.error("[GET /recording/call/:callId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get recordings";
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /my - Get user's recordings
 */
recordingRoutes.get("/my", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordings = await recordingService.getUserRecordings(user.id);
    return c.json({ recordings });
  } catch (error) {
    console.error("[GET /recording/my] Error:", error);
    return c.json({ error: "Failed to get recordings" }, 500);
  }
});

/**
 * GET /status/:callId - Get recording status for a call
 */
recordingRoutes.get("/status/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const status = await recordingService.getRecordingStatus(callId, user.id);
    return c.json(status);
  } catch (error) {
    console.error("[GET /recording/status/:callId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get recording status";
    const statusCode = message.includes("not found") ? 404 : message.includes("Access denied") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * DELETE /:id - Delete a recording
 */
recordingRoutes.delete("/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordingId = c.req.param("id");
    if (!recordingId) {
      return c.json({ error: "Recording ID is required" }, 400);
    }

    const result = await recordingService.deleteRecording(recordingId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("[DELETE /recording/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to delete recording";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /upload/:id - Upload recording file directly
 */
recordingRoutes.post("/upload/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordingId = c.req.param("id");
    if (!recordingId) {
      return c.json({ error: "Recording ID is required" }, 400);
    }

    const formData = await c.req.formData();
    const file = formData.get("file") as File | null;
    const duration = formData.get("duration");

    if (!file) {
      return c.json({ error: "File is required" }, 400);
    }

    // Check file size (max 500MB)
    if (file.size > 500 * 1024 * 1024) {
      return c.json({ error: "File too large (max 500MB)" }, 400);
    }

    // Validate MIME type
    const mimeType = file.type || "video/webm";
    if (!ALLOWED_VIDEO_MIME_TYPES.has(mimeType)) {
      return c.json({
        error: `Invalid file type. Allowed types: ${[...ALLOWED_VIDEO_MIME_TYPES].join(", ")}`
      }, 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await recordingService.uploadRecording(
      recordingId,
      user.id,
      buffer,
      file.name,
      mimeType,
      duration ? parseInt(duration as string, 10) : undefined
    );

    return c.json(result);
  } catch (error) {
    console.error("[POST /recording/upload/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to upload recording";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /upload-url/:id - Get presigned URL for direct upload
 */
recordingRoutes.get("/upload-url/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordingId = c.req.param("id");
    if (!recordingId) {
      return c.json({ error: "Recording ID is required" }, 400);
    }

    const contentType = c.req.query("contentType") || "video/webm";
    const result = await recordingService.getUploadUrl(recordingId, user.id, contentType);
    return c.json(result);
  } catch (error) {
    console.error("[GET /recording/upload-url/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get upload URL";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /confirm-upload/:id - Confirm upload completion
 */
recordingRoutes.post("/confirm-upload/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordingId = c.req.param("id");
    if (!recordingId) {
      return c.json({ error: "Recording ID is required" }, 400);
    }

    const body = await c.req.json();
    const parse = confirmUploadSchema.safeParse(body);
    if (!parse.success) {
      return c.json({ error: parse.error.issues[0]?.message || "Invalid input" }, 400);
    }

    const result = await recordingService.confirmUpload(
      recordingId,
      user.id,
      parse.data.key,
      parse.data.fileSize,
      parse.data.duration
    );
    return c.json(result);
  } catch (error) {
    console.error("[POST /recording/confirm-upload/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to confirm upload";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /stream/:id - Stream recording file for download
 */
recordingRoutes.get("/stream/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordingId = c.req.param("id");
    if (!recordingId) {
      return c.json({ error: "Recording ID is required" }, 400);
    }

    const { storageUrl, fileName } = await recordingService.getRecordingStream(recordingId, user.id);

    if (!storageUrl) {
      return c.json({ error: "Recording file not available" }, 404);
    }

    // Fetch the file from R2
    const response = await fetch(storageUrl);
    if (!response.ok) {
      throw new Error("Failed to fetch recording file");
    }

    // Stream the file to client with proper headers
    return new Response(response.body, {
      headers: {
        "Content-Type": "video/webm",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    console.error("[GET /recording/stream/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to stream recording";
    const statusCode = message.includes("not found") ? 404 : message.includes("Access denied") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /download/:id - Get download URL for a recording
 */
recordingRoutes.get("/download/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordingId = c.req.param("id");
    if (!recordingId) {
      return c.json({ error: "Recording ID is required" }, 400);
    }

    const result = await recordingService.getDownloadUrl(recordingId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("[GET /recording/download/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get download URL";
    const statusCode = message.includes("not found") ? 404 : message.includes("Access denied") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /thumbnail/:id - Upload thumbnail for recording
 */
recordingRoutes.post("/thumbnail/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordingId = c.req.param("id");
    if (!recordingId) {
      return c.json({ error: "Recording ID is required" }, 400);
    }

    const formData = await c.req.formData();
    const file = formData.get("thumbnail") as File | null;

    if (!file) {
      return c.json({ error: "Thumbnail file is required" }, 400);
    }

    // Check file size (max 2MB for thumbnail)
    if (file.size > 2 * 1024 * 1024) {
      return c.json({ error: "Thumbnail too large (max 2MB)" }, 400);
    }

    // Validate MIME type for thumbnail
    const mimeType = file.type || "image/png";
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return c.json({
        error: `Invalid thumbnail type. Allowed types: ${[...ALLOWED_IMAGE_MIME_TYPES].join(", ")}`
      }, 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await recordingService.uploadThumbnail(
      recordingId,
      user.id,
      buffer,
      mimeType
    );

    return c.json(result);
  } catch (error) {
    console.error("[POST /recording/thumbnail/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to upload thumbnail";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /cleanup - Clean up expired recordings (internal/cron)
 * Protected by admin API key - should only be called by cron jobs
 */
recordingRoutes.post("/cleanup", async (c) => {
  // Verify admin API key for internal endpoints
  const apiKey = c.req.header("X-Admin-API-Key") || c.req.header("Authorization")?.replace("Bearer ", "");
  const expectedKey = process.env.ADMIN_API_KEY;

  if (!expectedKey) {
    console.error("[POST /recording/cleanup] ADMIN_API_KEY not configured");
    return c.json({ error: "Service not configured" }, 500);
  }

  // Use constant-time comparison to prevent timing attacks
  if (!apiKey || !secureCompare(apiKey, expectedKey)) {
    return c.json({ error: "Unauthorized - admin API key required" }, 401);
  }

  try {
    const result = await recordingService.cleanupExpiredRecordings();
    return c.json(result);
  } catch (error) {
    console.error("[POST /recording/cleanup] Error:", error);
    return c.json({ error: "Failed to cleanup recordings" }, 500);
  }
});

export default recordingRoutes;
