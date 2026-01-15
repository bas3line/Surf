import { Hono } from "hono";
import type { ReqVariables } from "../../index.js";
import { notificationService } from "../../services/notification/notification.service.js";

const notificationsRoutes = new Hono<{ Variables: ReqVariables }>();

/**
 * GET / - Get notifications for authenticated user
 */
notificationsRoutes.get("/", async (c) => {
  const user = c.get("user");

  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const notifications = await notificationService.getUserNotifications(user.id);
    return c.json({ notifications });
  } catch (error) {
    console.error("[GET /notifications] Error:", error);
    return c.json({ message: "An unexpected error occurred." }, 500);
  }
});

export default notificationsRoutes;
