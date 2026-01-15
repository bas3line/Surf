import {
  chatMessages,
  calls,
  callParticipants,
  user as userTable,
} from "@surf/db/schema";
import { eq, and, gte, asc } from "drizzle-orm";
import { CachedService, ServiceError } from "../base.service";

/**
 * Chat Service
 * Manages call chat messages with caching support
 * Uses CachedService for Redis caching capabilities
 */
export class ChatService extends CachedService {
  /**
   * Save a chat message
   */
  async saveMessage(data: {
    callId: string;
    senderId: string;
    message: string;
  }) {
    const { callId, senderId, message } = data;

    // Verify call exists and hasn't ended
    const callResult = await this.db
      .select({ endedAt: calls.endedAt })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0 || !callResult[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    if (callResult[0].endedAt) {
      throw ServiceError.badRequest("Cannot send messages to an ended call");
    }

    const [savedMessage] = await this.db
      .insert(chatMessages)
      .values({
        callId,
        senderId,
        message,
        createdAt: new Date(),
      })
      .returning();

    if (!savedMessage) {
      throw ServiceError.badRequest("Failed to save message");
    }

    // Get sender info
    const [sender] = await this.db
      .select({ name: userTable.name, image: userTable.image })
      .from(userTable)
      .where(eq(userTable.id, senderId))
      .limit(1);

    // Invalidate messages cache for this call
    await this.invalidate(`call:${callId}:messages`);

    return {
      id: savedMessage.id,
      text: savedMessage.message,
      senderId: savedMessage.senderId,
      senderName: sender?.name || "Unknown",
      senderAvatar: sender?.image,
      timestamp: savedMessage.createdAt.getTime(),
    };
  }

  /**
   * Get chat messages for a call
   */
  async getMessages(callId: string, userId: string, limit: number = 100) {
    // Verify call exists
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0 || !callResult[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    // Verify user has access (is creator or participant)
    const isCreator = callResult[0].creatorId === userId;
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

    const cacheKey = `call:${callId}:messages`;

    return this.cached(cacheKey, async () => {
      const messages = await this.db
        .select({
          id: chatMessages.id,
          text: chatMessages.message,
          senderId: chatMessages.senderId,
          senderName: userTable.name,
          senderAvatar: userTable.image,
          timestamp: chatMessages.createdAt,
        })
        .from(chatMessages)
        .innerJoin(userTable, eq(chatMessages.senderId, userTable.id))
        .where(eq(chatMessages.callId, callId))
        .orderBy(asc(chatMessages.createdAt))
        .limit(limit);

      return messages.map((msg) => ({
        ...msg,
        timestamp: msg.timestamp.getTime(),
      }));
    }, 30); // Cache for 30 seconds
  }

  /**
   * Get messages since a specific timestamp
   */
  async getMessagesSince(callId: string, since: Date, limit: number = 50) {
    const messages = await this.db
      .select({
        id: chatMessages.id,
        text: chatMessages.message,
        senderId: chatMessages.senderId,
        senderName: userTable.name,
        senderAvatar: userTable.image,
        timestamp: chatMessages.createdAt,
      })
      .from(chatMessages)
      .innerJoin(userTable, eq(chatMessages.senderId, userTable.id))
      .where(
        and(
          eq(chatMessages.callId, callId),
          gte(chatMessages.createdAt, since)
        )
      )
      .orderBy(asc(chatMessages.createdAt))
      .limit(limit);

    return messages.map((msg) => ({
      ...msg,
      timestamp: msg.timestamp.getTime(),
    }));
  }

  /**
   * Delete all messages for a call
   */
  async deleteCallMessages(callId: string, userId: string) {
    // Verify user is call creator
    const callResult = await this.db
      .select({ creatorId: calls.creatorId })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!callResult || callResult.length === 0 || !callResult[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    if (callResult[0].creatorId !== userId) {
      throw ServiceError.forbidden("Only call creator can delete chat history");
    }

    await this.db
      .delete(chatMessages)
      .where(eq(chatMessages.callId, callId));

    // Invalidate messages cache for this call
    await this.invalidate(`call:${callId}:messages`);

    return { success: true };
  }
}

export const chatService = new ChatService();
