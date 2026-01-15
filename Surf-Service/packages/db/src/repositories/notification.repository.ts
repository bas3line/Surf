/**
 * Notification Repository
 * Handles all notification-related database operations
 */

import { notifications } from "../schema";
import {
  BaseRepository,
  type Database,
  type DbOrTx,
  type PaginationOptions,
  type PaginatedResult,
  calculatePagination,
  createPaginatedResult,
  eq,
  sql,
  desc,
  inArray,
} from "./base.repository";

/**
 * Notification insert type
 */
export type NotificationInsert = typeof notifications.$inferInsert;

/**
 * Notification select type
 */
export type NotificationSelect = typeof notifications.$inferSelect;

/**
 * Notification type enum
 */
export type NotificationType = "call" | "contact_request" | "schedule";

/**
 * Notification with sender info (for contact requests)
 */
export interface NotificationWithDetails extends NotificationSelect {
  sender?: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  } | null;
}

/**
 * Notification Repository
 */
export class NotificationRepository extends BaseRepository {
  constructor(db: Database) {
    super(db);
  }

  /**
   * Create a notification
   */
  async create(
    data: NotificationInsert,
    tx?: DbOrTx
  ): Promise<NotificationSelect> {
    const db = this.getDb(tx);
    const result = await db.insert(notifications).values(data).returning();
    if (!result[0]) {
      throw new Error("Failed to create notification");
    }
    return result[0];
  }

  /**
   * Create multiple notifications
   */
  async createMany(
    data: NotificationInsert[],
    tx?: DbOrTx
  ): Promise<NotificationSelect[]> {
    if (data.length === 0) return [];

    const db = this.getDb(tx);
    return db.insert(notifications).values(data).returning();
  }

  /**
   * Find notification by ID
   */
  async findById(
    notificationId: string,
    tx?: DbOrTx
  ): Promise<NotificationSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, notificationId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Find notifications by user ID
   */
  async findByUserId(
    userId: string,
    options?: PaginationOptions,
    tx?: DbOrTx
  ): Promise<NotificationSelect[]> {
    const db = this.getDb(tx);
    const { limit, offset } = calculatePagination(options);

    return db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Find notifications by user ID with pagination
   */
  async findByUserIdPaginated(
    userId: string,
    options: PaginationOptions = {},
    tx?: DbOrTx
  ): Promise<PaginatedResult<NotificationSelect>> {
    const db = this.getDb(tx);
    const { page, limit, offset } = calculatePagination(options);

    const items = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
      .offset(offset);

    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(eq(notifications.userId, userId));

    const total = countResult[0]?.count ?? 0;

    return createPaginatedResult(items, total, { page, limit });
  }

  /**
   * Find notifications by type for a user
   */
  async findByUserIdAndType(
    userId: string,
    type: NotificationType,
    options?: PaginationOptions,
    tx?: DbOrTx
  ): Promise<NotificationSelect[]> {
    const db = this.getDb(tx);
    const { limit, offset } = calculatePagination(options);

    return db
      .select()
      .from(notifications)
      .where(
        sql`${notifications.userId} = ${userId} AND ${notifications.type} = ${type}`
      )
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Find call notifications for a user
   */
  async findCallNotifications(
    userId: string,
    callId: string,
    tx?: DbOrTx
  ): Promise<NotificationSelect[]> {
    const db = this.getDb(tx);

    return db
      .select()
      .from(notifications)
      .where(
        sql`${notifications.userId} = ${userId} AND ${notifications.callId} = ${callId}`
      )
      .orderBy(desc(notifications.createdAt));
  }

  /**
   * Count notifications for a user
   */
  async countByUserId(userId: string, tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(eq(notifications.userId, userId));

    return result[0]?.count ?? 0;
  }

  /**
   * Delete a notification
   */
  async delete(notificationId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .delete(notifications)
      .where(eq(notifications.id, notificationId))
      .returning();

    return result.length > 0;
  }

  /**
   * Delete multiple notifications by IDs
   */
  async deleteMany(notificationIds: string[], tx?: DbOrTx): Promise<number> {
    if (notificationIds.length === 0) return 0;

    const db = this.getDb(tx);
    const result = await db
      .delete(notifications)
      .where(inArray(notifications.id, notificationIds))
      .returning();

    return result.length;
  }

  /**
   * Delete all notifications for a user
   */
  async deleteAllForUser(userId: string, tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .delete(notifications)
      .where(eq(notifications.userId, userId))
      .returning();

    return result.length;
  }

  /**
   * Delete notifications by call ID
   */
  async deleteByCallId(callId: string, tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .delete(notifications)
      .where(eq(notifications.callId, callId))
      .returning();

    return result.length;
  }

  /**
   * Delete notifications by contact request ID
   */
  async deleteByContactRequestId(
    contactRequestId: string,
    tx?: DbOrTx
  ): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .delete(notifications)
      .where(eq(notifications.contactRequestId, contactRequestId))
      .returning();

    return result.length;
  }

  /**
   * Check if notification exists
   */
  async exists(notificationId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(notifications)
      .where(eq(notifications.id, notificationId))
      .limit(1);

    return result.length > 0;
  }

  /**
   * Check if notification belongs to user
   */
  async belongsToUser(
    notificationId: string,
    userId: string,
    tx?: DbOrTx
  ): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(notifications)
      .where(
        sql`${notifications.id} = ${notificationId} AND ${notifications.userId} = ${userId}`
      )
      .limit(1);

    return result.length > 0;
  }
}
