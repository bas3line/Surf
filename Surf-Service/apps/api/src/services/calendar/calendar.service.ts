import {
  calendarConnections,
  syncedCalendarEvents,
  scheduledMeetings,
  calls,
} from "@surf/db/schema";
import { eq, and, gte, lte, desc, inArray } from "drizzle-orm";
import { z } from "zod";
import { FullService, ServiceError } from "../base.service";
import { encrypt, decrypt } from "../../lib/encryption.js";

export const calendarProviderSchema = z.enum(["google", "outlook"]);
export type CalendarProvider = z.infer<typeof calendarProviderSchema>;

interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  allDay: boolean;
  location?: string;
  meetingUrl?: string;
  attendees?: string[];
}

interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
  scope: string;
}

interface OutlookTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
}

/**
 * Calendar Service
 * Manages calendar integrations with Google and Outlook
 * Uses FullService for infrastructure capabilities
 */
export class CalendarService extends FullService {

  // Google Calendar Integration
  getGoogleAuthUrl(redirectUri: string, state: string): string {
    const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
    if (!clientId) {
      throw ServiceError.badRequest("Google Calendar client ID not configured");
    }

    const scopes = [
      "https://www.googleapis.com/auth/calendar.readonly",
      "https://www.googleapis.com/auth/calendar.events",
    ];

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: scopes.join(" "),
      access_type: "offline",
      prompt: "consent",
      state,
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async exchangeGoogleCode(code: string, redirectUri: string): Promise<GoogleTokenResponse> {
    const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw ServiceError.badRequest("Google Calendar credentials not configured");
    }

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw ServiceError.badRequest(`Failed to exchange Google code: ${error}`);
    }

    return response.json();
  }

  async refreshGoogleToken(refreshToken: string): Promise<GoogleTokenResponse> {
    const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw ServiceError.badRequest("Google Calendar credentials not configured");
    }

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!response.ok) {
      throw ServiceError.badRequest("Failed to refresh Google token");
    }

    return response.json();
  }

  async fetchGoogleCalendarEvents(
    accessToken: string,
    timeMin: Date,
    timeMax: Date
  ): Promise<CalendarEvent[]> {
    const params = new URLSearchParams({
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "250",
    });

    const response = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      throw ServiceError.badRequest("Failed to fetch Google Calendar events");
    }

    const data = await response.json();

    return data.items.map((item: any) => ({
      id: item.id,
      title: item.summary || "Untitled Event",
      description: item.description,
      startTime: new Date(item.start.dateTime || item.start.date),
      endTime: new Date(item.end.dateTime || item.end.date),
      allDay: !!item.start.date,
      location: item.location,
      meetingUrl: item.hangoutLink || item.conferenceData?.entryPoints?.[0]?.uri,
      attendees: item.attendees?.map((a: any) => a.email) || [],
    }));
  }

  async createGoogleCalendarEvent(
    accessToken: string,
    event: {
      title: string;
      description?: string;
      startTime: Date;
      endTime: Date;
      attendees?: string[];
      meetingUrl?: string;
    }
  ): Promise<string> {
    const eventData: any = {
      summary: event.title,
      description: event.description,
      start: {
        dateTime: event.startTime.toISOString(),
        timeZone: "UTC",
      },
      end: {
        dateTime: event.endTime.toISOString(),
        timeZone: "UTC",
      },
    };

    if (event.attendees && event.attendees.length > 0) {
      eventData.attendees = event.attendees.map((email) => ({ email }));
    }

    if (event.meetingUrl) {
      eventData.description = `${event.description || ""}\n\nJoin meeting: ${event.meetingUrl}`;
    }

    const response = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(eventData),
      }
    );

    if (!response.ok) {
      throw ServiceError.badRequest("Failed to create Google Calendar event");
    }

    const data = await response.json();
    return data.id;
  }

  // Outlook Calendar Integration
  getOutlookAuthUrl(redirectUri: string, state: string): string {
    const clientId = process.env.OUTLOOK_CLIENT_ID;
    if (!clientId) {
      throw ServiceError.badRequest("Outlook client ID not configured");
    }

    const scopes = [
      "openid",
      "profile",
      "email",
      "offline_access",
      "Calendars.ReadWrite",
    ];

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: scopes.join(" "),
      response_mode: "query",
      state,
    });

    return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
  }

  async exchangeOutlookCode(code: string, redirectUri: string): Promise<OutlookTokenResponse> {
    const clientId = process.env.OUTLOOK_CLIENT_ID;
    const clientSecret = process.env.OUTLOOK_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw ServiceError.badRequest("Outlook credentials not configured");
    }

    const response = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw ServiceError.badRequest(`Failed to exchange Outlook code: ${error}`);
    }

    return response.json();
  }

  async refreshOutlookToken(refreshToken: string): Promise<OutlookTokenResponse> {
    const clientId = process.env.OUTLOOK_CLIENT_ID;
    const clientSecret = process.env.OUTLOOK_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw ServiceError.badRequest("Outlook credentials not configured");
    }

    const response = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!response.ok) {
      throw ServiceError.badRequest("Failed to refresh Outlook token");
    }

    return response.json();
  }

  async fetchOutlookCalendarEvents(
    accessToken: string,
    timeMin: Date,
    timeMax: Date
  ): Promise<CalendarEvent[]> {
    const params = new URLSearchParams({
      startDateTime: timeMin.toISOString(),
      endDateTime: timeMax.toISOString(),
      $orderby: "start/dateTime",
      $top: "250",
    });

    const response = await fetch(
      `https://graph.microsoft.com/v1.0/me/calendarView?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      throw ServiceError.badRequest("Failed to fetch Outlook Calendar events");
    }

    const data = await response.json();

    return data.value.map((item: any) => ({
      id: item.id,
      title: item.subject || "Untitled Event",
      description: item.bodyPreview,
      startTime: new Date(item.start.dateTime + "Z"),
      endTime: new Date(item.end.dateTime + "Z"),
      allDay: item.isAllDay,
      location: item.location?.displayName,
      meetingUrl: item.onlineMeeting?.joinUrl,
      attendees: item.attendees?.map((a: any) => a.emailAddress.address) || [],
    }));
  }

  async createOutlookCalendarEvent(
    accessToken: string,
    event: {
      title: string;
      description?: string;
      startTime: Date;
      endTime: Date;
      attendees?: string[];
      meetingUrl?: string;
    }
  ): Promise<string> {
    const eventData: any = {
      subject: event.title,
      body: {
        contentType: "HTML",
        content: event.meetingUrl
          ? `${event.description || ""}<br/><br/><a href="${event.meetingUrl}">Join meeting</a>`
          : event.description || "",
      },
      start: {
        dateTime: event.startTime.toISOString().replace("Z", ""),
        timeZone: "UTC",
      },
      end: {
        dateTime: event.endTime.toISOString().replace("Z", ""),
        timeZone: "UTC",
      },
    };

    if (event.attendees && event.attendees.length > 0) {
      eventData.attendees = event.attendees.map((email) => ({
        emailAddress: { address: email },
        type: "required",
      }));
    }

    const response = await fetch("https://graph.microsoft.com/v1.0/me/events", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(eventData),
    });

    if (!response.ok) {
      throw ServiceError.badRequest("Failed to create Outlook Calendar event");
    }

    const data = await response.json();
    return data.id;
  }

  // Database operations
  async saveConnection(
    userId: string,
    provider: CalendarProvider,
    tokens: { accessToken: string; refreshToken?: string; expiresIn: number },
    email?: string
  ): Promise<string> {
    const expiresAt = new Date(Date.now() + tokens.expiresIn * 1000);

    // Encrypt tokens before storing
    const encryptedAccessToken = encrypt(tokens.accessToken);
    const encryptedRefreshToken = tokens.refreshToken ? encrypt(tokens.refreshToken) : undefined;

    const existing = await this.db
      .select()
      .from(calendarConnections)
      .where(
        and(
          eq(calendarConnections.userId, userId),
          eq(calendarConnections.provider, provider)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      const existingConnection = existing[0]!;
      await this.db
        .update(calendarConnections)
        .set({
          accessToken: encryptedAccessToken,
          refreshToken: encryptedRefreshToken || existingConnection.refreshToken,
          tokenExpiresAt: expiresAt,
          email,
          syncStatus: "active",
          syncError: null,
          updatedAt: new Date(),
        })
        .where(eq(calendarConnections.id, existingConnection.id));

      // Emit calendar connected event
      await this.emit("surf.calendar.connected", {
        userId,
        provider,
        connectionId: existingConnection.id,
      }, { userId });

      return existingConnection.id;
    }

    const [inserted] = await this.db
      .insert(calendarConnections)
      .values({
        userId,
        provider,
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        tokenExpiresAt: expiresAt,
        email,
        syncStatus: "active",
      })
      .returning({ id: calendarConnections.id });

    // Emit calendar connected event
    await this.emit("surf.calendar.connected", {
      userId,
      provider,
      connectionId: inserted!.id,
    }, { userId });

    return inserted!.id;
  }

  async getConnections(userId: string) {
    return this.db
      .select({
        id: calendarConnections.id,
        provider: calendarConnections.provider,
        email: calendarConnections.email,
        syncStatus: calendarConnections.syncStatus,
        lastSyncAt: calendarConnections.lastSyncAt,
        syncError: calendarConnections.syncError,
        createdAt: calendarConnections.createdAt,
      })
      .from(calendarConnections)
      .where(eq(calendarConnections.userId, userId))
      .orderBy(desc(calendarConnections.createdAt));
  }

  async getConnection(connectionId: string, userId: string) {
    const result = await this.db
      .select()
      .from(calendarConnections)
      .where(
        and(
          eq(calendarConnections.id, connectionId),
          eq(calendarConnections.userId, userId)
        )
      )
      .limit(1);

    return result[0] || null;
  }

  async deleteConnection(connectionId: string, userId: string): Promise<boolean> {
    const result = await this.db
      .delete(calendarConnections)
      .where(
        and(
          eq(calendarConnections.id, connectionId),
          eq(calendarConnections.userId, userId)
        )
      )
      .returning({ id: calendarConnections.id });

    if (result.length > 0) {
      // Emit calendar disconnected event
      await this.emit("surf.calendar.disconnected", {
        userId,
        connectionId,
      }, { userId });
    }

    return result.length > 0;
  }

  async getValidAccessToken(connection: typeof calendarConnections.$inferSelect): Promise<string> {
    const now = new Date();
    const bufferTime = 5 * 60 * 1000; // 5 minutes buffer

    // Decrypt access token before returning
    if (connection.tokenExpiresAt && connection.tokenExpiresAt.getTime() > now.getTime() + bufferTime) {
      return decrypt(connection.accessToken);
    }

    if (!connection.refreshToken) {
      await this.db
        .update(calendarConnections)
        .set({
          syncStatus: "error",
          syncError: "Refresh token not available",
          updatedAt: new Date(),
        })
        .where(eq(calendarConnections.id, connection.id));

      throw ServiceError.badRequest("Refresh token not available");
    }

    try {
      // Decrypt refresh token before using
      const decryptedRefreshToken = decrypt(connection.refreshToken);

      let tokens;
      if (connection.provider === "google") {
        tokens = await this.refreshGoogleToken(decryptedRefreshToken);
      } else {
        tokens = await this.refreshOutlookToken(decryptedRefreshToken);
      }

      const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);

      // Encrypt new tokens before storing
      const encryptedAccessToken = encrypt(tokens.access_token);
      const encryptedRefreshToken = tokens.refresh_token
        ? encrypt(tokens.refresh_token)
        : connection.refreshToken;

      await this.db
        .update(calendarConnections)
        .set({
          accessToken: encryptedAccessToken,
          refreshToken: encryptedRefreshToken,
          tokenExpiresAt: expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(calendarConnections.id, connection.id));

      return tokens.access_token;
    } catch (error) {
      await this.db
        .update(calendarConnections)
        .set({
          syncStatus: "error",
          syncError: "Failed to refresh token",
          updatedAt: new Date(),
        })
        .where(eq(calendarConnections.id, connection.id));

      throw error;
    }
  }

  async syncCalendarEvents(connectionId: string, userId: string): Promise<number> {
    const connection = await this.getConnection(connectionId, userId);
    if (!connection) {
      throw ServiceError.notFound("Calendar connection", connectionId);
    }

    const accessToken = await this.getValidAccessToken(connection);

    const now = new Date();
    const timeMin = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000); // 30 days ago
    const timeMax = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000); // 90 days ahead

    let events: CalendarEvent[];
    if (connection.provider === "google") {
      events = await this.fetchGoogleCalendarEvents(accessToken, timeMin, timeMax);
    } else {
      events = await this.fetchOutlookCalendarEvents(accessToken, timeMin, timeMax);
    }

    // Upsert events
    for (const event of events) {
      await this.db
        .insert(syncedCalendarEvents)
        .values({
          connectionId,
          externalEventId: event.id,
          title: event.title,
          description: event.description,
          startTime: event.startTime,
          endTime: event.endTime,
          allDay: event.allDay,
          location: event.location,
          meetingUrl: event.meetingUrl,
          attendees: event.attendees ? JSON.stringify(event.attendees) : null,
          syncedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [syncedCalendarEvents.connectionId, syncedCalendarEvents.externalEventId],
          set: {
            title: event.title,
            description: event.description,
            startTime: event.startTime,
            endTime: event.endTime,
            allDay: event.allDay,
            location: event.location,
            meetingUrl: event.meetingUrl,
            attendees: event.attendees ? JSON.stringify(event.attendees) : null,
            syncedAt: new Date(),
            updatedAt: new Date(),
          },
        });
    }

    // Update connection last sync time
    await this.db
      .update(calendarConnections)
      .set({
        lastSyncAt: new Date(),
        syncStatus: "active",
        syncError: null,
        updatedAt: new Date(),
      })
      .where(eq(calendarConnections.id, connectionId));

    // Emit calendar synced event
    await this.emit("surf.calendar.synced", {
      userId,
      connectionId,
      eventCount: events.length,
    }, { userId });

    return events.length;
  }

  async getSyncedEvents(
    userId: string,
    startDate: Date,
    endDate: Date
  ) {
    const connections = await this.db
      .select({ id: calendarConnections.id })
      .from(calendarConnections)
      .where(eq(calendarConnections.userId, userId));

    if (connections.length === 0) {
      return [];
    }

    const connectionIds = connections.map((c) => c.id);

    return this.db
      .select({
        id: syncedCalendarEvents.id,
        title: syncedCalendarEvents.title,
        description: syncedCalendarEvents.description,
        startTime: syncedCalendarEvents.startTime,
        endTime: syncedCalendarEvents.endTime,
        allDay: syncedCalendarEvents.allDay,
        location: syncedCalendarEvents.location,
        meetingUrl: syncedCalendarEvents.meetingUrl,
        attendees: syncedCalendarEvents.attendees,
        provider: calendarConnections.provider,
        externalEventId: syncedCalendarEvents.externalEventId,
      })
      .from(syncedCalendarEvents)
      .innerJoin(calendarConnections, eq(syncedCalendarEvents.connectionId, calendarConnections.id))
      .where(
        and(
          inArray(syncedCalendarEvents.connectionId, connectionIds),
          gte(syncedCalendarEvents.startTime, startDate),
          lte(syncedCalendarEvents.startTime, endDate)
        )
      )
      .orderBy(syncedCalendarEvents.startTime);
  }

  async exportMeetingToCalendar(
    userId: string,
    connectionId: string,
    meetingId: string
  ): Promise<string> {
    const connection = await this.getConnection(connectionId, userId);
    if (!connection) {
      throw ServiceError.notFound("Calendar connection", connectionId);
    }

    const meeting = await this.db
      .select({
        title: scheduledMeetings.title,
        description: scheduledMeetings.description,
        scheduledAt: scheduledMeetings.scheduledAt,
        duration: scheduledMeetings.duration,
        inviteeEmail: scheduledMeetings.inviteeEmail,
        callId: scheduledMeetings.callId,
      })
      .from(scheduledMeetings)
      .where(eq(scheduledMeetings.id, meetingId))
      .limit(1);

    if (meeting.length === 0) {
      throw ServiceError.notFound("Meeting", meetingId);
    }

    const meetingData = meeting[0]!;
    const accessToken = await this.getValidAccessToken(connection);

    const meetingUrl = meetingData.callId
      ? `${process.env.FRONTEND_URL}/call/${meetingData.callId}`
      : undefined;

    const endTime = new Date(meetingData.scheduledAt.getTime() + meetingData.duration * 60000);

    const eventData = {
      title: meetingData.title,
      description: meetingData.description || undefined,
      startTime: meetingData.scheduledAt,
      endTime,
      attendees: [meetingData.inviteeEmail],
      meetingUrl,
    };

    let externalEventId: string;
    if (connection.provider === "google") {
      externalEventId = await this.createGoogleCalendarEvent(accessToken, eventData);
    } else {
      externalEventId = await this.createOutlookCalendarEvent(accessToken, eventData);
    }

    return externalEventId;
  }
}

export const calendarService = new CalendarService();
