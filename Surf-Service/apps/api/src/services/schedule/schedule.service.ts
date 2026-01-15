import {
  scheduledMeetings,
  user as userTable,
  notifications,
  calls,
} from "@surf/db/schema";
import { eq, and, desc, gte } from "drizzle-orm";
import { emailService } from "@/services/email/email.service";
import { env } from "@/config/env";
import { FullService, ServiceError } from "../base.service";

type RecurrencePattern = "none" | "daily" | "weekly" | "biweekly" | "monthly";

/**
 * Schedule Service
 * Manages scheduled meetings with event publishing and caching
 * Uses FullService for all infrastructure capabilities
 */
export class ScheduleService extends FullService {
  /**
   * Generate a random 6-character meeting code
   */
  private generateMeetingCode(): string {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * Generate unique call ID for the meeting
   */
  private async generateUniqueCallId(): Promise<string> {
    let callId;
    let exists = true;
    while (exists) {
      callId = this.generateMeetingCode();
      const found = await this.db.select().from(calls).where(eq(calls.id, callId));
      exists = found.length > 0;
    }
    return callId!;
  }

  /**
   * Format duration to human readable string
   */
  private formatDuration(minutes: number): string {
    if (minutes < 60) return `${minutes} minutes`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (mins === 0) return hours === 1 ? "1 hour" : `${hours} hours`;
    return `${hours}h ${mins}m`;
  }

  /**
   * Calculate next occurrence date based on recurrence pattern
   */
  private calculateNextOccurrence(date: Date, pattern: RecurrencePattern): Date {
    const next = new Date(date);
    switch (pattern) {
      case "daily":
        next.setDate(next.getDate() + 1);
        break;
      case "weekly":
        next.setDate(next.getDate() + 7);
        break;
      case "biweekly":
        next.setDate(next.getDate() + 14);
        break;
      case "monthly":
        next.setMonth(next.getMonth() + 1);
        break;
      default:
        return next;
    }
    return next;
  }

  /**
   * Generate occurrences for recurring meeting
   */
  private async generateRecurringOccurrences(data: {
    parentMeetingId: string;
    title: string;
    description?: string;
    startDate: Date;
    duration: number;
    creatorId: string;
    inviteeEmail: string;
    inviteeId: string | null;
    recurrencePattern: RecurrencePattern;
    recurrenceEndDate: Date;
  }) {
    const occurrences: any[] = [];
    let currentDate = this.calculateNextOccurrence(data.startDate, data.recurrencePattern);

    while (currentDate <= data.recurrenceEndDate) {
      const callId = await this.generateUniqueCallId();

      // Create call for this occurrence
      await this.db.insert(calls).values({
        id: callId,
        name: data.title,
        creatorId: data.creatorId,
        createdAt: new Date(),
      });

      occurrences.push({
        title: data.title,
        description: data.description,
        scheduledAt: new Date(currentDate),
        duration: data.duration,
        creatorId: data.creatorId,
        inviteeEmail: data.inviteeEmail,
        inviteeId: data.inviteeId,
        callId,
        recurrencePattern: data.recurrencePattern,
        recurrenceEndDate: data.recurrenceEndDate,
        parentMeetingId: data.parentMeetingId,
        emailSent: false,
        createdAt: new Date(),
      });

      currentDate = this.calculateNextOccurrence(currentDate, data.recurrencePattern);
    }

    if (occurrences.length > 0) {
      await this.db.insert(scheduledMeetings).values(occurrences);
    }

    return occurrences.length;
  }

  /**
   * Schedule a new meeting and send email invitation
   */
  async scheduleMeeting(data: {
    title: string;
    description?: string;
    scheduledAt: Date;
    duration: number;
    creatorId: string;
    creatorName: string;
    creatorEmail: string;
    inviteeEmail: string;
    timezone?: string;
    recurrencePattern?: RecurrencePattern;
    recurrenceEndDate?: Date;
  }) {
    const {
      title,
      description,
      scheduledAt,
      duration,
      creatorId,
      creatorName,
      inviteeEmail,
      timezone = "UTC",
      recurrencePattern = "none",
      recurrenceEndDate,
    } = data;

    // Validate scheduled time is in the future
    if (scheduledAt <= new Date()) {
      throw ServiceError.badRequest("Meeting must be scheduled in the future");
    }

    // Validate recurrence settings before starting transaction
    if (recurrencePattern !== "none" && !recurrenceEndDate) {
      throw ServiceError.badRequest("Recurrence end date is required for recurring meetings");
    }

    if (recurrenceEndDate && recurrenceEndDate <= scheduledAt) {
      throw ServiceError.badRequest("Recurrence end date must be after the meeting start date");
    }

    // Check if invitee is a registered user
    const invitee = await this.db
      .select()
      .from(userTable)
      .where(eq(userTable.email, inviteeEmail))
      .limit(1);

    const inviteeId = invitee.length > 0 ? invitee[0]!.id : null;

    // Generate a unique call ID for the meeting link
    const callId = await this.generateUniqueCallId();

    // Use transaction to ensure call and meeting are created atomically
    const { meeting, occurrenceCount } = await this.withTransaction(async (tx) => {
      // Create the call entry
      await tx.insert(calls).values({
        id: callId,
        name: title,
        creatorId,
        createdAt: new Date(),
      });

      // Create the scheduled meeting
      const [newMeeting] = await tx
        .insert(scheduledMeetings)
        .values({
          title,
          description,
          scheduledAt,
          duration,
          creatorId,
          inviteeEmail,
          inviteeId,
          callId,
          emailSent: false,
          recurrencePattern,
          recurrenceEndDate: recurrenceEndDate || null,
          createdAt: new Date(),
        })
        .returning();

      // Create notification for invitee if they're a registered user
      if (inviteeId) {
        await tx.insert(notifications).values({
          id: crypto.randomUUID(),
          userId: inviteeId,
          message: `${creatorName} scheduled a meeting with you: ${title}`,
          type: "schedule",
          callId,
          createdAt: new Date(),
        });
      }

      // Generate recurring occurrences if needed (within transaction)
      let count = 0;
      if (recurrencePattern !== "none" && recurrenceEndDate) {
        const occurrences: any[] = [];
        let currentDate = this.calculateNextOccurrence(scheduledAt, recurrencePattern);

        while (currentDate <= recurrenceEndDate) {
          const occCallId = await this.generateUniqueCallId();

          // Create call for this occurrence
          await tx.insert(calls).values({
            id: occCallId,
            name: title,
            creatorId,
            createdAt: new Date(),
          });

          occurrences.push({
            title,
            description,
            scheduledAt: new Date(currentDate),
            duration,
            creatorId,
            inviteeEmail,
            inviteeId,
            callId: occCallId,
            recurrencePattern,
            recurrenceEndDate,
            parentMeetingId: newMeeting!.id,
            emailSent: false,
            createdAt: new Date(),
          });

          currentDate = this.calculateNextOccurrence(currentDate, recurrencePattern);
        }

        if (occurrences.length > 0) {
          await tx.insert(scheduledMeetings).values(occurrences);
        }
        count = occurrences.length;
      }

      return { meeting: newMeeting!, occurrenceCount: count };
    });

    // Format the meeting date/time for email (outside transaction)
    const formattedDate = scheduledAt.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: timezone,
    });
    const formattedTime = scheduledAt.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: timezone,
    });

    const meetingLink = `${env.FRONTEND_URL}/app/call/${callId}`;

    const result = await emailService.sendMeetingInvitation({
      to: inviteeEmail,
      title,
      description,
      formattedDate,
      formattedTime,
      duration: this.formatDuration(duration),
      creatorName,
      meetingLink,
      userId: creatorId,
    });

    if (result.success) {
      await this.db
        .update(scheduledMeetings)
        .set({ emailSent: true })
        .where(eq(scheduledMeetings.id, meeting.id));

      // Emit meeting scheduled event
      await this.emit("surf.meeting.scheduled", {
        meetingId: meeting.id,
        callId,
        creatorId,
        inviteeEmail,
        scheduledAt,
        isRecurring: recurrencePattern !== "none",
      }, { userId: creatorId });
    } else {
      console.error("[ScheduleService] Email send failed for meeting creation:", result.error);
    }

    return {
      success: true,
      meeting: { ...meeting, emailSent: result.success, callId },
      meetingLink,
      isRecurring: recurrencePattern !== "none",
      occurrenceCount: occurrenceCount + 1, // +1 for the first meeting
      emailError: result.success ? undefined : result.error,
    };
  }

  /**
   * Get all scheduled meetings for a user (as creator or invitee)
   */
  async getScheduledMeetings(userId: string, filter?: "upcoming" | "past" | "all") {
    const userRecord = await this.db
      .select()
      .from(userTable)
      .where(eq(userTable.id, userId))
      .limit(1);

    if (!userRecord.length) {
      throw ServiceError.notFound("User", userId);
    }

    const userEmail = userRecord[0]!.email;
    const now = new Date();

    // Build date filter condition
    const dateCondition = filter === "upcoming"
      ? gte(scheduledMeetings.scheduledAt, now)
      : filter === "past"
        ? undefined // We'll filter manually for past
        : undefined;

    // Get meetings where user is creator
    let createdQuery = this.db
      .select({
        id: scheduledMeetings.id,
        title: scheduledMeetings.title,
        description: scheduledMeetings.description,
        scheduledAt: scheduledMeetings.scheduledAt,
        duration: scheduledMeetings.duration,
        inviteeEmail: scheduledMeetings.inviteeEmail,
        inviteeId: scheduledMeetings.inviteeId,
        callId: scheduledMeetings.callId,
        emailSent: scheduledMeetings.emailSent,
        createdAt: scheduledMeetings.createdAt,
      })
      .from(scheduledMeetings)
      .where(
        dateCondition
          ? and(eq(scheduledMeetings.creatorId, userId), dateCondition)
          : eq(scheduledMeetings.creatorId, userId)
      )
      .orderBy(desc(scheduledMeetings.scheduledAt));

    const createdMeetings = await createdQuery;

    // Get invitee names for created meetings
    const createdWithInvitee = await Promise.all(
      createdMeetings.map(async (meeting) => {
        let inviteeName = null;
        if (meeting.inviteeId) {
          const invitee = await this.db
            .select({ name: userTable.name })
            .from(userTable)
            .where(eq(userTable.id, meeting.inviteeId))
            .limit(1);
          inviteeName = invitee[0]?.name || null;
        }

        return {
          ...meeting,
          inviteeName,
          role: "creator" as const,
          meetingLink: meeting.callId ? `${env.FRONTEND_URL}/app/call/${meeting.callId}` : null,
          isUpcoming: new Date(meeting.scheduledAt) > now,
        };
      })
    );

    // Get meetings where user is invitee
    let invitedQuery = this.db
      .select({
        id: scheduledMeetings.id,
        title: scheduledMeetings.title,
        description: scheduledMeetings.description,
        scheduledAt: scheduledMeetings.scheduledAt,
        duration: scheduledMeetings.duration,
        creatorId: scheduledMeetings.creatorId,
        callId: scheduledMeetings.callId,
        emailSent: scheduledMeetings.emailSent,
        createdAt: scheduledMeetings.createdAt,
      })
      .from(scheduledMeetings)
      .where(
        dateCondition
          ? and(eq(scheduledMeetings.inviteeEmail, userEmail), dateCondition)
          : eq(scheduledMeetings.inviteeEmail, userEmail)
      )
      .orderBy(desc(scheduledMeetings.scheduledAt));

    const invitedMeetings = await invitedQuery;

    // Get creator info for invited meetings
    const invitedWithCreator = await Promise.all(
      invitedMeetings.map(async (meeting) => {
        const creator = await this.db
          .select({ name: userTable.name, email: userTable.email })
          .from(userTable)
          .where(eq(userTable.id, meeting.creatorId))
          .limit(1);

        return {
          ...meeting,
          creatorName: creator[0]?.name,
          creatorEmail: creator[0]?.email,
          role: "invitee" as const,
          meetingLink: meeting.callId ? `${env.FRONTEND_URL}/app/call/${meeting.callId}` : null,
          isUpcoming: new Date(meeting.scheduledAt) > now,
        };
      })
    );

    // Filter for past if needed
    const filterPast = (meetings: any[]) =>
      filter === "past"
        ? meetings.filter(m => !m.isUpcoming)
        : meetings;

    return {
      created: filterPast(createdWithInvitee),
      invited: filterPast(invitedWithCreator),
    };
  }

  /**
   * Get a single meeting by ID
   */
  async getMeetingById(meetingId: string, userId: string) {
    const userRecord = await this.db
      .select()
      .from(userTable)
      .where(eq(userTable.id, userId))
      .limit(1);

    if (!userRecord.length) {
      throw ServiceError.notFound("User", userId);
    }

    const meeting = await this.db
      .select()
      .from(scheduledMeetings)
      .where(eq(scheduledMeetings.id, meetingId))
      .limit(1);

    if (!meeting.length) {
      throw ServiceError.notFound("Meeting", meetingId);
    }

    const m = meeting[0]!;

    // Check if user has access
    if (m.creatorId !== userId && m.inviteeEmail !== userRecord[0]!.email) {
      throw ServiceError.forbidden("You don't have access to this meeting");
    }

    // Get creator info
    const creator = await this.db
      .select({ name: userTable.name, email: userTable.email })
      .from(userTable)
      .where(eq(userTable.id, m.creatorId))
      .limit(1);

    // Get invitee info if registered
    let inviteeName = null;
    if (m.inviteeId) {
      const invitee = await this.db
        .select({ name: userTable.name })
        .from(userTable)
        .where(eq(userTable.id, m.inviteeId))
        .limit(1);
      inviteeName = invitee[0]?.name || null;
    }

    return {
      ...m,
      creatorName: creator[0]?.name,
      creatorEmail: creator[0]?.email,
      inviteeName,
      role: m.creatorId === userId ? "creator" : "invitee",
      meetingLink: m.callId ? `${env.FRONTEND_URL}/app/call/${m.callId}` : null,
      isUpcoming: new Date(m.scheduledAt) > new Date(),
    };
  }

  /**
   * Update a scheduled meeting
   */
  async updateMeeting(meetingId: string, userId: string, data: {
    title?: string;
    description?: string;
    scheduledAt?: Date;
    duration?: number;
  }) {
    const meeting = await this.db
      .select()
      .from(scheduledMeetings)
      .where(
        and(
          eq(scheduledMeetings.id, meetingId),
          eq(scheduledMeetings.creatorId, userId)
        )
      )
      .limit(1);

    if (!meeting.length) {
      throw ServiceError.notFound("Meeting", meetingId);
    }

    // Validate scheduled time if being updated
    if (data.scheduledAt && data.scheduledAt <= new Date()) {
      throw ServiceError.badRequest("Meeting must be scheduled in the future");
    }

    const updateData: any = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.scheduledAt !== undefined) updateData.scheduledAt = data.scheduledAt;
    if (data.duration !== undefined) updateData.duration = data.duration;

    const [updated] = await this.db
      .update(scheduledMeetings)
      .set(updateData)
      .where(eq(scheduledMeetings.id, meetingId))
      .returning();

    // Emit meeting updated event
    await this.emit("surf.meeting.updated", {
      meetingId,
      userId,
      changes: Object.keys(updateData),
    }, { userId });

    return { success: true, meeting: updated };
  }

  /**
   * Delete a scheduled meeting
   */
  async deleteMeeting(meetingId: string, userId: string) {
    const meeting = await this.db
      .select()
      .from(scheduledMeetings)
      .where(
        and(
          eq(scheduledMeetings.id, meetingId),
          eq(scheduledMeetings.creatorId, userId)
        )
      )
      .limit(1);

    if (!meeting.length) {
      throw ServiceError.notFound("Meeting", meetingId);
    }

    await this.db
      .delete(scheduledMeetings)
      .where(eq(scheduledMeetings.id, meetingId));

    // Emit meeting deleted event
    await this.emit("surf.meeting.deleted", {
      meetingId,
      userId,
    }, { userId });

    return { success: true };
  }

  /**
   * Resend meeting invitation email
   */
  async resendInvitation(meetingId: string, userId: string) {
    const meeting = await this.db
      .select()
      .from(scheduledMeetings)
      .where(
        and(
          eq(scheduledMeetings.id, meetingId),
          eq(scheduledMeetings.creatorId, userId)
        )
      )
      .limit(1);

    if (!meeting.length) {
      throw ServiceError.notFound("Meeting", meetingId);
    }

    const m = meeting[0]!;

    // Get creator info
    const creator = await this.db
      .select({ name: userTable.name, email: userTable.email })
      .from(userTable)
      .where(eq(userTable.id, userId))
      .limit(1);

    if (!creator.length) {
      throw ServiceError.notFound("User", userId);
    }

    const formattedDate = m.scheduledAt.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const formattedTime = m.scheduledAt.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    const meetingLink = m.callId
      ? `${env.FRONTEND_URL}/app/call/${m.callId}`
      : env.FRONTEND_URL;

    const result = await emailService.sendMeetingInvitation({
      to: m.inviteeEmail,
      title: m.title,
      description: m.description || undefined,
      formattedDate,
      formattedTime,
      duration: this.formatDuration(m.duration),
      creatorName: creator[0]!.name || "Someone",
      meetingLink,
      userId,
    });

    if (!result.success) {
      console.error("[ScheduleService] Email send failed:", result.error);
      throw ServiceError.badRequest(`Failed to resend invitation: ${result.error}`);
    }

    return { success: true, message: "Invitation resent successfully" };
  }
}

export const scheduleService = new ScheduleService();
