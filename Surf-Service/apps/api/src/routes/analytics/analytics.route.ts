import { Hono } from "hono";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import { analyticsService, analyticsTimeRangeSchema } from "../../services/analytics/analytics.service";

const analyticsRoutes = new Hono();

// Get overall meeting statistics
analyticsRoutes.get(
  "/stats",
  zValidator("query", analyticsTimeRangeSchema),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const timeRange = c.req.valid("query");
      const stats = await analyticsService.getMeetingStats(user.id, timeRange);
      return c.json({ stats });
    } catch (error) {
      console.error("Error fetching meeting stats:", error);
      return c.json({ error: "Failed to fetch meeting statistics" }, 500);
    }
  }
);

// Get participant statistics
analyticsRoutes.get(
  "/participants",
  zValidator("query", analyticsTimeRangeSchema),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const timeRange = c.req.valid("query");
      const participants = await analyticsService.getParticipantStats(user.id, timeRange);
      return c.json({ participants });
    } catch (error) {
      console.error("Error fetching participant stats:", error);
      return c.json({ error: "Failed to fetch participant statistics" }, 500);
    }
  }
);

// Get time distribution (meetings by hour of day)
analyticsRoutes.get(
  "/time-distribution",
  zValidator("query", analyticsTimeRangeSchema),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const timeRange = c.req.valid("query");
      const distribution = await analyticsService.getTimeDistribution(user.id, timeRange);
      return c.json({ distribution });
    } catch (error) {
      console.error("Error fetching time distribution:", error);
      return c.json({ error: "Failed to fetch time distribution" }, 500);
    }
  }
);

// Get daily statistics
analyticsRoutes.get(
  "/daily",
  zValidator("query", analyticsTimeRangeSchema),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const timeRange = c.req.valid("query");
      const dailyStats = await analyticsService.getDailyStats(user.id, timeRange);
      return c.json({ dailyStats });
    } catch (error) {
      console.error("Error fetching daily stats:", error);
      return c.json({ error: "Failed to fetch daily statistics" }, 500);
    }
  }
);

// Get meeting details with pagination
analyticsRoutes.get(
  "/meetings",
  zValidator(
    "query",
    analyticsTimeRangeSchema.extend({
      limit: z.string().optional().transform((val) => val ? parseInt(val, 10) : 20),
      offset: z.string().optional().transform((val) => val ? parseInt(val, 10) : 0),
    })
  ),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const { limit, offset, ...timeRange } = c.req.valid("query");
      const result = await analyticsService.getMeetingDetails(user.id, timeRange, limit, offset);
      return c.json(result);
    } catch (error) {
      console.error("Error fetching meeting details:", error);
      return c.json({ error: "Failed to fetch meeting details" }, 500);
    }
  }
);

// Get comprehensive dashboard data (all analytics in one call)
analyticsRoutes.get(
  "/dashboard",
  zValidator("query", analyticsTimeRangeSchema),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const timeRange = c.req.valid("query");

      const [stats, participants, timeDistribution, dailyStats, meetingsResult] = await Promise.all([
        analyticsService.getMeetingStats(user.id, timeRange),
        analyticsService.getParticipantStats(user.id, timeRange),
        analyticsService.getTimeDistribution(user.id, timeRange),
        analyticsService.getDailyStats(user.id, timeRange),
        analyticsService.getMeetingDetails(user.id, timeRange, 10, 0),
      ]);

      return c.json({
        stats,
        participants: participants.slice(0, 10), // Top 10 participants
        timeDistribution,
        dailyStats,
        recentMeetings: meetingsResult.meetings,
      });
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
      return c.json({ error: "Failed to fetch dashboard data" }, 500);
    }
  }
);

export default analyticsRoutes;
