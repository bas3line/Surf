import { Hono } from "hono";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { calendarService, calendarProviderSchema } from "../../services/calendar/calendar.service";
import { authRateLimit } from "../../middleware/rate-limit.js";

// Secret for signing OAuth state (should come from env in production)
const STATE_SECRET = process.env.BETTER_AUTH_SECRET || "fallback-secret-change-me";

const calendarRoutes = new Hono();

/**
 * Generate a signed OAuth state parameter with HMAC
 * Includes nonce to prevent replay attacks
 */
function generateSecureState(userId: string): string {
  const nonce = randomBytes(16).toString("hex");
  const timestamp = Date.now();
  const payload = { userId, nonce, timestamp };
  const payloadStr = JSON.stringify(payload);
  const signature = createHmac("sha256", STATE_SECRET).update(payloadStr).digest("hex");
  return Buffer.from(JSON.stringify({ payload: payloadStr, signature })).toString("base64url");
}

/**
 * Verify and decode a signed OAuth state parameter
 * Returns null if invalid or expired (10 minute window)
 */
function verifySecureState(state: string): { userId: string } | null {
  try {
    const decoded = JSON.parse(Buffer.from(state, "base64url").toString());
    const { payload: payloadStr, signature } = decoded;

    // Verify signature using timing-safe comparison
    const expectedSignature = createHmac("sha256", STATE_SECRET).update(payloadStr).digest("hex");
    const sigBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expectedSignature, "hex");

    if (sigBuffer.length !== expectedBuffer.length || !timingSafeEqual(sigBuffer, expectedBuffer)) {
      return null;
    }

    const payload = JSON.parse(payloadStr);

    // Check timestamp (10 minute window)
    const MAX_AGE_MS = 10 * 60 * 1000;
    if (Date.now() - payload.timestamp > MAX_AGE_MS) {
      return null;
    }

    return { userId: payload.userId };
  } catch {
    return null;
  }
}

// Get auth URL for calendar provider
calendarRoutes.get(
  "/auth/:provider",
  zValidator(
    "param",
    z.object({
      provider: calendarProviderSchema,
    })
  ),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const { provider } = c.req.valid("param");
      const redirectUri = `${process.env.BACKEND_URL}/api/calendar/callback/${provider}`;
      const state = generateSecureState(user.id);

      let authUrl: string;
      if (provider === "google") {
        authUrl = calendarService.getGoogleAuthUrl(redirectUri, state);
      } else {
        authUrl = calendarService.getOutlookAuthUrl(redirectUri, state);
      }

      return c.json({ authUrl });
    } catch (error) {
      console.error("Error generating auth URL:", error);
      return c.json({ error: "Failed to generate auth URL" }, 500);
    }
  }
);

// OAuth callback for Google Calendar (rate limited to prevent brute force)
calendarRoutes.get("/callback/google", authRateLimit, async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");
  const error = c.req.query("error");

  if (error) {
    return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=${error}`);
  }

  if (!code || !state) {
    return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=missing_params`);
  }

  try {
    // Verify signed state parameter
    const stateData = verifySecureState(state);
    if (!stateData) {
      console.error("Invalid or expired OAuth state");
      return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=invalid_state`);
    }

    const { userId } = stateData;

    const redirectUri = `${process.env.BACKEND_URL}/api/calendar/callback/google`;

    const tokens = await calendarService.exchangeGoogleCode(code, redirectUri);

    // Get user email from Google with error handling
    const userInfoResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
      },
    });
    if (!userInfoResponse.ok) {
      console.error("Failed to get Google user info:", userInfoResponse.status);
      return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=user_info_failed`);
    }
    const userInfo = await userInfoResponse.json();

    await calendarService.saveConnection(
      userId,
      "google",
      {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresIn: tokens.expires_in,
      },
      userInfo.email
    );

    return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_connected=google`);
  } catch (err) {
    console.error("Error handling Google callback:", err);
    return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=connection_failed`);
  }
});

// OAuth callback for Outlook Calendar (rate limited to prevent brute force)
calendarRoutes.get("/callback/outlook", authRateLimit, async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");
  const error = c.req.query("error");

  if (error) {
    return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=${error}`);
  }

  if (!code || !state) {
    return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=missing_params`);
  }

  try {
    // Verify signed state parameter
    const stateData = verifySecureState(state);
    if (!stateData) {
      console.error("Invalid or expired OAuth state");
      return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=invalid_state`);
    }

    const { userId } = stateData;

    const redirectUri = `${process.env.BACKEND_URL}/api/calendar/callback/outlook`;

    const tokens = await calendarService.exchangeOutlookCode(code, redirectUri);

    // Get user email from Microsoft Graph with error handling
    const userInfoResponse = await fetch("https://graph.microsoft.com/v1.0/me", {
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
      },
    });
    if (!userInfoResponse.ok) {
      console.error("Failed to get Outlook user info:", userInfoResponse.status);
      return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=user_info_failed`);
    }
    const userInfo = await userInfoResponse.json();

    await calendarService.saveConnection(
      userId,
      "outlook",
      {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresIn: tokens.expires_in,
      },
      userInfo.mail || userInfo.userPrincipalName
    );

    return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_connected=outlook`);
  } catch (err) {
    console.error("Error handling Outlook callback:", err);
    return c.redirect(`${process.env.FRONTEND_URL}/settings?calendar_error=connection_failed`);
  }
});

// Get user's calendar connections
calendarRoutes.get("/connections", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const connections = await calendarService.getConnections(user.id);
    return c.json({ connections });
  } catch (error) {
    console.error("Error fetching calendar connections:", error);
    return c.json({ error: "Failed to fetch calendar connections" }, 500);
  }
});

// Delete a calendar connection
calendarRoutes.delete("/connections/:connectionId", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const connectionId = c.req.param("connectionId");
    const deleted = await calendarService.deleteConnection(connectionId, user.id);

    if (!deleted) {
      return c.json({ error: "Connection not found" }, 404);
    }

    return c.json({ success: true });
  } catch (error) {
    console.error("Error deleting calendar connection:", error);
    return c.json({ error: "Failed to delete calendar connection" }, 500);
  }
});

// Sync calendar events
calendarRoutes.post("/connections/:connectionId/sync", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const connectionId = c.req.param("connectionId");
    const syncedCount = await calendarService.syncCalendarEvents(connectionId, user.id);
    return c.json({ success: true, syncedCount });
  } catch (error) {
    console.error("Error syncing calendar:", error);
    return c.json({ error: "Failed to sync calendar" }, 500);
  }
});

// Get synced calendar events
calendarRoutes.get(
  "/events",
  zValidator(
    "query",
    z.object({
      startDate: z.string().datetime(),
      endDate: z.string().datetime(),
    })
  ),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const { startDate, endDate } = c.req.valid("query");
      const events = await calendarService.getSyncedEvents(
        user.id,
        new Date(startDate),
        new Date(endDate)
      );
      return c.json({ events });
    } catch (error) {
      console.error("Error fetching synced events:", error);
      return c.json({ error: "Failed to fetch synced events" }, 500);
    }
  }
);

// Export meeting to calendar
calendarRoutes.post(
  "/export",
  zValidator(
    "json",
    z.object({
      connectionId: z.string(),
      meetingId: z.string(),
    })
  ),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const { connectionId, meetingId } = c.req.valid("json");
      const externalEventId = await calendarService.exportMeetingToCalendar(
        user.id,
        connectionId,
        meetingId
      );
      return c.json({ success: true, externalEventId });
    } catch (error) {
      console.error("Error exporting meeting to calendar:", error);
      return c.json({ error: "Failed to export meeting to calendar" }, 500);
    }
  }
);

export default calendarRoutes;
