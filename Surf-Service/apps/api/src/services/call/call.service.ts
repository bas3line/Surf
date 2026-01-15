import {
  calls,
  callInvitations,
  callParticipants,
  callJoinRequests,
  hiddenCalls,
  user as userTable,
  notifications,
  callRecordings,
  chatMessages,
  callFeedback,
} from "@surf/db/schema";
import { eq, and, inArray, desc, isNull, sql } from "drizzle-orm";
import { FullService, ServiceError } from "../base.service";
import { emailService } from "@/services/email/email.service";
import { mediaService } from "@/services/media/media.service";

/**
 * Call Service
 * Manages video call lifecycle, participants, invitations, and related operations
 * Uses FullService for caching, events, and circuit breaker capabilities
 */
export class CallService extends FullService {
  /**
   * Assert that call result exists and narrow TypeScript type
   */
  private assertCallExists<T>(
    callResult: T[] | undefined,
    callId: string
  ): asserts callResult is [T, ...T[]] {
    if (!callResult || callResult.length === 0 || !callResult[0]) {
      throw ServiceError.notFound("Call", callId);
    }
  }

  /**
   * Generate a random 6-character call code
   */
  private generateCallCode(): string {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * Generate unique call ID
   */
  private async generateUniqueCallId(): Promise<string> {
    let callId;
    let exists = true;
    while (exists) {
      callId = this.generateCallCode();
      const found = await this.db.select().from(calls).where(eq(calls.id, callId));
      exists = found.length > 0;
    }
    return callId!;
  }

  /**
   * Create a new call with invitations
   * Integrates with MediaService to prepare the media room
   */
  async createCall(data: {
    name: string;
    creatorId: string;
    members?: string[];
    creatorName?: string;
    creatorEmail?: string;
    waitingRoomEnabled?: boolean;
    accessType?: "open" | "request";
    recordingEnabled?: boolean;
  }) {
    const { name, creatorId, members, creatorName, creatorEmail, waitingRoomEnabled = false, accessType = "open", recordingEnabled = false } = data;
    // Find users by email
    const users = await this.db
      .select()
      .from(userTable)
      .where(inArray(userTable.email, members || []));
    const emailToUserId = new Map(users.map((u) => [u.email, u.id]));

    // Generate unique call ID
    const callId = await this.generateUniqueCallId();

    // Insert call
    await this.db.insert(calls).values({
      id: callId,
      name,
      creatorId,
      accessType: accessType as "open" | "request",
      waitingRoomEnabled,
      recordingEnabled,
      createdAt: new Date(),
    });

    // Create media room in Shonen-Media
    const mediaRoom = await mediaService.createRoom({
      roomId: callId,
      creatorId,
      creatorName: creatorName || creatorEmail,
      recordingEnabled,
    });

    // Insert invitations and notifications
    const userIdsToInvalidate = [creatorId];
    for (const email of members || []) {
      const inviteeId = emailToUserId.get(email);

      const invitationData: any = {
        id: crypto.randomUUID(),
        callId,
        inviteeEmail: email,
        status: "pending",
        createdAt: new Date(),
      };
      if (inviteeId) invitationData.inviteeId = inviteeId;

      await this.db.insert(callInvitations).values(invitationData);

      if (inviteeId) {
        userIdsToInvalidate.push(inviteeId);
        const notificationMessage = `${creatorName || creatorEmail} is inviting you to a call: ${name}`;

        await this.db.insert(notifications).values({
          id: crypto.randomUUID(),
          userId: inviteeId,
          message: notificationMessage,
          type: "call",
          callId,
          createdAt: new Date(),
        });

        await emailService.sendCallInvitation(
          email,
          callId,
          name,
          creatorName || creatorEmail || "Someone",
          creatorId
        );
      }
    }

    // Invalidate notifications cache for all invited users
    for (const id of userIdsToInvalidate) {
      await this.invalidate(`user:${id}:notifications`);
    }

    // Emit call created event
    await this.emit("surf.call.created", {
      callId,
      name,
      creatorId,
      memberCount: members?.length || 0,
    }, { userId: creatorId });

    return {
      callId,
      signalingUrl: mediaRoom.signalingUrl,
      mediaRoomCreated: mediaRoom.created,
    };
  }

  /**
   * Accept call invitation
   */
  async acceptInvitation(invitationId: string) {
    const [invitation] = await this.db
      .select()
      .from(callInvitations)
      .where(eq(callInvitations.id, invitationId));

    if (!invitation) {
      throw ServiceError.notFound("Invitation", invitationId);
    }

    if (invitation.status !== "pending") {
      throw ServiceError.badRequest("Invitation already handled");
    }

    // Use atomic update with status check to prevent race conditions
    const result = await this.db
      .update(callInvitations)
      .set({ status: "accepted" })
      .where(and(
        eq(callInvitations.id, invitationId),
        eq(callInvitations.status, "pending") // Only update if still pending
      ))
      .returning();

    if (result.length === 0) {
      throw ServiceError.badRequest("Invitation already handled");
    }

    return { callId: invitation.callId };
  }

  /**
   * Reject call invitation
   */
  async rejectInvitation(invitationId: string) {
    const [invitation] = await this.db
      .select()
      .from(callInvitations)
      .where(eq(callInvitations.id, invitationId));

    if (!invitation) {
      throw ServiceError.notFound("Invitation", invitationId);
    }

    if (invitation.status !== "pending") {
      throw ServiceError.badRequest("Invitation already handled");
    }

    // Use atomic update with status check to prevent race conditions
    const result = await this.db
      .update(callInvitations)
      .set({ status: "rejected" })
      .where(and(
        eq(callInvitations.id, invitationId),
        eq(callInvitations.status, "pending") // Only update if still pending
      ))
      .returning();

    if (result.length === 0) {
      throw ServiceError.badRequest("Invitation already handled");
    }

    return { message: "Invitation rejected" };
  }

  /**
   * Get participated calls for user
   */
  async getParticipatedCalls(userId: string) {
    const cacheKey = `user:${userId}:calls`;

    // Use cached helper from base class (TTL 120 seconds)
    return this.cached(cacheKey, async () => {
      // Get all calls where user was a participant
      const participatedCalls = await this.db
        .select({
          id: calls.id,
          name: calls.name,
          creatorId: calls.creatorId,
          joinedAt: callParticipants.joinedAt,
          leftAt: callParticipants.leftAt,
        })
        .from(callParticipants)
        .innerJoin(calls, eq(callParticipants.callId, calls.id))
        .leftJoin(
          hiddenCalls,
          and(
            eq(hiddenCalls.callId, calls.id),
            eq(hiddenCalls.userId, userId)
          )
        )
        .where(
          and(
            eq(callParticipants.userId, userId),
            sql`${hiddenCalls.id} IS NULL`
          )
        )
        .orderBy(desc(callParticipants.joinedAt));

      // Get participants for each call
      const callsWithParticipants = await Promise.all(
        participatedCalls.map(async (call) => {
          const participants = await this.db
            .select({
              id: userTable.id,
              name: userTable.name,
              email: userTable.email,
              image: userTable.image,
            })
            .from(callParticipants)
            .innerJoin(userTable, eq(callParticipants.userId, userTable.id))
            .where(eq(callParticipants.callId, call.id));

          return {
            ...call,
            participants,
          };
        })
      );

      return callsWithParticipants;
    }, 120);
  }

  /**
   * Record user participation in call
   * Integrates with MediaService to prepare join and sync state
   */
  async recordParticipation(callId: string, userId: string, displayName?: string) {
    // Check if call exists
    const call = await this.db.query.calls.findFirst({
      where: eq(calls.id, callId),
    });

    if (!call) {
      throw ServiceError.notFound("Call", callId);
    }

    // Check if user is already recorded in DB
    const existingParticipation = await this.db
      .select()
      .from(callParticipants)
      .where(
        and(
          eq(callParticipants.callId, callId),
          eq(callParticipants.userId, userId)
        )
      )
      .limit(1);

    if (existingParticipation.length === 0) {
      // Insert the participation record
      await this.db.insert(callParticipants).values({
        callId,
        userId,
        joinedAt: new Date(),
      });

      // Emit event for new participant
      await this.emit("surf.call.participant.joined", {
        callId,
        userId,
      }, { userId });
    }

    // Invalidate user's calls cache AND participants list (critical for UI updates)
    await this.invalidate(
      `user:${userId}:calls`,
      `call:${callId}:participants:list`,
      `call:${callId}:access:${userId}`
    );

    // Generate signaling URL - room will be created on WebSocket connection
    // Media server creates rooms automatically when first participant connects
    const signalingUrl = mediaService.getSignalingUrl(userId, callId);

    // Try to get current room state, but don't fail if room doesn't exist yet
    // The room will be created automatically when the user connects via WebSocket
    let participants: any[] = [];
    let isRecording = false;

    try {
      // Only try to get room state if it exists - non-blocking
      const roomStats = await mediaService.getRoomStats(callId);
      if (roomStats) {
        isRecording = roomStats.isRecording || false;
        // Try to get participants list (may be empty if room is new)
        participants = await mediaService.getRoomParticipants(callId);
      }
    } catch (error) {
      // Room doesn't exist yet in media server - this is normal for new calls
      // The media server will create the room when first user connects
      console.log(`[CallService] Room ${callId} not yet created in media server (will be created on first connection)`);
    }

    return {
      success: true,
      signalingUrl,
      participants,
      isRecording,
    };
  }

  /**
   * Record user leaving call
   * Notifies MediaService of the departure
   */
  async recordLeave(callId: string, userId: string) {
    await this.db
      .update(callParticipants)
      .set({ leftAt: new Date() })
      .where(
        and(
          eq(callParticipants.callId, callId),
          eq(callParticipants.userId, userId)
        )
      );

    // Notify MediaService of departure
    await mediaService.recordParticipantLeft(callId, userId);

    // Emit participant left event
    await this.emit("surf.call.participant.left", {
      callId,
      userId,
    }, { userId });

    // Invalidate user's calls cache AND participants list (critical for UI updates)
    await this.invalidate(
      `user:${userId}:calls`,
      `call:${callId}:participants:list`,
      `call:${callId}:access:${userId}`,
      `call:${callId}:details`
    );

    return { success: true };
  }

  /**
   * Check user access to call
   */
  async checkAccess(callId: string, userId: string | null) {
    if (!userId) {
      return { hasAccess: false, isCreator: false, isLocked: false, accessType: "open" as const };
    }

    const callResult = await this.db
      .select({
        creatorId: calls.creatorId,
        isLocked: calls.isLocked,
        accessType: calls.accessType,
      })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    const call = callResult[0];
    const isCreator = call.creatorId === userId;
    const isLocked = call.isLocked ?? false;
    const accessType = call.accessType ?? "open";

    if (isCreator) {
      return { hasAccess: true, isCreator: true, isLocked, accessType };
    }

    // Check if user is already a participant (they should be able to rejoin)
    const existingParticipation = await this.db
      .select()
      .from(callParticipants)
      .where(
        and(
          eq(callParticipants.callId, callId),
          eq(callParticipants.userId, userId)
        )
      )
      .limit(1);

    const isExistingParticipant = existingParticipation.length > 0;

    // If meeting is locked and user is not an existing participant, deny access
    if (isLocked && !isExistingParticipant) {
      return { hasAccess: false, isCreator: false, isLocked: true, accessType };
    }

    // For open meetings, anyone can join (unless locked)
    if (accessType === "open") {
      return { hasAccess: true, isCreator: false, isLocked, accessType };
    }

    // For request-based meetings, check if user has approval

    // Check if user has an invitation
    const invitation = await this.db
      .select()
      .from(callInvitations)
      .where(
        and(
          eq(callInvitations.callId, callId),
          eq(callInvitations.inviteeId, userId),
          eq(callInvitations.status, "accepted")
        )
      )
      .limit(1);

    // Check if user has an approved join request
    const joinRequest = await this.db
      .select()
      .from(callJoinRequests)
      .where(
        and(
          eq(callJoinRequests.callId, callId),
          eq(callJoinRequests.requesterId, userId),
          eq(callJoinRequests.status, "approved")
        )
      )
      .limit(1);

    return {
      hasAccess: invitation.length > 0 || joinRequest.length > 0 || isExistingParticipant,
      isCreator: false,
      isLocked,
      accessType,
    };
  }

  /**
   * Check if user is authorized to view a call
   * User must be either the creator or a participant
   */
  async isUserAuthorizedForCall(callId: string, userId: string): Promise<boolean> {
    // Check if user is the creator
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0) {
      return false;
    }

    if (callResult[0]?.creatorId === userId) {
      return true;
    }

    // Check if user is a participant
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

    if (participation.length > 0) {
      return true;
    }

    // Check if user has an invitation
    const invitation = await this.db
      .select()
      .from(callInvitations)
      .where(
        and(
          eq(callInvitations.callId, callId),
          eq(callInvitations.inviteeId, userId)
        )
      )
      .limit(1);

    return invitation.length > 0;
  }

  /**
   * Request to join call
   */
  async requestJoin(callId: string, userId: string) {
    const callResult = await this.db
      .select({ creatorId: calls.creatorId, endedAt: calls.endedAt })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0 || !callResult[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    if (callResult[0].endedAt) {
      throw ServiceError.badRequest("Cannot join an ended call");
    }

    const existingRequest = await this.db
      .select()
      .from(callJoinRequests)
      .where(
        and(
          eq(callJoinRequests.callId, callId),
          eq(callJoinRequests.requesterId, userId),
          eq(callJoinRequests.status, "pending")
        )
      )
      .limit(1);

    if (existingRequest.length > 0) {
      throw ServiceError.conflict("You already have a pending request");
    }

    await this.db.insert(callJoinRequests).values({
      callId,
      requesterId: userId,
      status: "pending",
      createdAt: new Date(),
    });

    return { success: true };
  }

  /**
   * Get join requests for call
   */
  async getJoinRequests(callId: string, userId: string) {
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0 || !callResult[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    const call = callResult[0];
    if (call.creatorId !== userId) {
      throw ServiceError.forbidden("Only call creator can view join requests");
    }

    const requests = await this.db
      .select({
        id: callJoinRequests.id,
        userId: userTable.id,
        userName: userTable.name,
        userEmail: userTable.email,
        timestamp: callJoinRequests.createdAt,
      })
      .from(callJoinRequests)
      .innerJoin(userTable, eq(callJoinRequests.requesterId, userTable.id))
      .where(
        and(
          eq(callJoinRequests.callId, callId),
          eq(callJoinRequests.status, "pending")
        )
      )
      .orderBy(desc(callJoinRequests.createdAt));

    return requests;
  }

  /**
   * Get call by ID
   * Cached for 2 minutes (calls change frequently)
   */
  async getCallById(callId: string) {
    return await this.cached(
      `call:${callId}:details`,
      async () => {
        const call = await this.db.query.calls.findFirst({
          where: eq(calls.id, callId),
        });

        if (!call) {
          throw ServiceError.notFound("Call", callId);
        }

        return call;
      },
      120 // 2 minutes
    );
  }

  /**
   * Approve join request
   */
  async approveJoinRequest(callId: string, creatorId: string, requesterId: string) {
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0 || !callResult[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    const call = callResult[0];
    if (call.creatorId !== creatorId) {
      throw ServiceError.forbidden("Only call creator can approve join requests");
    }

    await this.db
      .update(callJoinRequests)
      .set({ status: "approved" })
      .where(
        and(
          eq(callJoinRequests.callId, callId),
          eq(callJoinRequests.requesterId, requesterId),
          eq(callJoinRequests.status, "pending")
        )
      );

    return { success: true };
  }

  /**
   * Reject join request
   */
  async rejectJoinRequest(callId: string, creatorId: string, requesterId: string) {
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0 || !callResult[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    const call = callResult[0];
    if (call.creatorId !== creatorId) {
      throw ServiceError.forbidden("Only call creator can reject join requests");
    }

    await this.db
      .update(callJoinRequests)
      .set({ status: "rejected" })
      .where(
        and(
          eq(callJoinRequests.callId, callId),
          eq(callJoinRequests.requesterId, requesterId),
          eq(callJoinRequests.status, "pending")
        )
      );

    return { success: true };
  }

  /**
   * Delete call participation record
   */
  async deleteParticipation(callId: string, userId: string) {
    await this.db
      .delete(callParticipants)
      .where(
        and(
          eq(callParticipants.callId, callId),
          eq(callParticipants.userId, userId)
        )
      );

    return { success: true };
  }

  /**
   * Delete all call history for user
   */
  async deleteAllHistory(userId: string) {
    await this.db
      .delete(callParticipants)
      .where(eq(callParticipants.userId, userId));

    return { success: true };
  }

  /**
   * Get call participants
   * Cached for 30 seconds since participants change frequently
   */
  async getParticipants(callId: string, userId: string) {
    // First check if user is the creator (creator always has access)
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    const isCreator = callResult?.[0]?.creatorId === userId;

    // If not creator, check if the user is a participant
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

      if (!participation || participation.length === 0) {
        throw ServiceError.notFound("Call or participation");
      }
    }

    // Cache the participant list
    return await this.cached(
      `call:${callId}:participants:list`,
      async () => {
        // Get all participants
        const participants = await this.db
          .select({
            id: userTable.id,
            name: userTable.name,
            email: userTable.email,
            image: userTable.image,
            joinedAt: callParticipants.joinedAt,
            leftAt: callParticipants.leftAt,
          })
          .from(callParticipants)
          .innerJoin(userTable, eq(callParticipants.userId, userTable.id))
          .where(eq(callParticipants.callId, callId));

        // Get call creator info
        const creatorResult = await this.db
          .select({
            creatorId: calls.creatorId,
            creatorName: userTable.name,
            creatorEmail: userTable.email,
            creatorImage: userTable.image,
          })
          .from(calls)
          .innerJoin(userTable, eq(calls.creatorId, userTable.id))
          .where(eq(calls.id, callId))
          .limit(1);

        if (!creatorResult || creatorResult.length === 0) {
          throw ServiceError.notFound("Call", callId);
        }

        const creator = creatorResult[0];
        if (!creator) {
          throw ServiceError.notFound("Call creator");
        }

        // Add creator to participants list
        const allParticipants = participants.map((participant) => ({
          ...participant,
          isCreator: participant.id === creator.creatorId,
        }));

        // If creator is not in participants list, add them
        if (!allParticipants.find((p) => p.id === creator.creatorId)) {
          allParticipants.push({
            id: creator.creatorId,
            name: creator.creatorName,
            email: creator.creatorEmail,
            image: creator.creatorImage,
            joinedAt: new Date(),
            leftAt: null,
            isCreator: true,
          });
        }

        return allParticipants;
      },
      30 // 30 second cache
    );
  }

  /**
   * Invite user to call
   */
  async inviteUser(callId: string, creatorId: string, email: string, creatorName?: string, creatorEmail?: string) {
    // Check if user is creator
    const call = await this.db
      .select()
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!call || call.length === 0) {
      throw ServiceError.notFound("Call", callId);
    }

    const callData = call[0];
    if (!callData) {
      throw ServiceError.notFound("Call", callId);
    }

    if (callData.creatorId !== creatorId) {
      throw ServiceError.forbidden("Only the call creator can invite users");
    }

    // Find user to invite
    const userToInvite = await this.db
      .select()
      .from(userTable)
      .where(eq(userTable.email, email))
      .limit(1);

    if (!userToInvite || userToInvite.length === 0) {
      throw ServiceError.notFound("User", email);
    }

    const invitee = userToInvite[0];
    if (!invitee) {
      throw ServiceError.notFound("User", email);
    }

    // Check if user is already a participant
    const existingParticipation = await this.db
      .select()
      .from(callParticipants)
      .where(
        and(
          eq(callParticipants.callId, callId),
          eq(callParticipants.userId, invitee.id)
        )
      )
      .limit(1);

    if (existingParticipation.length > 0) {
      throw ServiceError.conflict("User is already a participant");
    }

    // Create invitation
    await this.db.insert(callInvitations).values({
      callId,
      inviteeId: invitee.id,
      inviteeEmail: email,
      status: "pending",
    });

    // Send notification
    await this.db.insert(notifications).values({
      userId: invitee.id,
      type: "call",
      message: `${creatorName || creatorEmail} invited you to join a call`,
      callId,
    });

    return { success: true };
  }

  /**
   * Get call creator info
   */
  async getCreator(callId: string) {
    const result = await this.db
      .select({
        creatorId: calls.creatorId,
        creatorName: userTable.name,
        creatorEmail: userTable.email,
      })
      .from(calls)
      .innerJoin(userTable, eq(calls.creatorId, userTable.id))
      .where(eq(calls.id, callId))
      .limit(1);

    if (!result || result.length === 0) {
      throw ServiceError.notFound("Call", callId);
    }

    return result[0];
  }

  /**
   * End call for all participants (creator only)
   * Closes the media room and stops any active recording
   */
  async endCall(callId: string, userId: string) {
    // Check if call exists and user is creator
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0 || !callResult[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    const call = callResult[0];
    if (call.creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can end the call");
    }

    const endTime = new Date();

    // Stop recording if active
    const isRecording = await mediaService.isRecording(callId);
    if (isRecording) {
      await mediaService.stopRecording(callId, userId);
    }

    // Close the media room
    await mediaService.closeRoom(callId, userId);

    // Mark call as ended
    await this.db
      .update(calls)
      .set({ endedAt: endTime })
      .where(eq(calls.id, callId));

    // Mark all participants as left
    await this.db
      .update(callParticipants)
      .set({ leftAt: endTime })
      .where(
        and(
          eq(callParticipants.callId, callId),
          isNull(callParticipants.leftAt)
        )
      );

    // Invalidate caches for all participants
    const participants = await this.db
      .select({ userId: callParticipants.userId })
      .from(callParticipants)
      .where(eq(callParticipants.callId, callId));

    for (const participant of participants) {
      await this.invalidate(`user:${participant.userId}:calls`);
    }

    return { success: true, message: "Call ended for all participants" };
  }

  /**
   * Hide call for user
   */
  async hideCall(callId: string, userId: string) {
    // Check if user is a participant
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

    if (!participation || participation.length === 0) {
      throw ServiceError.notFound("Call or participation");
    }

    // Hide the call
    await this.db.insert(hiddenCalls).values({
      callId,
      userId,
    });

    return { success: true };
  }

  /**
   * Update waiting room settings
   */
  async updateWaitingRoom(callId: string, userId: string, enabled: boolean) {
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    if (callResult[0].creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can update waiting room settings");
    }

    await this.db
      .update(calls)
      .set({ waitingRoomEnabled: enabled })
      .where(eq(calls.id, callId));

    // Invalidate call details cache
    await this.invalidate(`call:${callId}:details`);

    return { success: true, waitingRoomEnabled: enabled };
  }

  /**
   * Get waiting room status
   */
  async getWaitingRoomStatus(callId: string) {
    const callResult = await this.db
      .select({
        waitingRoomEnabled: calls.waitingRoomEnabled,
        creatorId: calls.creatorId,
      })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    // Get pending join requests (people in waiting room)
    const pendingRequests = await this.db
      .select({
        id: callJoinRequests.id,
        requesterId: callJoinRequests.requesterId,
        requesterName: userTable.name,
        requesterEmail: userTable.email,
        requesterImage: userTable.image,
        createdAt: callJoinRequests.createdAt,
      })
      .from(callJoinRequests)
      .innerJoin(userTable, eq(callJoinRequests.requesterId, userTable.id))
      .where(
        and(
          eq(callJoinRequests.callId, callId),
          eq(callJoinRequests.status, "pending")
        )
      );

    return {
      waitingRoomEnabled: callResult[0].waitingRoomEnabled,
      creatorId: callResult[0].creatorId,
      waitingUsers: pendingRequests,
    };
  }

  /**
   * Admit user from waiting room
   */
  async admitFromWaitingRoom(callId: string, creatorId: string, requesterId: string) {
    return this.approveJoinRequest(callId, creatorId, requesterId);
  }

  /**
   * Admit all users from waiting room
   */
  async admitAllFromWaitingRoom(callId: string, creatorId: string) {
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    if (callResult[0].creatorId !== creatorId) {
      throw ServiceError.forbidden("Only the call creator can admit users");
    }

    await this.db
      .update(callJoinRequests)
      .set({ status: "approved" })
      .where(
        and(
          eq(callJoinRequests.callId, callId),
          eq(callJoinRequests.status, "pending")
        )
      );

    return { success: true };
  }

  /**
   * Lock meeting - prevents new participants from joining
   */
  async lockMeeting(callId: string, userId: string) {
    const callResult = await this.db
      .select({ creatorId: calls.creatorId, isLocked: calls.isLocked })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    if (callResult[0].creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can lock the meeting");
    }

    await this.db
      .update(calls)
      .set({ isLocked: true })
      .where(eq(calls.id, callId));

    return { success: true, isLocked: true };
  }

  /**
   * Unlock meeting - allows new participants to join
   */
  async unlockMeeting(callId: string, userId: string) {
    const callResult = await this.db
      .select({ creatorId: calls.creatorId, isLocked: calls.isLocked })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    if (callResult[0].creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can unlock the meeting");
    }

    await this.db
      .update(calls)
      .set({ isLocked: false })
      .where(eq(calls.id, callId));

    return { success: true, isLocked: false };
  }

  /**
   * Get meeting lock status
   */
  async getLockStatus(callId: string) {
    const callResult = await this.db
      .select({ isLocked: calls.isLocked, creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    return { isLocked: callResult[0].isLocked, creatorId: callResult[0].creatorId };
  }

  /**
   * Check if call has ended
   */
  async checkCallStatus(callId: string) {
    const callResult = await this.db
      .select({
        endedAt: calls.endedAt,
        creatorId: calls.creatorId,
        name: calls.name,
        createdAt: calls.createdAt
      })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    const call = callResult[0];

    return {
      hasEnded: !!call.endedAt,
      endedAt: call.endedAt,
      creatorId: call.creatorId,
      name: call.name,
      createdAt: call.createdAt,
    };
  }

  /**
   * Get call summary (for creator after call ends)
   */
  async getCallSummary(callId: string, userId: string) {
    // Check if call exists and user is creator
    const callResult = await this.db
      .select({
        id: calls.id,
        name: calls.name,
        creatorId: calls.creatorId,
        createdAt: calls.createdAt,
        endedAt: calls.endedAt,
        recordingEnabled: calls.recordingEnabled,
        aiTranscript: calls.aiTranscript,
      })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    const call = callResult[0];

    if (call.creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can view the summary");
    }

    if (!call.endedAt) {
      throw ServiceError.badRequest("Call has not ended yet");
    }

    // Get all participants
    const participants = await this.db
      .select({
        id: userTable.id,
        name: userTable.name,
        email: userTable.email,
        image: userTable.image,
        joinedAt: callParticipants.joinedAt,
        leftAt: callParticipants.leftAt,
      })
      .from(callParticipants)
      .innerJoin(userTable, eq(callParticipants.userId, userTable.id))
      .where(eq(callParticipants.callId, callId))
      .orderBy(callParticipants.joinedAt);

    // Calculate duration
    const duration = call.endedAt.getTime() - call.createdAt.getTime();

    // Get recordings if any
    const recordings = await this.db
      .select({
        id: callRecordings.id,
        fileName: callRecordings.fileName,
        storageUrl: callRecordings.storageUrl,
        thumbnailUrl: callRecordings.thumbnailUrl,
        duration: callRecordings.duration,
        fileSize: callRecordings.fileSize,
        status: callRecordings.status,
        startedAt: callRecordings.startedAt,
        endedAt: callRecordings.endedAt,
      })
      .from(callRecordings)
      .where(eq(callRecordings.callId, callId));

    // Get chat messages count
    const chatMessagesResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(chatMessages)
      .where(eq(chatMessages.callId, callId));

    const chatMessageCount = Number(chatMessagesResult[0]?.count) || 0;

    // Parse AI transcript if available
    let aiTranscript: Array<{ speaker: string; text: string; timestamp: number }> | null = null;
    if (call.aiTranscript) {
      try {
        aiTranscript = JSON.parse(call.aiTranscript);
      } catch {
        // Ignore parse errors
      }
    }

    return {
      call: {
        id: call.id,
        name: call.name,
        createdAt: call.createdAt,
        endedAt: call.endedAt,
        duration,
      },
      participants,
      participantCount: participants.length,
      recordings,
      chatMessageCount,
      aiTranscript,
    };
  }

  /**
   * Update call access type (creator only)
   */
  async updateAccessType(callId: string, userId: string, accessType: "open" | "request") {
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    if (callResult[0].creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can update access type");
    }

    await this.db
      .update(calls)
      .set({ accessType })
      .where(eq(calls.id, callId));

    // Invalidate call details and all access caches (affects all users)
    await this.invalidate(`call:${callId}:details`);
    await this.invalidatePattern(`call:${callId}:access:*`);

    return { success: true, accessType };
  }

  /**
   * Get meeting access type
   */
  async getAccessType(callId: string) {
    const callResult = await this.db
      .select({ accessType: calls.accessType, creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    return { accessType: callResult[0].accessType, creatorId: callResult[0].creatorId };
  }

  /**
   * Get public info for multiple users by IDs
   * Returns name, email, and image for each user
   */
  async getUsersPublicInfo(userIds: string[]) {
    if (!userIds || userIds.length === 0) {
      return [];
    }

    const users = await this.db
      .select({
        id: userTable.id,
        name: userTable.name,
        email: userTable.email,
        image: userTable.image,
      })
      .from(userTable)
      .where(inArray(userTable.id, userIds));

    return users;
  }

  /**
   * Save AI transcript for a call (internal API)
   */
  async saveTranscript(
    callId: string,
    structuredTranscript: Array<{ speaker: string; text: string; timestamp: number }>
  ) {
    const callResult = await this.db
      .select({ id: calls.id })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    // Store as JSON string
    const transcriptJson = JSON.stringify(structuredTranscript);

    await this.db
      .update(calls)
      .set({ aiTranscript: transcriptJson })
      .where(eq(calls.id, callId));

    return { success: true, message: "Transcript saved" };
  }

  /**
   * Get calls with AI transcripts for a user
   * Returns calls where the user was a participant and has an AI transcript
   */
  async getCallsWithTranscripts(userId: string) {
    // Get all calls where user was a participant and has an AI transcript
    const callsWithTranscripts = await this.db
      .select({
        id: calls.id,
        name: calls.name,
        creatorId: calls.creatorId,
        createdAt: calls.createdAt,
        endedAt: calls.endedAt,
        aiTranscript: calls.aiTranscript,
        joinedAt: callParticipants.joinedAt,
      })
      .from(callParticipants)
      .innerJoin(calls, eq(callParticipants.callId, calls.id))
      .where(
        and(
          eq(callParticipants.userId, userId),
          sql`${calls.aiTranscript} IS NOT NULL`
        )
      )
      .orderBy(desc(callParticipants.joinedAt));

    // Get participants for each call
    const callsWithParticipants = await Promise.all(
      callsWithTranscripts.map(async (call) => {
        const participants = await this.db
          .select({
            id: userTable.id,
            name: userTable.name,
            email: userTable.email,
            image: userTable.image,
          })
          .from(callParticipants)
          .innerJoin(userTable, eq(callParticipants.userId, userTable.id))
          .where(eq(callParticipants.callId, call.id));

        // Parse the transcript
        let structuredTranscript: Array<{ speaker: string; text: string; timestamp: number }> = [];
        if (call.aiTranscript) {
          try {
            structuredTranscript = JSON.parse(call.aiTranscript);
          } catch {
            // Ignore parse errors
          }
        }

        // Convert to plain text for notes generation (with speaker labels)
        const plainTextTranscript = structuredTranscript
          .map((entry) => `${entry.speaker}: ${entry.text}`)
          .join("\n");

        return {
          id: call.id,
          name: call.name,
          creatorId: call.creatorId,
          createdAt: call.createdAt,
          endedAt: call.endedAt,
          joinedAt: call.joinedAt,
          participants,
          hasTranscript: structuredTranscript.length > 0,
          // Keep raw aiTranscript for frontend compatibility
          aiTranscript: call.aiTranscript,
          structuredTranscript,
          plainTextTranscript,
        };
      })
    );

    return callsWithParticipants;
  }

  /**
   * Submit feedback for a call
   */
  async submitFeedback(
    callId: string,
    userId: string,
    userEmail: string,
    rating: "bad" | "not_bad" | "good",
    comment?: string
  ) {
    // Check if call exists
    const callResult = await this.db
      .select({ id: calls.id })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    // Check if user already submitted feedback
    const existingFeedback = await this.db
      .select({ id: callFeedback.id })
      .from(callFeedback)
      .where(
        and(
          eq(callFeedback.callId, callId),
          eq(callFeedback.userId, userId)
        )
      )
      .limit(1);

    if (existingFeedback.length > 0) {
      throw ServiceError.conflict("You have already submitted feedback for this call");
    }

    // Insert feedback
    await this.db.insert(callFeedback).values({
      callId,
      userId,
      userEmail,
      rating,
      comment: comment || null,
      createdAt: new Date(),
    });

    return { success: true, message: "Feedback submitted successfully" };
  }

  /**
   * Get AI transcript for a call
   */
  async getTranscript(callId: string, userId: string) {
    const callResult = await this.db
      .select({
        id: calls.id,
        creatorId: calls.creatorId,
        aiTranscript: calls.aiTranscript,
      })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    // Check if user is a participant or creator
    const participation = await this.db
      .select({ id: callParticipants.id })
      .from(callParticipants)
      .where(
        and(
          eq(callParticipants.callId, callId),
          eq(callParticipants.userId, userId)
        )
      )
      .limit(1);

    const isParticipant = participation.length > 0;
    const isCreator = callResult[0].creatorId === userId;

    if (!isParticipant && !isCreator) {
      throw ServiceError.unauthorized("You must be a participant to view the transcript");
    }

    // Parse the transcript JSON
    let structuredTranscript: Array<{ speaker: string; text: string; timestamp: number }> = [];
    if (callResult[0].aiTranscript) {
      try {
        structuredTranscript = JSON.parse(callResult[0].aiTranscript);
      } catch (e) {
        console.error("Failed to parse transcript JSON:", e);
      }
    }

    return {
      hasTranscript: structuredTranscript.length > 0,
      transcript: structuredTranscript,
    };
  }

  // ============ Media Integration Methods ============

  /**
   * Start recording for a call
   * Delegates to MediaService
   */
  async startRecording(callId: string, userId: string) {
    // Verify user is creator or has permission
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    if (callResult[0].creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can start recording");
    }

    const result = await mediaService.startRecording(callId, userId);
    if (!result) {
      throw ServiceError.internal("Failed to start recording");
    }

    // Update call record
    await this.db
      .update(calls)
      .set({ recordingEnabled: true })
      .where(eq(calls.id, callId));

    return result;
  }

  /**
   * Stop recording for a call
   * Delegates to MediaService
   */
  async stopCallRecording(callId: string, userId: string) {
    // Verify user is creator or has permission
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    this.assertCallExists(callResult, callId);

    if (callResult[0].creatorId !== userId) {
      throw ServiceError.forbidden("Only the call creator can stop recording");
    }

    const success = await mediaService.stopRecording(callId, userId);
    if (!success) {
      throw ServiceError.internal("Failed to stop recording");
    }

    return { success: true };
  }

  /**
   * Get live media state for a call
   * Fetches current participants and recording status from MediaService
   */
  async getMediaState(callId: string) {
    const roomState = await mediaService.getRoomState(callId);
    return roomState;
  }

  /**
   * Sync participants between CallService database and MediaService
   * Useful for reconciliation
   */
  async syncMediaParticipants(callId: string) {
    const mediaParticipants = await mediaService.syncParticipants(callId);

    // Get DB participants
    const dbParticipants = await this.db
      .select({ userId: callParticipants.userId })
      .from(callParticipants)
      .where(
        and(
          eq(callParticipants.callId, callId),
          isNull(callParticipants.leftAt)
        )
      );

    const dbUserIds = new Set(dbParticipants.map(p => p.userId));
    const mediaUserIds = new Set(mediaParticipants.map(p => p.userId));

    // Find participants in media but not in DB (need to add)
    const toAdd = mediaParticipants.filter(p => !dbUserIds.has(p.userId));
    for (const p of toAdd) {
      await this.db.insert(callParticipants).values({
        callId,
        userId: p.userId,
        joinedAt: p.joinedAt,
      }).onConflictDoNothing();
    }

    // Find participants in DB but not in media (may have disconnected)
    const possiblyLeft = dbParticipants.filter(p => !mediaUserIds.has(p.userId));
    // Note: We don't automatically mark them as left - they may rejoin

    return {
      mediaParticipants,
      synced: toAdd.length,
      possiblyDisconnected: possiblyLeft.length,
    };
  }

  /**
   * Request transcription for a completed call
   * Coordinates with MediaService and AI service
   */
  async requestCallTranscription(callId: string, userId: string) {
    // Verify user has access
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
      throw ServiceError.forbidden("You must be a participant to request transcription");
    }

    // Check for cached transcription first
    const cached = await mediaService.getCachedTranscription(callId);
    if (cached) {
      return cached;
    }

    // Request new transcription
    const transcription = await mediaService.requestTranscription(callId);
    if (!transcription) {
      throw ServiceError.internal("Failed to generate transcription");
    }

    // Save to call record
    await this.saveTranscript(callId, transcription.transcript);

    // Cache for future requests
    await mediaService.cacheTranscription(callId, transcription);

    return transcription;
  }
}

export const callService = new CallService();
