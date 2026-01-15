import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { pollsService } from "../../services/polls/polls.service.js";

const pollsRoutes = new Hono<{ Variables: ReqVariables }>();

const createPollSchema = z.object({
  callId: z.string().min(1, "Call ID is required"),
  question: z.string().min(1, "Question is required").max(500),
  options: z.array(z.string().min(1).max(200)).min(2).max(10),
  allowMultipleAnswers: z.boolean().optional(),
  isAnonymous: z.boolean().optional(),
});

const voteSchema = z.object({
  optionIds: z.array(z.string().min(1)).min(1),
});

/**
 * POST /create - Create a new poll
 */
pollsRoutes.post("/create", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const parse = createPollSchema.safeParse(body);
    if (!parse.success) {
      return c.json({ error: parse.error.errors[0]?.message || "Invalid input" }, 400);
    }

    const poll = await pollsService.createPoll({
      ...parse.data,
      createdBy: user.id,
    });

    return c.json(poll);
  } catch (error) {
    console.error("[POST /polls/create] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to create poll";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * GET /call/:callId - Get all polls for a call
 */
pollsRoutes.get("/call/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const polls = await pollsService.getPollsByCall(callId, user.id);
    return c.json({ polls });
  } catch (error) {
    console.error("[GET /polls/call/:callId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get polls";
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /:pollId - Get a specific poll
 */
pollsRoutes.get("/:pollId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const pollId = c.req.param("pollId");
    if (!pollId) {
      return c.json({ error: "Poll ID is required" }, 400);
    }

    const poll = await pollsService.getPoll(pollId, user.id);
    if (!poll) {
      return c.json({ error: "Poll not found" }, 404);
    }

    return c.json(poll);
  } catch (error) {
    console.error("[GET /polls/:pollId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to get poll";
    return c.json({ error: message }, 500);
  }
});

/**
 * POST /:pollId/vote - Vote on a poll
 */
pollsRoutes.post("/:pollId/vote", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const pollId = c.req.param("pollId");
    if (!pollId) {
      return c.json({ error: "Poll ID is required" }, 400);
    }

    const body = await c.req.json();
    const parse = voteSchema.safeParse(body);
    if (!parse.success) {
      return c.json({ error: parse.error.errors[0]?.message || "Invalid input" }, 400);
    }

    const poll = await pollsService.vote({
      pollId,
      optionIds: parse.data.optionIds,
      userId: user.id,
    });

    return c.json(poll);
  } catch (error) {
    console.error("[POST /polls/:pollId/vote] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to vote";
    const statusCode = message.includes("not found") ? 404 : message.includes("closed") || message.includes("only allows") ? 400 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * DELETE /:pollId/vote - Remove vote from a poll
 */
pollsRoutes.delete("/:pollId/vote", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const pollId = c.req.param("pollId");
    if (!pollId) {
      return c.json({ error: "Poll ID is required" }, 400);
    }

    const result = await pollsService.removeVote(pollId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("[DELETE /polls/:pollId/vote] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to remove vote";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * POST /:pollId/close - Close a poll
 */
pollsRoutes.post("/:pollId/close", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const pollId = c.req.param("pollId");
    if (!pollId) {
      return c.json({ error: "Poll ID is required" }, 400);
    }

    const poll = await pollsService.closePoll(pollId, user.id);
    return c.json(poll);
  } catch (error) {
    console.error("[POST /polls/:pollId/close] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to close poll";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /:pollId/reopen - Reopen a poll
 */
pollsRoutes.post("/:pollId/reopen", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const pollId = c.req.param("pollId");
    if (!pollId) {
      return c.json({ error: "Poll ID is required" }, 400);
    }

    const poll = await pollsService.reopenPoll(pollId, user.id);
    return c.json(poll);
  } catch (error) {
    console.error("[POST /polls/:pollId/reopen] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to reopen poll";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * DELETE /:pollId - Delete a poll
 */
pollsRoutes.delete("/:pollId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const pollId = c.req.param("pollId");
    if (!pollId) {
      return c.json({ error: "Poll ID is required" }, 400);
    }

    const result = await pollsService.deletePoll(pollId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("[DELETE /polls/:pollId] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to delete poll";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

export default pollsRoutes;
