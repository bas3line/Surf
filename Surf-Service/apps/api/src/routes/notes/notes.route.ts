import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { notesService } from "../../services/notes/notes.service.js";

const notesRoutes = new Hono<{ Variables: ReqVariables }>();

const createNotesSchema = z.object({
  callId: z.string().min(1, "Call ID is required"),
  title: z.string().max(200).optional(),
  content: z.string().optional(),
});

const updateNotesSchema = z.object({
  title: z.string().max(200).optional(),
  content: z.string().optional(),
});

/**
 * POST /create - Create new notes
 */
notesRoutes.post("/create", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const parse = createNotesSchema.safeParse(body);
    if (!parse.success) {
      return c.json({ error: parse.error.issues[0]?.message || "Invalid input" }, 400);
    }

    const notes = await notesService.createNotes({
      ...parse.data,
      createdBy: user.id,
    });

    return c.json({ notes });
  } catch (error) {
    console.error("[POST /notes/create] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to create notes";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * GET /call/:callId - Get all notes for a call
 */
notesRoutes.get("/call/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const notes = await notesService.getNotesByCall(callId);
    return c.json({ notes });
  } catch (error) {
    console.error("[GET /notes/call/:callId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get notes";
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /call/:callId/default - Get or create default notes for a call
 */
notesRoutes.get("/call/:callId/default", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const notes = await notesService.getOrCreateDefaultNotes(callId, user.id);
    return c.json({ notes });
  } catch (error) {
    console.error("[GET /notes/call/:callId/default] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get notes";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * GET /:notesId - Get specific notes
 */
notesRoutes.get("/:notesId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const notesId = c.req.param("notesId");
    if (!notesId) {
      return c.json({ error: "Notes ID is required" }, 400);
    }

    const notes = await notesService.getNotes(notesId);
    if (!notes) {
      return c.json({ error: "Notes not found" }, 404);
    }

    return c.json({ notes });
  } catch (error) {
    console.error("[GET /notes/:notesId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get notes";
    return c.json({ error: message }, 500);
  }
});

/**
 * PATCH /:notesId - Update notes
 */
notesRoutes.patch("/:notesId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const notesId = c.req.param("notesId");
    if (!notesId) {
      return c.json({ error: "Notes ID is required" }, 400);
    }

    const body = await c.req.json();
    const parse = updateNotesSchema.safeParse(body);
    if (!parse.success) {
      return c.json({ error: parse.error.issues[0]?.message || "Invalid input" }, 400);
    }

    const notes = await notesService.updateNotes(notesId, {
      ...parse.data,
      lastEditedBy: user.id,
    });

    return c.json({ notes });
  } catch (error) {
    console.error("[PATCH /notes/:notesId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to update notes";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * DELETE /:notesId - Delete notes
 */
notesRoutes.delete("/:notesId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const notesId = c.req.param("notesId");
    if (!notesId) {
      return c.json({ error: "Notes ID is required" }, 400);
    }

    const result = await notesService.deleteNotes(notesId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("[DELETE /notes/:notesId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to delete notes";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

export default notesRoutes;
