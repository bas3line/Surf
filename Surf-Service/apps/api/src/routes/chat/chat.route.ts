import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { chatService } from "../../services/chat/chat.service.js";

const chatRoutes = new Hono<{ Variables: ReqVariables }>();

const saveMessageSchema = z.object({
  callId: z.string().min(1, "Call ID is required"),
  message: z.string().min(1, "Message is required").max(2000, "Message too long"),
});

/**
 * POST /message - Save a chat message
 */
chatRoutes.post("/message", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const parse = saveMessageSchema.safeParse(body);
    if (!parse.success) {
      return c.json({ error: parse.error.errors[0]?.message || "Invalid input" }, 400);
    }

    const { callId, message } = parse.data;
    const result = await chatService.saveMessage({
      callId,
      senderId: user.id,
      message,
    });

    return c.json(result);
  } catch (error) {
    console.error("[POST /chat/message] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to save message";
    return c.json({ error: message }, error instanceof Error && message.includes("not found") ? 404 : 500);
  }
});

/**
 * GET /messages/:callId - Get chat messages for a call
 */
chatRoutes.get("/messages/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const limitParam = parseInt(c.req.query("limit") || "100", 10);
    // Validate limit to prevent abuse (min 1, max 1000)
    const limit = Math.max(1, Math.min(1000, isNaN(limitParam) ? 100 : limitParam));
    const messages = await chatService.getMessages(callId, user.id, limit);
    return c.json({ messages });
  } catch (error) {
    console.error("[GET /chat/messages/:callId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get messages";
    return c.json({ error: message }, error instanceof Error && message.includes("not found") ? 404 : 500);
  }
});

/**
 * DELETE /messages/:callId - Delete all messages for a call
 */
chatRoutes.delete("/messages/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await chatService.deleteCallMessages(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("[DELETE /chat/messages/:callId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to delete messages";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

export default chatRoutes;
