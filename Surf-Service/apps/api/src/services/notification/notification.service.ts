import {
  notifications,
  callInvitations,
  calls,
  user as userTable,
} from "@surf/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { CachedService } from "../base.service";

/**
 * Notification Service
 * Manages user notifications with caching support
 * Uses CachedService for Redis caching capabilities
 */
export class NotificationService extends CachedService {
  /**
   * Get notifications for user
   */
  async getUserNotifications(userId: string) {
    const cacheKey = `user:${userId}:notifications`;

    // Use cached helper from base class (TTL 60 seconds)
    return this.cached(cacheKey, async () => {
      // Get notifications with call information
      const userNotifications = await this.db
        .select({
          id: notifications.id,
          message: notifications.message,
          type: notifications.type,
          callId: notifications.callId,
          createdAt: notifications.createdAt,
          callName: calls.name,
          invitationId: callInvitations.id,
          invitationStatus: callInvitations.status,
          inviterName: userTable.name,
          inviterEmail: userTable.email,
          inviterProfilePictureUrl: userTable.image,
        })
        .from(notifications)
        .leftJoin(calls, eq(notifications.callId, calls.id))
        .leftJoin(
          callInvitations,
          and(
            eq(callInvitations.callId, notifications.callId),
            eq(callInvitations.inviteeId, userId)
          )
        )
        .leftJoin(userTable, eq(calls.creatorId, userTable.id))
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt));

      return userNotifications;
    }, 60);
  }

  /**
   * Mark notification as read (deletes the notification since schema has no read field)
   */
  async markAsRead(notificationId: string, userId: string) {
    await this.db
      .delete(notifications)
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.userId, userId)
        )
      );

    // Invalidate user's notifications cache
    await this.invalidate(`user:${userId}:notifications`);

    return { success: true };
  }

  /**
   * Mark all notifications as read for user (deletes all notifications)
   */
  async markAllAsRead(userId: string) {
    await this.db
      .delete(notifications)
      .where(eq(notifications.userId, userId));

    // Invalidate user's notifications cache
    await this.invalidate(`user:${userId}:notifications`);

    return { success: true };
  }

  /**
   * Delete notification
   */
  async deleteNotification(notificationId: string, userId: string) {
    await this.db
      .delete(notifications)
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.userId, userId)
        )
      );

    // Invalidate user's notifications cache
    await this.invalidate(`user:${userId}:notifications`);

    return { success: true };
  }

  /**
   * Create notification
   */
  async createNotification(data: {
    userId: string;
    message: string;
    type: "call" | "contact_request" | "schedule";
    callId?: string;
    contactRequestId?: string;
  }) {
    await this.db.insert(notifications).values({
      userId: data.userId,
      message: data.message,
      type: data.type,
      callId: data.callId,
      contactRequestId: data.contactRequestId,
    });

    // Invalidate user's notifications cache
    await this.invalidate(`user:${data.userId}:notifications`);

    return { success: true };
  }
}

export const notificationService = new NotificationService();
