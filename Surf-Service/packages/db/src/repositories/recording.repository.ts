/**
 * Recording Repository
 * Handles all call recording-related database operations
 */

import { callRecordings, user } from "../schema";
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
  sql,
  desc,
  inArray,
} from "./base.repository";

/**
 * Recording insert type
 */
export type RecordingInsert = typeof callRecordings.$inferInsert;

/**
 * Recording select type
 */
export type RecordingSelect = typeof callRecordings.$inferSelect;

/**
 * Recording status type
 */
export type RecordingStatus = "recording" | "processing" | "completed" | "failed";

/**
 * Recording with recorder info
 */
export interface RecordingWithRecorder extends RecordingSelect {
  recorder: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  };
}

/**
 * Recording Repository
 */
export class RecordingRepository extends BaseRepository {
  constructor(db: Database) {
    super(db);
  }

  /**
   * Create a recording
   */
  async create(data: RecordingInsert, tx?: DbOrTx): Promise<RecordingSelect> {
    const db = this.getDb(tx);
    const result = await db.insert(callRecordings).values(data).returning();
    if (!result[0]) {
      throw new Error("Failed to create recording");
    }
    return result[0];
  }

  /**
   * Find recording by ID
   */
  async findById(
    recordingId: string,
    tx?: DbOrTx
  ): Promise<RecordingSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Find recording by ID with recorder info
   */
  async findByIdWithRecorder(
    recordingId: string,
    tx?: DbOrTx
  ): Promise<RecordingWithRecorder | null> {
    const db = this.getDb(tx);
    const result = await db
      .select({
        id: callRecordings.id,
        callId: callRecordings.callId,
        recorderId: callRecordings.recorderId,
        status: callRecordings.status,
        fileName: callRecordings.fileName,
        fileSize: callRecordings.fileSize,
        duration: callRecordings.duration,
        storageUrl: callRecordings.storageUrl,
        storageKey: callRecordings.storageKey,
        thumbnailUrl: callRecordings.thumbnailUrl,
        thumbnailKey: callRecordings.thumbnailKey,
        expiresAt: callRecordings.expiresAt,
        startedAt: callRecordings.startedAt,
        endedAt: callRecordings.endedAt,
        createdAt: callRecordings.createdAt,
        recorder: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(callRecordings)
      .innerJoin(user, eq(callRecordings.recorderId, user.id))
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Find recordings by call ID
   */
  async findByCallId(
    callId: string,
    options?: PaginationOptions,
    tx?: DbOrTx
  ): Promise<RecordingSelect[]> {
    const db = this.getDb(tx);
    const { limit, offset } = calculatePagination(options);

    return db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.callId, callId))
      .orderBy(desc(callRecordings.startedAt))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Find recordings by recorder ID
   */
  async findByRecorderId(
    recorderId: string,
    options?: PaginationOptions,
    tx?: DbOrTx
  ): Promise<RecordingSelect[]> {
    const db = this.getDb(tx);
    const { limit, offset } = calculatePagination(options);

    return db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.recorderId, recorderId))
      .orderBy(desc(callRecordings.startedAt))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Find recordings by recorder ID with pagination
   */
  async findByRecorderIdPaginated(
    recorderId: string,
    options: PaginationOptions = {},
    tx?: DbOrTx
  ): Promise<PaginatedResult<RecordingSelect>> {
    const db = this.getDb(tx);
    const { page, limit, offset } = calculatePagination(options);

    const items = await db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.recorderId, recorderId))
      .orderBy(desc(callRecordings.startedAt))
      .limit(limit)
      .offset(offset);

    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(callRecordings)
      .where(eq(callRecordings.recorderId, recorderId));

    const total = countResult[0]?.count ?? 0;

    return createPaginatedResult(items, total, { page, limit });
  }

  /**
   * Find recordings by status
   */
  async findByStatus(
    status: RecordingStatus,
    options?: PaginationOptions,
    tx?: DbOrTx
  ): Promise<RecordingSelect[]> {
    const db = this.getDb(tx);
    const { limit, offset } = calculatePagination(options);

    return db
      .select()
      .from(callRecordings)
      .where(eq(callRecordings.status, status))
      .orderBy(desc(callRecordings.startedAt))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Find expired recordings (for cleanup)
   */
  async findExpired(tx?: DbOrTx): Promise<RecordingSelect[]> {
    const db = this.getDb(tx);

    return db
      .select()
      .from(callRecordings)
      .where(
        sql`${callRecordings.expiresAt} IS NOT NULL AND ${callRecordings.expiresAt} < NOW()`
      );
  }

  /**
   * Find completed recordings for a call
   */
  async findCompletedByCallId(
    callId: string,
    tx?: DbOrTx
  ): Promise<RecordingSelect[]> {
    const db = this.getDb(tx);

    return db
      .select()
      .from(callRecordings)
      .where(
        and(
          eq(callRecordings.callId, callId),
          eq(callRecordings.status, "completed")
        )
      )
      .orderBy(desc(callRecordings.startedAt));
  }

  /**
   * Update recording status
   */
  async updateStatus(
    recordingId: string,
    status: RecordingStatus,
    tx?: DbOrTx
  ): Promise<RecordingSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(callRecordings)
      .set({ status })
      .where(eq(callRecordings.id, recordingId))
      .returning();

    return result[0] || null;
  }

  /**
   * Update recording with completed info
   */
  async markCompleted(
    recordingId: string,
    data: {
      fileName?: string;
      fileSize?: number;
      duration?: number;
      storageUrl?: string;
      storageKey?: string;
      thumbnailUrl?: string;
      thumbnailKey?: string;
      expiresAt?: Date;
      endedAt?: Date;
    },
    tx?: DbOrTx
  ): Promise<RecordingSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(callRecordings)
      .set({
        ...data,
        status: "completed",
        endedAt: data.endedAt || new Date(),
      })
      .where(eq(callRecordings.id, recordingId))
      .returning();

    return result[0] || null;
  }

  /**
   * Mark recording as failed
   */
  async markFailed(
    recordingId: string,
    tx?: DbOrTx
  ): Promise<RecordingSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(callRecordings)
      .set({
        status: "failed",
        endedAt: new Date(),
      })
      .where(eq(callRecordings.id, recordingId))
      .returning();

    return result[0] || null;
  }

  /**
   * Delete a recording
   */
  async delete(recordingId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .delete(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .returning();

    return result.length > 0;
  }

  /**
   * Delete multiple recordings
   */
  async deleteMany(recordingIds: string[], tx?: DbOrTx): Promise<number> {
    if (recordingIds.length === 0) return 0;

    const db = this.getDb(tx);
    const result = await db
      .delete(callRecordings)
      .where(inArray(callRecordings.id, recordingIds))
      .returning();

    return result.length;
  }

  /**
   * Delete all recordings for a call
   */
  async deleteByCallId(callId: string, tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .delete(callRecordings)
      .where(eq(callRecordings.callId, callId))
      .returning();

    return result.length;
  }

  /**
   * Count recordings for a call
   */
  async countByCallId(callId: string, tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(callRecordings)
      .where(eq(callRecordings.callId, callId));

    return result[0]?.count ?? 0;
  }

  /**
   * Count recordings by status
   */
  async countByStatus(status: RecordingStatus, tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(callRecordings)
      .where(eq(callRecordings.status, status));

    return result[0]?.count ?? 0;
  }

  /**
   * Check if recording exists
   */
  async exists(recordingId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(callRecordings)
      .where(eq(callRecordings.id, recordingId))
      .limit(1);

    return result.length > 0;
  }

  /**
   * Check if user is the recorder
   */
  async isRecorder(
    recordingId: string,
    userId: string,
    tx?: DbOrTx
  ): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(callRecordings)
      .where(
        and(
          eq(callRecordings.id, recordingId),
          eq(callRecordings.recorderId, userId)
        )
      )
      .limit(1);

    return result.length > 0;
  }

  /**
   * Get total storage used by a user
   */
  async getTotalStorageByUser(userId: string, tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .select({
        total: sql<number>`COALESCE(SUM(${callRecordings.fileSize}), 0)::bigint`,
      })
      .from(callRecordings)
      .where(eq(callRecordings.recorderId, userId));

    return result[0]?.total ?? 0;
  }
}
