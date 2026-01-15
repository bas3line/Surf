/**
 * Call Repository
 * Handles all call-related database operations
 */

import {
  calls,
  callParticipants,
  hiddenCalls,
  user,
} from "../schema";
import {
  BaseRepository,
  type Database,
  type DbOrTx,
  type PaginationOptions,
  type PaginatedResult,
  calculatePagination,
  createPaginatedResult,
  eq,
  and,
  or,
  sql,
  desc,
  isNull,
  notInArray,
} from "./base.repository";

/**
 * Call insert type
 */
export type CallInsert = typeof calls.$inferInsert;

/**
 * Call select type
 */
export type CallSelect = typeof calls.$inferSelect;

/**
 * Call participant insert type
 */
export type CallParticipantInsert = typeof callParticipants.$inferInsert;

/**
 * Call participant select type
 */
export type CallParticipantSelect = typeof callParticipants.$inferSelect;

/**
 * Call with creator info
 */
export interface CallWithCreator extends CallSelect {
  creator: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  };
}

/**
 * Participant with user info
 */
export interface ParticipantWithUser extends CallParticipantSelect {
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  };
}

/**
 * Call Repository
 */
export class CallRepository extends BaseRepository {
  constructor(db: Database) {
    super(db);
  }

  /**
   * Find call by ID
   */
  async findById(callId: string, tx?: DbOrTx): Promise<CallSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .select()
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Find call by ID with creator info
   */
  async findByIdWithCreator(
    callId: string,
    tx?: DbOrTx
  ): Promise<CallWithCreator | null> {
    const db = this.getDb(tx);
    const result = await db
      .select({
        id: calls.id,
        name: calls.name,
        creatorId: calls.creatorId,
        accessType: calls.accessType,
        waitingRoomEnabled: calls.waitingRoomEnabled,
        recordingEnabled: calls.recordingEnabled,
        isRecording: calls.isRecording,
        isLocked: calls.isLocked,
        aiTranscript: calls.aiTranscript,
        createdAt: calls.createdAt,
        endedAt: calls.endedAt,
        creator: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(calls)
      .innerJoin(user, eq(calls.creatorId, user.id))
      .where(eq(calls.id, callId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Create a new call
   */
  async create(data: CallInsert, tx?: DbOrTx): Promise<CallSelect> {
    const db = this.getDb(tx);
    const result = await db.insert(calls).values(data).returning();
    if (!result[0]) {
      throw new Error("Failed to create call");
    }
    return result[0];
  }

  /**
   * Find calls by creator ID
   */
  async findByCreator(
    creatorId: string,
    options?: PaginationOptions,
    tx?: DbOrTx
  ): Promise<CallSelect[]> {
    const db = this.getDb(tx);
    const { limit, offset } = calculatePagination(options);

    return db
      .select()
      .from(calls)
      .where(eq(calls.creatorId, creatorId))
      .orderBy(desc(calls.createdAt))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Find active calls (not ended) for a user
   */
  async findActiveForUser(
    userId: string,
    tx?: DbOrTx
  ): Promise<CallWithCreator[]> {
    const db = this.getDb(tx);

    // Get hidden call IDs for this user
    const hiddenCallIds = await db
      .select({ callId: hiddenCalls.callId })
      .from(hiddenCalls)
      .where(eq(hiddenCalls.userId, userId));

    const hiddenIds = hiddenCallIds.map((h) => h.callId);

    // Build condition
    let condition = and(
      isNull(calls.endedAt),
      or(
        eq(calls.creatorId, userId),
        sql`${calls.id} IN (
          SELECT call_id FROM call_participants WHERE user_id = ${userId}
        )`,
        sql`${calls.id} IN (
          SELECT call_id FROM call_invitations WHERE invitee_id = ${userId} AND status = 'accepted'
        )`
      )
    );

    // Exclude hidden calls
    if (hiddenIds.length > 0) {
      condition = and(condition, notInArray(calls.id, hiddenIds));
    }

    return db
      .select({
        id: calls.id,
        name: calls.name,
        creatorId: calls.creatorId,
        accessType: calls.accessType,
        waitingRoomEnabled: calls.waitingRoomEnabled,
        recordingEnabled: calls.recordingEnabled,
        isRecording: calls.isRecording,
        isLocked: calls.isLocked,
        aiTranscript: calls.aiTranscript,
        createdAt: calls.createdAt,
        endedAt: calls.endedAt,
        creator: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(calls)
      .innerJoin(user, eq(calls.creatorId, user.id))
      .where(condition)
      .orderBy(desc(calls.createdAt));
  }

  /**
   * Find call history for a user (ended calls)
   */
  async findHistoryForUser(
    userId: string,
    options?: PaginationOptions,
    tx?: DbOrTx
  ): Promise<PaginatedResult<CallWithCreator>> {
    const db = this.getDb(tx);
    const { page, limit, offset } = calculatePagination(options);

    // Get hidden call IDs
    const hiddenCallIds = await db
      .select({ callId: hiddenCalls.callId })
      .from(hiddenCalls)
      .where(eq(hiddenCalls.userId, userId));

    const hiddenIds = hiddenCallIds.map((h) => h.callId);

    // Build condition
    let condition = and(
      sql`${calls.endedAt} IS NOT NULL`,
      or(
        eq(calls.creatorId, userId),
        sql`${calls.id} IN (
          SELECT call_id FROM call_participants WHERE user_id = ${userId}
        )`
      )
    );

    if (hiddenIds.length > 0) {
      condition = and(condition, notInArray(calls.id, hiddenIds));
    }

    // Get items
    const items = await db
      .select({
        id: calls.id,
        name: calls.name,
        creatorId: calls.creatorId,
        accessType: calls.accessType,
        waitingRoomEnabled: calls.waitingRoomEnabled,
        recordingEnabled: calls.recordingEnabled,
        isRecording: calls.isRecording,
        isLocked: calls.isLocked,
        aiTranscript: calls.aiTranscript,
        createdAt: calls.createdAt,
        endedAt: calls.endedAt,
        creator: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(calls)
      .innerJoin(user, eq(calls.creatorId, user.id))
      .where(condition)
      .orderBy(desc(calls.endedAt))
      .limit(limit)
      .offset(offset);

    // Get total count
    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(calls)
      .where(condition);

    const total = countResult[0]?.count ?? 0;

    return createPaginatedResult(items, total, { page, limit });
  }

  /**
   * End a call
   */
  async endCall(callId: string, tx?: DbOrTx): Promise<CallSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(calls)
      .set({ endedAt: new Date() })
      .where(eq(calls.id, callId))
      .returning();

    return result[0] || null;
  }

  /**
   * Toggle call lock
   */
  async toggleLock(
    callId: string,
    isLocked: boolean,
    tx?: DbOrTx
  ): Promise<CallSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(calls)
      .set({ isLocked })
      .where(eq(calls.id, callId))
      .returning();

    return result[0] || null;
  }

  /**
   * Update recording status
   */
  async updateRecordingStatus(
    callId: string,
    isRecording: boolean,
    tx?: DbOrTx
  ): Promise<CallSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(calls)
      .set({ isRecording })
      .where(eq(calls.id, callId))
      .returning();

    return result[0] || null;
  }

  /**
   * Update AI transcript
   */
  async updateAiTranscript(
    callId: string,
    transcript: string,
    tx?: DbOrTx
  ): Promise<CallSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(calls)
      .set({ aiTranscript: transcript })
      .where(eq(calls.id, callId))
      .returning();

    return result[0] || null;
  }

  /**
   * Add participant to call
   */
  async addParticipant(
    data: CallParticipantInsert,
    tx?: DbOrTx
  ): Promise<CallParticipantSelect> {
    const db = this.getDb(tx);
    const result = await db.insert(callParticipants).values(data).returning();
    if (!result[0]) {
      throw new Error("Failed to add participant");
    }
    return result[0];
  }

  /**
   * Remove participant from call (set leftAt)
   */
  async removeParticipant(
    callId: string,
    participantId: string,
    tx?: DbOrTx
  ): Promise<CallParticipantSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(callParticipants)
      .set({ leftAt: new Date() })
      .where(
        and(
          eq(callParticipants.callId, callId),
          eq(callParticipants.id, participantId)
        )
      )
      .returning();

    return result[0] || null;
  }

  /**
   * Get active participants in a call
   */
  async getActiveParticipants(
    callId: string,
    tx?: DbOrTx
  ): Promise<ParticipantWithUser[]> {
    const db = this.getDb(tx);
    return db
      .select({
        id: callParticipants.id,
        callId: callParticipants.callId,
        userId: callParticipants.userId,
        joinedAt: callParticipants.joinedAt,
        leftAt: callParticipants.leftAt,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(callParticipants)
      .innerJoin(user, eq(callParticipants.userId, user.id))
      .where(
        and(
          eq(callParticipants.callId, callId),
          isNull(callParticipants.leftAt)
        )
      );
  }

  /**
   * Hide a call for a user
   */
  async hideForUser(callId: string, userId: string, tx?: DbOrTx): Promise<void> {
    const db = this.getDb(tx);
    await db.insert(hiddenCalls).values({ callId, userId }).onConflictDoNothing();
  }

  /**
   * Unhide a call for a user
   */
  async unhideForUser(callId: string, userId: string, tx?: DbOrTx): Promise<void> {
    const db = this.getDb(tx);
    await db
      .delete(hiddenCalls)
      .where(and(eq(hiddenCalls.callId, callId), eq(hiddenCalls.userId, userId)));
  }

  /**
   * Check if user is call creator
   */
  async isCreator(callId: string, userId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(calls)
      .where(and(eq(calls.id, callId), eq(calls.creatorId, userId)))
      .limit(1);

    return result.length > 0;
  }

  /**
   * Check if user can access call
   */
  async canAccess(callId: string, userId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);

    // Check if user is creator, participant, or invitee
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(calls)
      .where(
        and(
          eq(calls.id, callId),
          or(
            eq(calls.creatorId, userId),
            sql`${calls.id} IN (
              SELECT call_id FROM call_participants WHERE user_id = ${userId}
            )`,
            sql`${calls.id} IN (
              SELECT call_id FROM call_invitations WHERE invitee_id = ${userId} AND status = 'accepted'
            )`
          )
        )
      )
      .limit(1);

    return result.length > 0;
  }

  /**
   * Delete a call
   */
  async delete(callId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db.delete(calls).where(eq(calls.id, callId)).returning();
    return result.length > 0;
  }
}
