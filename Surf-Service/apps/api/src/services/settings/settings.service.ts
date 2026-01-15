import { userSettings, user as userTable, session as sessionTable, account as accountTable } from "@surf/db/schema";
import { eq } from "drizzle-orm";
import { CachedService, ServiceError } from "../base.service";

export type UserSettings = {
  emailNotifications: boolean;
  callInviteNotifications: boolean;
  contactRequestNotifications: boolean;
  meetingReminderNotifications: boolean;
  muteOnJoin: boolean;
  videoOffOnJoin: boolean;
};

export type UpdateSettingsInput = Partial<UserSettings>;

/**
 * Settings Service
 * Manages user settings with caching support
 * Uses CachedService for Redis caching capabilities
 */
class SettingsService extends CachedService {
  /**
   * Get user settings, creating defaults if they don't exist
   */
  async getUserSettings(userId: string): Promise<UserSettings> {
    const cacheKey = `user:${userId}:settings`;

    return this.cached(cacheKey, async () => {
      const settings = await this.db
        .select()
        .from(userSettings)
        .where(eq(userSettings.userId, userId))
        .limit(1);

      if (settings.length === 0) {
        // Use onConflictDoNothing to handle race conditions
        const newSettings = await this.db
          .insert(userSettings)
          .values({
            userId,
            emailNotifications: true,
            callInviteNotifications: true,
            contactRequestNotifications: true,
            meetingReminderNotifications: true,
            muteOnJoin: false,
            videoOffOnJoin: false,
          })
          .onConflictDoNothing()
          .returning();

        // If insert was a no-op due to conflict, fetch existing
        if (!newSettings.length) {
          const existing = await this.db
            .select()
            .from(userSettings)
            .where(eq(userSettings.userId, userId))
            .limit(1);
          return this.mapToUserSettings(existing[0]!);
        }

        return this.mapToUserSettings(newSettings[0]!);
      }

      return this.mapToUserSettings(settings[0]!);
    }, 300); // Cache for 5 minutes
  }

  /**
   * Update user settings
   */
  async updateUserSettings(userId: string, data: UpdateSettingsInput): Promise<UserSettings> {
    // First ensure settings exist
    await this.getUserSettings(userId);

    const updated = await this.db
      .update(userSettings)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(userSettings.userId, userId))
      .returning();

    // Invalidate settings cache
    await this.invalidate(`user:${userId}:settings`);

    return this.mapToUserSettings(updated[0]!);
  }

  /**
   * Delete user account and all associated data
   */
  async deleteUserAccount(userId: string): Promise<void> {
    // Use transaction to ensure all deletions are atomic
    await this.withTransaction(async (tx) => {
      // Delete sessions first
      await tx.delete(sessionTable).where(eq(sessionTable.userId, userId));

      // Delete accounts (OAuth connections)
      await tx.delete(accountTable).where(eq(accountTable.userId, userId));

      // Delete user settings
      await tx.delete(userSettings).where(eq(userSettings.userId, userId));

      // Finally delete the user (cascades will handle other relations)
      await tx.delete(userTable).where(eq(userTable.id, userId));
    });

    // Invalidate all user-related caches
    await this.invalidate(
      `user:${userId}:settings`,
      `user:${userId}:contacts`,
      `user:${userId}:calls`,
      `user:${userId}:notifications`
    );
  }

  /**
   * Change user password
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
    // Get user's account with password
    const accounts = await this.db
      .select()
      .from(accountTable)
      .where(eq(accountTable.userId, userId));

    const credentialAccount = accounts.find(acc => acc.providerId === "credential");

    if (!credentialAccount || !credentialAccount.password) {
      return { success: false, error: "No password set for this account. You may be using social login." };
    }

    // Verify current password using bcrypt
    const bcrypt = await import("bcryptjs");
    const isValid = await bcrypt.compare(currentPassword, credentialAccount.password);

    if (!isValid) {
      return { success: false, error: "Current password is incorrect" };
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update password
    await this.db
      .update(accountTable)
      .set({
        password: hashedPassword,
        updatedAt: new Date(),
      })
      .where(eq(accountTable.id, credentialAccount.id));

    return { success: true };
  }

  /**
   * Check if user has password auth (vs social login only)
   */
  async hasPasswordAuth(userId: string): Promise<boolean> {
    const accounts = await this.db
      .select()
      .from(accountTable)
      .where(eq(accountTable.userId, userId));

    return accounts.some(acc => acc.providerId === "credential" && acc.password);
  }

  /**
   * Get connected accounts (social logins)
   */
  async getConnectedAccounts(userId: string): Promise<{ provider: string; email?: string }[]> {
    const accounts = await this.db
      .select({
        providerId: accountTable.providerId,
        accountId: accountTable.accountId,
      })
      .from(accountTable)
      .where(eq(accountTable.userId, userId));

    return accounts
      .filter(acc => acc.providerId !== "credential")
      .map(acc => ({
        provider: acc.providerId,
        email: undefined, // Would need to store email from OAuth provider
      }));
  }

  private mapToUserSettings(settings: typeof userSettings.$inferSelect): UserSettings {
    return {
      emailNotifications: settings.emailNotifications,
      callInviteNotifications: settings.callInviteNotifications,
      contactRequestNotifications: settings.contactRequestNotifications,
      meetingReminderNotifications: settings.meetingReminderNotifications,
      muteOnJoin: settings.muteOnJoin,
      videoOffOnJoin: settings.videoOffOnJoin,
    };
  }
}

export const settingsService = new SettingsService();
