import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { aiNotesService } from "../../services/notes/ai-notes.service.js";

const aiNotesRoutes = new Hono<{ Variables: ReqVariables }>();

const actionItemSchema = z.object({
  task: z.string(),
  assignee: z.string().optional(),
  dueDate: z.string().optional(),
  priority: z.enum(["high", "medium", "low"]),
});

const topicSchema = z.object({
  name: z.string(),
  duration: z.number(),
  summary: z.string(),
});

const highlightSchema = z.object({
  type: z.enum(["decision", "announcement", "action", "insight", "question"]),
  title: z.string(),
  description: z.string(),
  importance: z.enum(["high", "medium", "low"]),
});

const createNoteSchema = z.object({
  callId: z.string().optional(),
  recordingId: z.string().optional(),
  title: z.string().min(1),
  summary: z.string().min(1),
  keyPoints: z.array(z.string()),
  actionItems: z.array(actionItemSchema),
  decisions: z.array(z.string()),
  nextSteps: z.array(z.string()),
  topics: z.array(topicSchema).optional(),
  highlights: z.array(highlightSchema).optional(),
  sentiment: z.enum(["positive", "neutral", "negative"]),
  participants: z.array(z.string()).optional(),
  meetingDate: z.string().datetime().optional(),
});

const updateNoteSchema = z.object({
  title: z.string().min(1).optional(),
  summary: z.string().min(1).optional(),
  keyPoints: z.array(z.string()).optional(),
  actionItems: z.array(actionItemSchema).optional(),
  decisions: z.array(z.string()).optional(),
  nextSteps: z.array(z.string()).optional(),
  topics: z.array(topicSchema).optional(),
  highlights: z.array(highlightSchema).optional(),
  sentiment: z.enum(["positive", "neutral", "negative"]).optional(),
  participants: z.array(z.string()).optional(),
  meetingDate: z.string().datetime().optional(),
});

/**
 * POST / - Create a new AI-generated note
 */
aiNotesRoutes.post("/", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const parse = createNoteSchema.safeParse(body);
    if (!parse.success) {
      return c.json({ error: parse.error.issues[0]?.message || "Invalid input" }, 400);
    }

    // Note: callId and recordingId are both optional
    // Notes can be created from pasted transcripts without a meeting/recording reference

    const note = await aiNotesService.createNote({
      userId: user.id,
      ...parse.data,
      meetingDate: parse.data.meetingDate ? new Date(parse.data.meetingDate) : undefined,
    });

    return c.json({ note });
  } catch (error) {
    console.error("[POST /ai-notes] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to create note";
    return c.json({ error: message }, 500);
  }
});

/**
 * GET / - Get all AI-generated notes for the current user
 */
aiNotesRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const notes = await aiNotesService.getUserNotes(user.id);
    return c.json({ notes });
  } catch (error) {
    console.error("[GET /ai-notes] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get notes";
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /call/:callId - Get note for a specific call (meeting)
 */
aiNotesRoutes.get("/call/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const note = await aiNotesService.getNoteByCallId(callId, user.id);
    if (!note) {
      return c.json({ error: "Note not found" }, 404);
    }

    return c.json({ note });
  } catch (error) {
    console.error("[GET /ai-notes/call/:callId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get note";
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /recording/:recordingId - Get note for a specific recording
 */
aiNotesRoutes.get("/recording/:recordingId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const recordingId = c.req.param("recordingId");
    if (!recordingId) {
      return c.json({ error: "Recording ID is required" }, 400);
    }

    const note = await aiNotesService.getNoteByRecordingId(recordingId, user.id);
    if (!note) {
      return c.json({ error: "Note not found" }, 404);
    }

    return c.json({ note });
  } catch (error) {
    console.error("[GET /ai-notes/recording/:recordingId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get note";
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /:noteId - Get a specific note by ID
 */
aiNotesRoutes.get("/:noteId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const noteId = c.req.param("noteId");
    if (!noteId) {
      return c.json({ error: "Note ID is required" }, 400);
    }

    const note = await aiNotesService.getNoteById(noteId, user.id);
    if (!note) {
      return c.json({ error: "Note not found" }, 404);
    }

    return c.json({ note });
  } catch (error) {
    console.error("[GET /ai-notes/:noteId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get note";
    return c.json({ error: message }, 500);
  }
});

/**
 * PATCH /:noteId - Update a note
 */
aiNotesRoutes.patch("/:noteId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const noteId = c.req.param("noteId");
    if (!noteId) {
      return c.json({ error: "Note ID is required" }, 400);
    }

    const body = await c.req.json();
    const parse = updateNoteSchema.safeParse(body);
    if (!parse.success) {
      return c.json({ error: parse.error.issues[0]?.message || "Invalid input" }, 400);
    }

    const note = await aiNotesService.updateNote(noteId, user.id, {
      ...parse.data,
      meetingDate: parse.data.meetingDate ? new Date(parse.data.meetingDate) : undefined,
    });

    if (!note) {
      return c.json({ error: "Note not found" }, 404);
    }

    return c.json({ note });
  } catch (error) {
    console.error("[PATCH /ai-notes/:noteId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to update note";
    return c.json({ error: message }, 500);
  }
});

/**
 * DELETE /:noteId - Delete a note
 */
aiNotesRoutes.delete("/:noteId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const noteId = c.req.param("noteId");
    if (!noteId) {
      return c.json({ error: "Note ID is required" }, 400);
    }

    const deleted = await aiNotesService.deleteNote(noteId, user.id);
    if (!deleted) {
      return c.json({ error: "Note not found" }, 404);
    }

    return c.json({ success: true, message: "Note deleted successfully" });
  } catch (error) {
    console.error("[DELETE /ai-notes/:noteId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to delete note";
    return c.json({ error: message }, 500);
  }
});

/**
 * POST /:noteId/share - Share a note with a user
 */
aiNotesRoutes.post("/:noteId/share", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const noteId = c.req.param("noteId");
    if (!noteId) {
      return c.json({ error: "Note ID is required" }, 400);
    }

    const body = await c.req.json();
    const { userId: shareWithUserId } = body;
    if (!shareWithUserId) {
      return c.json({ error: "User ID to share with is required" }, 400);
    }

    await aiNotesService.shareNote(noteId, user.id, shareWithUserId);
    return c.json({ success: true, message: "Note shared successfully" });
  } catch (error) {
    console.error("[POST /ai-notes/:noteId/share] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to share note";
    return c.json({ error: message }, 500);
  }
});

/**
 * DELETE /:noteId/share/:userId - Unshare a note from a user
 */
aiNotesRoutes.delete("/:noteId/share/:userId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const noteId = c.req.param("noteId");
    const unshareFromUserId = c.req.param("userId");

    if (!noteId) {
      return c.json({ error: "Note ID is required" }, 400);
    }
    if (!unshareFromUserId) {
      return c.json({ error: "User ID to unshare from is required" }, 400);
    }

    await aiNotesService.unshareNote(noteId, user.id, unshareFromUserId);
    return c.json({ success: true, message: "Note unshared successfully" });
  } catch (error) {
    console.error("[DELETE /ai-notes/:noteId/share/:userId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to unshare note";
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /:noteId/shared-with - Get list of users a note is shared with
 */
aiNotesRoutes.get("/:noteId/shared-with", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const noteId = c.req.param("noteId");
    if (!noteId) {
      return c.json({ error: "Note ID is required" }, 400);
    }

    const sharedWith = await aiNotesService.getSharedUsers(noteId, user.id);
    return c.json({ sharedWith });
  } catch (error) {
    console.error("[GET /ai-notes/:noteId/shared-with] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get shared users";
    return c.json({ error: message }, 500);
  }
});

export default aiNotesRoutes;
