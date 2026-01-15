import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { scheduleService } from "../../services/schedule/schedule.service.js";

const scheduleRoutes = new Hono<{ Variables: ReqVariables }>();

const recurrencePatternSchema = z.enum(["none", "daily", "weekly", "biweekly", "monthly"]);

const createScheduleSchema = z.object({
  title: z.string().min(1, "Title is required").max(100, "Title too long"),
  description: z.string().max(500, "Description too long").optional(),
  scheduledAt: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }),
  duration: z.number().min(5, "Minimum 5 minutes").max(480, "Maximum 8 hours").default(30),
  inviteeEmail: z.string().email("Invalid email address"),
  timezone: z.string().optional(),
  recurrencePattern: recurrencePatternSchema.optional().default("none"),
  recurrenceEndDate: z.string().refine((val) => !val || !isNaN(Date.parse(val)), {
    message: "Invalid date format for recurrence end date",
  }).optional(),
});

const updateScheduleSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  scheduledAt: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }).optional(),
  duration: z.number().min(5).max(480).optional(),
});

/**
 * POST /create - Schedule a new meeting
 */
scheduleRoutes.post("/create", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const parse = createScheduleSchema.safeParse(body);

    if (!parse.success) {
      return c.json(
        { error: parse.error.errors[0]?.message || "Invalid input" },
        400
      );
    }

    const { title, description, scheduledAt, duration, inviteeEmail, timezone, recurrencePattern, recurrenceEndDate } = parse.data;

    // Prevent self-scheduling
    if (inviteeEmail.toLowerCase() === user.email.toLowerCase()) {
      return c.json({ error: "You cannot schedule a meeting with yourself" }, 400);
    }

    const result = await scheduleService.scheduleMeeting({
      title,
      description,
      scheduledAt: new Date(scheduledAt),
      duration,
      creatorId: user.id,
      creatorName: user.name,
      creatorEmail: user.email,
      inviteeEmail,
      timezone,
      recurrencePattern,
      recurrenceEndDate: recurrenceEndDate ? new Date(recurrenceEndDate) : undefined,
    });

    return c.json(result);
  } catch (error) {
    console.error("[POST /schedule/create] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to schedule meeting";
    return c.json({ error: message }, 400);
  }
});

/**
 * GET / - Get user's scheduled meetings
 */
scheduleRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const filterParam = c.req.query("filter");
    const validFilters = ["upcoming", "past", "all"] as const;
    const filter = filterParam && validFilters.includes(filterParam as typeof validFilters[number])
      ? (filterParam as "upcoming" | "past" | "all")
      : undefined;
    const meetings = await scheduleService.getScheduledMeetings(user.id, filter);
    return c.json(meetings);
  } catch (error) {
    console.error("[GET /schedule] Error:", error);
    return c.json({ error: "Failed to fetch scheduled meetings" }, 500);
  }
});

/**
 * GET /:id - Get a single meeting
 */
scheduleRoutes.get("/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const meetingId = c.req.param("id");
    if (!meetingId) {
      return c.json({ error: "Meeting ID is required" }, 400);
    }

    const meeting = await scheduleService.getMeetingById(meetingId, user.id);
    return c.json(meeting);
  } catch (error) {
    console.error("[GET /schedule/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch meeting";
    const statusCode = message.includes("not found") ? 404 : message.includes("access") ? 403 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * PATCH /:id - Update a scheduled meeting
 */
scheduleRoutes.patch("/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const meetingId = c.req.param("id");
    if (!meetingId) {
      return c.json({ error: "Meeting ID is required" }, 400);
    }

    const body = await c.req.json();
    const parse = updateScheduleSchema.safeParse(body);

    if (!parse.success) {
      return c.json(
        { error: parse.error.errors[0]?.message || "Invalid input" },
        400
      );
    }

    const updateData: any = {};
    if (parse.data.title) updateData.title = parse.data.title;
    if (parse.data.description !== undefined) updateData.description = parse.data.description;
    if (parse.data.scheduledAt) updateData.scheduledAt = new Date(parse.data.scheduledAt);
    if (parse.data.duration) updateData.duration = parse.data.duration;

    const result = await scheduleService.updateMeeting(meetingId, user.id, updateData);
    return c.json(result);
  } catch (error) {
    console.error("[PATCH /schedule/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to update meeting";
    const statusCode = message.includes("not found") ? 404 : 400;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * DELETE /:id - Delete a scheduled meeting
 */
scheduleRoutes.delete("/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const meetingId = c.req.param("id");
    if (!meetingId) {
      return c.json({ error: "Meeting ID is required" }, 400);
    }

    const result = await scheduleService.deleteMeeting(meetingId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("[DELETE /schedule/:id] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to delete meeting";
    const statusCode = message.includes("not found") ? 404 : 500;
    return c.json({ error: message }, statusCode);
  }
});

/**
 * POST /:id/resend - Resend meeting invitation
 */
scheduleRoutes.post("/:id/resend", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const meetingId = c.req.param("id");
    if (!meetingId) {
      return c.json({ error: "Meeting ID is required" }, 400);
    }

    const result = await scheduleService.resendInvitation(meetingId, user.id);
    return c.json(result);
  } catch (error) {
    console.error("[POST /schedule/:id/resend] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to resend invitation";
    const statusCode = message.includes("not found") ? 404 : 500;
    return c.json({ error: message }, statusCode);
  }
});

export default scheduleRoutes;
