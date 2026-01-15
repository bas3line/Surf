import { Hono } from "hono";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import { eq, and, desc, sql, gte } from "drizzle-orm";
import type { ReqVariables } from "../../index.js";
import { db } from "@surf/db";
import { callReactions, calls, callParticipants, user as userTable } from "@surf/db/schema";

const reactionsRoutes = new Hono<{ Variables: ReqVariables }>();

// Valid reaction types
const reactionTypes = ["thumbs_up", "thumbs_down", "heart", "clap", "laugh", "surprised", "thinking", "raise_hand"] as const;

const sendReactionSchema = z.object({
  callId: z.string().min(1),
  type: z.enum(reactionTypes),
});

/**
 * POST /send - Send a reaction in a call
 */
reactionsRoutes.post(
  "/send",
  zValidator("json", sendReactionSchema),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const { callId, type } = c.req.valid("json");

      // Check if call exists
      const [call] = await db
        .select({ id: calls.id })
        .from(calls)
        .where(eq(calls.id, callId))
        .limit(1);

      if (!call) {
        return c.json({ error: "Call not found" }, 404);
      }

      // Check if user is a participant
      const [participation] = await db
        .select()
        .from(callParticipants)
        .where(
          and(
            eq(callParticipants.callId, callId),
            eq(callParticipants.userId, user.id)
          )
        )
        .limit(1);

      if (!participation) {
        return c.json({ error: "You must be a participant to send reactions" }, 403);
      }

      // For raise_hand, check if already raised
      if (type === "raise_hand") {
        const [existingHand] = await db
          .select()
          .from(callReactions)
          .where(
            and(
              eq(callReactions.callId, callId),
              eq(callReactions.userId, user.id),
              eq(callReactions.type, "raise_hand")
            )
          )
          .limit(1);

        if (existingHand) {
          return c.json({ error: "Hand already raised" }, 400);
        }
      }

      // Create reaction
      const [reaction] = await db
        .insert(callReactions)
        .values({
          callId,
          userId: user.id,
          type,
        })
        .returning();

      return c.json({ reaction });
    } catch (error) {
      console.error("[POST /reactions/send] Error:", error);
      return c.json({ error: "Failed to send reaction" }, 500);
    }
  }
);

/**
 * GET /call/:callId - Get reactions for a call
 */
reactionsRoutes.get("/call/:callId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");

    // Get recent reactions (last 5 minutes)
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

    const reactions = await db
      .select({
        id: callReactions.id,
        callId: callReactions.callId,
        userId: callReactions.userId,
        userName: userTable.name,
        userImage: userTable.image,
        type: callReactions.type,
        createdAt: callReactions.createdAt,
      })
      .from(callReactions)
      .innerJoin(userTable, eq(callReactions.userId, userTable.id))
      .where(
        and(
          eq(callReactions.callId, callId),
          gte(callReactions.createdAt, fiveMinutesAgo)
        )
      )
      .orderBy(desc(callReactions.createdAt))
      .limit(50);

    return c.json({ reactions });
  } catch (error) {
    console.error("[GET /reactions/call/:callId] Error:", error);
    return c.json({ error: "Failed to fetch reactions" }, 500);
  }
});

/**
 * GET /call/:callId/summary - Get reaction summary for a call
 */
reactionsRoutes.get("/call/:callId/summary", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");

    // Get reaction counts (last 5 minutes)
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

    const summary = await db
      .select({
        type: callReactions.type,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(callReactions)
      .where(
        and(
          eq(callReactions.callId, callId),
          gte(callReactions.createdAt, fiveMinutesAgo)
        )
      )
      .groupBy(callReactions.type);

    return c.json({ summary });
  } catch (error) {
    console.error("[GET /reactions/call/:callId/summary] Error:", error);
    return c.json({ error: "Failed to fetch reaction summary" }, 500);
  }
});

/**
 * GET /call/:callId/raised-hands - Get raised hands for a call
 */
reactionsRoutes.get("/call/:callId/raised-hands", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");

    const raisedHands = await db
      .select({
        id: callReactions.id,
        userId: callReactions.userId,
        userName: userTable.name,
        userImage: userTable.image,
        createdAt: callReactions.createdAt,
      })
      .from(callReactions)
      .innerJoin(userTable, eq(callReactions.userId, userTable.id))
      .where(
        and(
          eq(callReactions.callId, callId),
          eq(callReactions.type, "raise_hand")
        )
      )
      .orderBy(callReactions.createdAt);

    return c.json({ raisedHands });
  } catch (error) {
    console.error("[GET /reactions/call/:callId/raised-hands] Error:", error);
    return c.json({ error: "Failed to fetch raised hands" }, 500);
  }
});

/**
 * POST /call/:callId/lower-hand - Lower your raised hand
 */
reactionsRoutes.post("/call/:callId/lower-hand", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");

    // Delete the user's raised hand reaction
    const result = await db
      .delete(callReactions)
      .where(
        and(
          eq(callReactions.callId, callId),
          eq(callReactions.userId, user.id),
          eq(callReactions.type, "raise_hand")
        )
      )
      .returning();

    if (result.length === 0) {
      return c.json({ error: "No raised hand found" }, 404);
    }

    return c.json({ success: true });
  } catch (error) {
    console.error("[POST /reactions/call/:callId/lower-hand] Error:", error);
    return c.json({ error: "Failed to lower hand" }, 500);
  }
});

/**
 * DELETE /call/:callId/clear - Clear all reactions for a call (host only)
 */
reactionsRoutes.delete("/call/:callId/clear", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const callId = c.req.param("callId");

    // Check if user is the call creator
    const [call] = await db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!call) {
      return c.json({ error: "Call not found" }, 404);
    }

    if (call.creatorId !== user.id) {
      return c.json({ error: "Only the host can clear reactions" }, 403);
    }

    // Delete all reactions except raise_hand
    await db
      .delete(callReactions)
      .where(
        and(
          eq(callReactions.callId, callId),
          sql`${callReactions.type} != 'raise_hand'`
        )
      );

    return c.json({ success: true });
  } catch (error) {
    console.error("[DELETE /reactions/call/:callId/clear] Error:", error);
    return c.json({ error: "Failed to clear reactions" }, 500);
  }
});

export default reactionsRoutes;

