import { Hono } from "hono";
import { z } from "zod";
import { timingSafeEqual } from "crypto";
import type { ReqVariables } from "../../index.js";
import { callService } from "../../services/call/call.service.js";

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

const callsRoutes = new Hono<{ Variables: ReqVariables }>();

const createCallSchema = z.object({
  name: z.string().min(1),
  members: z.array(z.string().email()).optional(),
  accessType: z.enum(["open", "request"]).optional().default("open"),
});

/**
 * POST /create - Create a new call
 */
callsRoutes.post("/create", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const parse = createCallSchema.safeParse(body);
    if (!parse.success) {
      return c.json(
        { message: parse.error.issues[0]?.message || "Invalid input" },
        400
      );
    }

    const { name, members, accessType } = parse.data;
    const result = await callService.createCall({
      name,
      creatorId: user.id,
      members,
      creatorName: user.name,
      creatorEmail: user.email,
      accessType,
    });

    return c.json(result);
  } catch (error) {
    console.error("[POST /create] Error:", error);
    return c.json({ message: "An unexpected error occurred" }, 500);
  }
});

/**
 * PATCH /invitations/:id/accept - Accept call invitation
 */
callsRoutes.patch("/invitations/:id/accept", async (c) => {
  try {
    const invitationId = c.req.param("id");
    if (!invitationId) {
      return c.json({ error: "Missing invitation id" }, 400);
    }

    const result = await callService.acceptInvitation(invitationId);
    return c.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "An error occurred";
    const statusCode = message.includes("not found") ? 404 : 400;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * PATCH /invitations/:id/reject - Reject call invitation
 */
callsRoutes.patch("/invitations/:id/reject", async (c) => {
  try {
    const invitationId = c.req.param("id");
    if (!invitationId) {
      return c.json({ error: "Missing invitation id" }, 400);
    }

    const result = await callService.rejectInvitation(invitationId);
    return c.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "An error occurred";
    const statusCode = message.includes("not found") ? 404 : 400;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /participated - Get user's participated calls
 */
callsRoutes.get("/participated", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const calls = await callService.getParticipatedCalls(user.id);
    return c.json({ calls });
  } catch (error) {
    console.error("Error fetching participated calls:", error);
    return c.json({ error: "Failed to fetch call history" }, 500);
  }
});

/**
 * POST /record-participation - Record user participation
 */
callsRoutes.post("/record-participation", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { callId } = body;

    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.recordParticipation(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("Error recording participation:", error);
    const message = error instanceof Error ? error.message : "Failed to record participation";
    return c.json({ error: message }, error instanceof Error && error.message.includes("not found") ? 404 : 500);
  }
});

/**
 * POST /record-leave - Record user leaving call
 */
callsRoutes.post("/record-leave", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    let callId;
    try {
      const body = await c.req.json();
      callId = body.callId;
    } catch (e) {
      try {
        const text = await c.req.text();
        const parsed = JSON.parse(text);
        callId = parsed.callId;
      } catch (e2) {
        return c.json({ error: "Invalid request body" }, 400);
      }
    }

    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.recordLeave(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("Error recording leave:", error);
    return c.json({ error: "Failed to record leave time" }, 500);
  }
});

/**
 * GET /with-transcripts - Get calls with AI transcripts for the user
 * Returns calls where the user was a participant and has an AI transcript
 * NOTE: This route MUST be defined before any /:id routes to avoid being matched as an ID
 */
callsRoutes.get("/with-transcripts", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const calls = await callService.getCallsWithTranscripts(user.id);
    return c.json({ calls });
  } catch (error) {
    console.error("Error getting calls with transcripts:", error);
    return c.json({ error: "Failed to get calls with transcripts" }, 500);
  }
});

/**
 * GET /:id/check-access - Check user access to call
 */
callsRoutes.get("/:id/check-access", async (c) => {
  try {
    const callId = c.req.param("id");
    const user = c.get("user");

    const result = await callService.checkAccess(callId, user?.id || null);
    return c.json(result, 200);
  } catch (error) {
    console.error("Error checking call access:", error);
    const message = error instanceof Error ? error.message : "Failed to check access";
    return c.json({ error: message }, error instanceof Error && error.message.includes("not found") ? 404 : 500);
  }
});

/**
 * POST /:id/request-join - Request to join call
 */
callsRoutes.post("/:id/request-join", async (c) => {
  try {
    const callId = c.req.param("id");
    const user = c.get("user");

    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const result = await callService.requestJoin(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("Error requesting join:", error);
    const message = error instanceof Error ? error.message : "Failed to send request";
    const statusCode = error instanceof Error && error.message.includes("not found") ? 404 : 400;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /:id/join-requests - Get join requests for call
 */
callsRoutes.get("/:id/join-requests", async (c) => {
  try {
    const callId = c.req.param("id");
    const user = c.get("user");

    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const requests = await callService.getJoinRequests(callId, user.id);
    return c.json({ requests });
  } catch (error) {
    console.error("Error getting join requests:", error);
    const message = error instanceof Error ? error.message : "Failed to get requests";
    const statusCode = error instanceof Error ? (error.message.includes("not found") ? 404 : error.message.includes("Only") ? 403 : 500) : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /:id - Get call by ID
 * Requires authentication - user must be creator or participant
 */
callsRoutes.get("/:id", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    const call = await callService.getCallById(callId);

    // Verify user is authorized to view this call (creator or participant)
    const isAuthorized = await callService.isUserAuthorizedForCall(callId, user.id);
    if (!isAuthorized) {
      return c.json({ error: "Not authorized to view this call" }, 403);
    }

    return c.json({ call });
  } catch (error) {
    const message = error instanceof Error ? error.message : "An error occurred";
    return c.json({ error: message }, 404);
  }
});

/**
 * POST /:id/approve-join - Approve join request
 */
callsRoutes.post("/:id/approve-join", async (c) => {
  try {
    const callId = c.req.param("id");
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { requesterId } = body;

    const result = await callService.approveJoinRequest(callId, user.id, requesterId);
    return c.json(result);
  } catch (error) {
    console.error("Error approving join request:", error);
    const message = error instanceof Error ? error.message : "Failed to approve request";
    const statusCode = error instanceof Error ? (error.message.includes("not found") ? 404 : error.message.includes("Only") ? 403 : 500) : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /:id/reject-join - Reject join request
 */
callsRoutes.post("/:id/reject-join", async (c) => {
  try {
    const callId = c.req.param("id");
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { requesterId } = body;

    const result = await callService.rejectJoinRequest(callId, user.id, requesterId);
    return c.json(result);
  } catch (error) {
    console.error("Error rejecting join request:", error);
    const message = error instanceof Error ? error.message : "Failed to reject request";
    const statusCode = error instanceof Error ? (error.message.includes("not found") ? 404 : error.message.includes("Only") ? 403 : 500) : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * DELETE /participated/:callId - Delete call participation
 */
callsRoutes.delete("/participated/:callId", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("callId");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    await callService.deleteParticipation(callId, user.id);
    return c.json({
      success: true,
      message: "Call participation deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting participation:", error);
    return c.json({ error: "Failed to delete call participation" }, 500);
  }
});

/**
 * DELETE /participated - Delete all call history
 */
callsRoutes.delete("/participated", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    await callService.deleteAllHistory(user.id);
    return c.json({
      success: true,
      message: "Call history deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting history:", error);
    return c.json({ error: "Failed to delete call history" }, 500);
  }
});

/**
 * GET /:id/participants - Get call participants
 */
callsRoutes.get("/:id/participants", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const participants = await callService.getParticipants(callId, user.id);
    return c.json({ participants });
  } catch (error) {
    console.error("Error getting participants:", error);
    const message = error instanceof Error ? error.message : "Failed to get participants info";
    return c.json({ error: message }, error instanceof Error && error.message.includes("not found") ? 404 : 500);
  }
});

/**
 * POST /:id/invite - Invite user to call
 */
callsRoutes.post("/:id/invite", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const body = await c.req.json();
    const { email } = body;

    if (!email) {
      return c.json({ error: "Email is required" }, 400);
    }

    await callService.inviteUser(callId, user.id, email, user.name, user.email);
    return c.json({ success: true, message: "Invitation sent successfully" });
  } catch (error) {
    console.error("Error sending invitation:", error);
    const message = error instanceof Error ? error.message : "Failed to send invitation";
    const statusCode = error instanceof Error ? (error.message.includes("not found") ? 404 : error.message.includes("Only") ? 403 : 400) : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /:id/creator - Get call creator
 * Requires authentication
 */
callsRoutes.get("/:id/creator", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    const creator = await callService.getCreator(callId);
    return c.json({ creator });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to get creator info";
    return c.json({ error: message }, 404);
  }
});

/**
 * POST /:id/end - End call for all participants (creator only)
 */
callsRoutes.post("/:id/end", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.endCall(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("Error ending call:", error);
    const message = error instanceof Error ? error.message : "Failed to end call";
    const statusCode = error instanceof Error
      ? (message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500)
      : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /:id/hide - Hide call for user
 */
callsRoutes.post("/:id/hide", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    await callService.hideCall(callId, user.id);
    return c.json({ success: true, message: "Call hidden successfully" });
  } catch (error: unknown) {
    console.error("Error hiding call:", error);
    // If already hidden (unique violation), return success
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return c.json({ success: true, message: "Call already hidden" });
    }
    const message = error instanceof Error ? error.message : "Failed to hide call";
    return c.json({ error: message }, error instanceof Error && error.message.includes("not found") ? 404 : 500);
  }
});

/**
 * PATCH /:id/waiting-room - Update waiting room settings
 */
callsRoutes.patch("/:id/waiting-room", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const body = await c.req.json();
    const { enabled } = body;

    if (typeof enabled !== "boolean") {
      return c.json({ error: "enabled must be a boolean" }, 400);
    }

    const result = await callService.updateWaitingRoom(callId, user.id, enabled);
    return c.json(result);
  } catch (error) {
    console.error("Error updating waiting room:", error);
    const message = error instanceof Error ? error.message : "Failed to update waiting room";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /:id/waiting-room - Get waiting room status
 */
callsRoutes.get("/:id/waiting-room", async (c) => {
  try {
    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.getWaitingRoomStatus(callId);
    return c.json(result);
  } catch (error) {
    console.error("Error getting waiting room status:", error);
    const message = error instanceof Error ? error.message : "Failed to get waiting room status";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * POST /:id/waiting-room/admit - Admit user from waiting room
 */
callsRoutes.post("/:id/waiting-room/admit", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const body = await c.req.json();
    const { requesterId } = body;

    if (!requesterId) {
      return c.json({ error: "requesterId is required" }, 400);
    }

    const result = await callService.admitFromWaitingRoom(callId, user.id, requesterId);
    return c.json(result);
  } catch (error) {
    console.error("Error admitting user:", error);
    const message = error instanceof Error ? error.message : "Failed to admit user";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /:id/waiting-room/admit-all - Admit all users from waiting room
 */
callsRoutes.post("/:id/waiting-room/admit-all", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.admitAllFromWaitingRoom(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("Error admitting all users:", error);
    const message = error instanceof Error ? error.message : "Failed to admit users";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /:id/lock - Lock meeting (creator only)
 */
callsRoutes.post("/:id/lock", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.lockMeeting(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("Error locking meeting:", error);
    const message = error instanceof Error ? error.message : "Failed to lock meeting";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /:id/unlock - Unlock meeting (creator only)
 */
callsRoutes.post("/:id/unlock", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.unlockMeeting(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("Error unlocking meeting:", error);
    const message = error instanceof Error ? error.message : "Failed to unlock meeting";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /:id/lock-status - Get meeting lock status
 */
callsRoutes.get("/:id/lock-status", async (c) => {
  try {
    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.getLockStatus(callId);
    return c.json(result);
  } catch (error) {
    console.error("Error getting lock status:", error);
    const message = error instanceof Error ? error.message : "Failed to get lock status";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * GET /:id/status - Check if call has ended
 */
callsRoutes.get("/:id/status", async (c) => {
  try {
    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.checkCallStatus(callId);
    return c.json(result);
  } catch (error) {
    console.error("Error checking call status:", error);
    const message = error instanceof Error ? error.message : "Failed to check call status";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * GET /:id/summary - Get call summary (creator only, after call ends)
 */
callsRoutes.get("/:id/summary", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.getCallSummary(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("Error getting call summary:", error);
    const message = error instanceof Error ? error.message : "Failed to get call summary";
    const statusCode = message.includes("not found") ? 404 : message.includes("not ended") ? 400 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * PATCH /:id/access-type - Update meeting access type (creator only)
 */
callsRoutes.patch("/:id/access-type", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const body = await c.req.json();
    const { accessType } = body;

    if (!accessType || !["open", "request"].includes(accessType)) {
      return c.json({ error: "accessType must be 'open' or 'request'" }, 400);
    }

    const result = await callService.updateAccessType(callId, user.id, accessType);
    return c.json(result);
  } catch (error) {
    console.error("Error updating access type:", error);
    const message = error instanceof Error ? error.message : "Failed to update access type";
    const statusCode = message.includes("not found") ? 404 : message.includes("Only") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * GET /:id/access-type - Get meeting access type
 */
callsRoutes.get("/:id/access-type", async (c) => {
  try {
    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.getAccessType(callId);
    return c.json(result);
  } catch (error) {
    console.error("Error getting access type:", error);
    const message = error instanceof Error ? error.message : "Failed to get access type";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * POST /:id/transcript - Save AI transcript for call (internal API)
 * Called by AI Service after transcription is complete
 */
callsRoutes.post("/:id/transcript", async (c) => {
  try {
    // Check for API key (internal service call)
    const apiKey = c.req.header("x-api-key");
    const expectedKey = process.env.ADMIN_API_KEY;

    // Use constant-time comparison to prevent timing attacks
    if (!apiKey || !expectedKey || !secureCompare(apiKey, expectedKey)) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const body = await c.req.json();
    const { structuredTranscript } = body;

    if (!structuredTranscript || !Array.isArray(structuredTranscript)) {
      return c.json({ error: "structuredTranscript array is required" }, 400);
    }

    const result = await callService.saveTranscript(callId, structuredTranscript);
    return c.json(result);
  } catch (error) {
    console.error("Error saving transcript:", error);
    const message = error instanceof Error ? error.message : "Failed to save transcript";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * GET /:id/transcript - Get AI transcript for call
 */
callsRoutes.get("/:id/transcript", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const result = await callService.getTranscript(callId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("Error getting transcript:", error);
    const message = error instanceof Error ? error.message : "Failed to get transcript";
    return c.json({ error: message }, message.includes("not found") ? 404 : 500);
  }
});

/**
 * POST /:id/feedback - Submit feedback for a call
 */
callsRoutes.post("/:id/feedback", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const callId = c.req.param("id");
    if (!callId) {
      return c.json({ error: "Call ID is required" }, 400);
    }

    const body = await c.req.json();
    const { rating, comment } = body;

    if (!rating || !["bad", "not_bad", "good"].includes(rating)) {
      return c.json({ error: "rating must be 'bad', 'not_bad', or 'good'" }, 400);
    }

    const result = await callService.submitFeedback(callId, user.id, user.email, rating, comment);
    return c.json(result);
  } catch (error) {
    console.error("Error submitting feedback:", error);
    const message = error instanceof Error ? error.message : "Failed to submit feedback";
    const statusCode = message.includes("not found") ? 404 : message.includes("already") ? 409 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /users/info - Get public info for multiple users by IDs
 * Used for displaying participant names in calls
 */
callsRoutes.post("/users/info", async (c) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { userIds } = body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return c.json({ error: "userIds array is required" }, 400);
    }

    // Limit to prevent abuse
    if (userIds.length > 50) {
      return c.json({ error: "Maximum 50 user IDs allowed" }, 400);
    }

    const users = await callService.getUsersPublicInfo(userIds);
    return c.json({ users });
  } catch (error) {
    console.error("Error getting users info:", error);
    return c.json({ error: "Failed to get users info" }, 500);
  }
});

export default callsRoutes;
