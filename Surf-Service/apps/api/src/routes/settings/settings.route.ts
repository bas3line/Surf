import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { settingsService } from "../../services/settings/settings.service.js";

const settingsRoutes = new Hono<{ Variables: ReqVariables }>();

const updateSettingsSchema = z.object({
  emailNotifications: z.boolean().optional(),
  callInviteNotifications: z.boolean().optional(),
  contactRequestNotifications: z.boolean().optional(),
  meetingReminderNotifications: z.boolean().optional(),
  muteOnJoin: z.boolean().optional(),
  videoOffOnJoin: z.boolean().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128, "Password is too long"),
});

const deleteAccountSchema = z.object({
  confirmText: z.literal("DELETE MY ACCOUNT"),
});

/**
 * GET / - Get user settings
 */
settingsRoutes.get("/", async (c) => {
  const user = c.get("user");

  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const settings = await settingsService.getUserSettings(user.id);
    return c.json({ settings });
  } catch (error) {
    console.error("[GET /settings] Error:", error);
    return c.json({ message: "An unexpected error occurred." }, 500);
  }
});

/**
 * PATCH / - Update user settings
 */
settingsRoutes.patch("/", async (c) => {
  const user = c.get("user");

  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const result = updateSettingsSchema.safeParse(body);

    if (!result.success) {
      return c.json(
        { message: result.error.errors[0]?.message || "Invalid input" },
        400
      );
    }

    const settings = await settingsService.updateUserSettings(user.id, result.data);
    return c.json({ settings, message: "Settings updated successfully" });
  } catch (error) {
    console.error("[PATCH /settings] Error:", error);
    return c.json({ message: "An unexpected error occurred." }, 500);
  }
});

/**
 * GET /account - Get account information (has password, connected accounts)
 */
settingsRoutes.get("/account", async (c) => {
  const user = c.get("user");

  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const [hasPassword, connectedAccounts] = await Promise.all([
      settingsService.hasPasswordAuth(user.id),
      settingsService.getConnectedAccounts(user.id),
    ]);

    return c.json({
      hasPassword,
      connectedAccounts,
    });
  } catch (error) {
    console.error("[GET /settings/account] Error:", error);
    return c.json({ message: "An unexpected error occurred." }, 500);
  }
});

/**
 * POST /change-password - Change user password
 */
settingsRoutes.post("/change-password", async (c) => {
  const user = c.get("user");

  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const result = changePasswordSchema.safeParse(body);

    if (!result.success) {
      return c.json(
        { message: result.error.errors[0]?.message || "Invalid input" },
        400
      );
    }

    const { currentPassword, newPassword } = result.data;
    const changeResult = await settingsService.changePassword(user.id, currentPassword, newPassword);

    if (!changeResult.success) {
      return c.json({ message: changeResult.error }, 400);
    }

    return c.json({ message: "Password changed successfully" });
  } catch (error) {
    console.error("[POST /settings/change-password] Error:", error);
    return c.json({ message: "An unexpected error occurred." }, 500);
  }
});

/**
 * DELETE /account - Delete user account
 */
settingsRoutes.delete("/account", async (c) => {
  const user = c.get("user");

  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const result = deleteAccountSchema.safeParse(body);

    if (!result.success) {
      return c.json(
        { message: "Please type 'DELETE MY ACCOUNT' to confirm" },
        400
      );
    }

    await settingsService.deleteUserAccount(user.id);
    return c.json({ message: "Account deleted successfully" });
  } catch (error) {
    console.error("[DELETE /settings/account] Error:", error);
    return c.json({ message: "An unexpected error occurred." }, 500);
  }
});

export default settingsRoutes;
