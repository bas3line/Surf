import {
  calls,
  callParticipants,
  scheduledMeetings,
  user as users,
  chatMessages,
  polls,
  whiteboards,
  callRecordings,
  meetingAnalyticsSnapshots
} from "@surf/db/schema";
import { eq, and, gte, lte, sql, asc, inArray } from "drizzle-orm";
import { z } from "zod";
import { CachedService } from "../base.service";

export const analyticsTimeRangeSchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  timeRange: z.enum(["today", "week", "month", "quarter", "year", "all"]).optional(),
});

export type AnalyticsTimeRange = z.infer<typeof analyticsTimeRangeSchema>;

interface MeetingStats {
  totalMeetings: number;
  totalDuration: number;
  averageDuration: number;
  totalParticipants: number;
  averageParticipants: number;
  completedMeetings: number;
  recurringMeetings: number;
  meetingsWithRecording: number;
  meetingsWithChat: number;
  meetingsWithPolls: number;
  meetingsWithWhiteboard: number;
}

interface ParticipantStats {
  userId: string;
  userName: string;
  userEmail: string;
  userImage: string | null;
  meetingsAttended: number;
  totalDuration: number;
  averageDuration: number;
}

interface TimeDistribution {
  hour: number;
  count: number;
  duration: number;
}

interface DailyStats {
  date: string;
  meetings: number;
  participants: number;
  duration: number;
}

interface MeetingDetail {
  callId: string;
  callName: string;
  createdAt: Date;
  endedAt: Date | null;
  participantCount: number;
  duration: number;
  chatMessageCount: number;
  pollCount: number;
  hasRecording: boolean;
  hasWhiteboard: boolean;
}

/**
 * Analytics Service
 * Provides meeting analytics and statistics with caching
 * Uses CachedService for Redis caching capabilities
 */
export class AnalyticsService extends CachedService {
  private static instance: AnalyticsService;

  private constructor() {
    super();
  }

  static getInstance(): AnalyticsService {
    if (!AnalyticsService.instance) {
      AnalyticsService.instance = new AnalyticsService();
    }
    return AnalyticsService.instance;
  }

  private getDateRange(timeRange?: AnalyticsTimeRange): { start: Date; end: Date } {
    const now = new Date();
    let start: Date;
    const end: Date = new Date();

    if (timeRange?.startDate && timeRange?.endDate) {
      return {
        start: new Date(timeRange.startDate),
        end: new Date(timeRange.endDate),
      };
    }

    switch (timeRange?.timeRange) {
      case "today":
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case "week":
        start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "month":
        start = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
        break;
      case "quarter":
        start = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
        break;
      case "year":
        start = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
        break;
      case "all":
      default:
        start = new Date("2020-01-01");
        break;
    }

    return { start, end };
  }

  async getMeetingStats(userId: string, timeRange?: AnalyticsTimeRange): Promise<MeetingStats> {
    const cacheKey = `analytics:stats:${userId}:${JSON.stringify(timeRange)}`;

    return this.cached(cacheKey, async () => {
      const { start, end } = this.getDateRange(timeRange);

      // Get all calls where user was creator or participant
      const userCalls = await this.db
        .select({
          callId: calls.id,
          callName: calls.name,
          createdAt: calls.createdAt,
          creatorId: calls.creatorId,
          recordingEnabled: calls.recordingEnabled,
        })
        .from(calls)
        .leftJoin(callParticipants, eq(calls.id, callParticipants.callId))
        .where(
          and(
            gte(calls.createdAt, start),
            lte(calls.createdAt, end),
            sql`(${calls.creatorId} = ${userId} OR ${callParticipants.userId} = ${userId})`
          )
        )
        .groupBy(calls.id, calls.name, calls.createdAt, calls.creatorId, calls.recordingEnabled);

      if (userCalls.length === 0) {
        return {
          totalMeetings: 0,
          totalDuration: 0,
          averageDuration: 0,
          totalParticipants: 0,
          averageParticipants: 0,
          completedMeetings: 0,
          recurringMeetings: 0,
          meetingsWithRecording: 0,
          meetingsWithChat: 0,
          meetingsWithPolls: 0,
          meetingsWithWhiteboard: 0,
        };
      }

      const callIds = userCalls.map(c => c.callId);

      // Get participant counts
      const participantCounts = await this.db
        .select({
          callId: callParticipants.callId,
          participantCount: sql<number>`COUNT(DISTINCT ${callParticipants.userId})::int`,
        })
        .from(callParticipants)
        .where(inArray(callParticipants.callId, callIds))
        .groupBy(callParticipants.callId);

      // Get engagement stats in parallel
      const [chatStats, pollStats, whiteboardStats, recordingStats] = await Promise.all([
        this.db
          .select({
            callId: chatMessages.callId,
            messageCount: sql<number>`COUNT(*)::int`,
          })
          .from(chatMessages)
          .where(inArray(chatMessages.callId, callIds))
          .groupBy(chatMessages.callId),

        this.db
          .select({
            callId: polls.callId,
            pollCount: sql<number>`COUNT(*)::int`,
          })
          .from(polls)
          .where(inArray(polls.callId, callIds))
          .groupBy(polls.callId),

        this.db
          .select({
            callId: whiteboards.callId,
            whiteboardCount: sql<number>`COUNT(*)::int`,
          })
          .from(whiteboards)
          .where(inArray(whiteboards.callId, callIds))
          .groupBy(whiteboards.callId),

        this.db
          .select({
            callId: callRecordings.callId,
            recordingCount: sql<number>`COUNT(*)::int`,
          })
          .from(callRecordings)
          .where(
            and(
              inArray(callRecordings.callId, callIds),
              eq(callRecordings.status, "completed")
            )
          )
          .groupBy(callRecordings.callId),
      ]);

      // Create maps for quick lookup
      const participantMap = new Map(participantCounts.map(p => [p.callId, p.participantCount]));
      const chatMap = new Set(chatStats.map(c => c.callId));
      const pollMap = new Set(pollStats.map(p => p.callId));
      const whiteboardMap = new Set(whiteboardStats.map(w => w.callId));
      const recordingMap = new Set(recordingStats.map(r => r.callId));

      // Calculate statistics
      let totalDuration = 0;
      let completedMeetings = 0;
      let totalParticipants = 0;
      let meetingsWithRecording = 0;
      let meetingsWithChat = 0;
      let meetingsWithPolls = 0;
      let meetingsWithWhiteboard = 0;

      userCalls.forEach((call) => {
        completedMeetings++;
        totalParticipants += participantMap.get(call.callId) || 0;

        if (recordingMap.has(call.callId)) meetingsWithRecording++;
        if (chatMap.has(call.callId)) meetingsWithChat++;
        if (pollMap.has(call.callId)) meetingsWithPolls++;
        if (whiteboardMap.has(call.callId)) meetingsWithWhiteboard++;
      });

      // Calculate total duration from participant times
      // Use COALESCE on leftAt to handle NULL (user didn't properly leave) - use NOW() as fallback
      const durationResult = await this.db
        .select({
          totalDuration: sql<number>`COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(${callParticipants.leftAt}, NOW()) - ${callParticipants.joinedAt})) * 1000), 0)::bigint`,
        })
        .from(callParticipants)
        .where(
          and(
            inArray(callParticipants.callId, callIds),
            eq(callParticipants.userId, userId)
          )
        );

      totalDuration = Number(durationResult[0]?.totalDuration) || 0;

      // Get scheduled meetings stats
      const scheduledStats = await this.db
        .select({
          recurring: sql<number>`COUNT(CASE WHEN ${scheduledMeetings.recurrencePattern} != 'none' THEN 1 END)::int`,
        })
        .from(scheduledMeetings)
        .where(
          and(
            gte(scheduledMeetings.createdAt, start),
            lte(scheduledMeetings.createdAt, end),
            eq(scheduledMeetings.creatorId, userId)
          )
        );

      return {
        totalMeetings: userCalls.length,
        totalDuration,
        averageDuration: completedMeetings > 0 ? Math.round(totalDuration / completedMeetings) : 0,
        totalParticipants,
        averageParticipants: userCalls.length > 0 ? Math.round((totalParticipants / userCalls.length) * 10) / 10 : 0,
        completedMeetings,
        recurringMeetings: scheduledStats[0]?.recurring || 0,
        meetingsWithRecording,
        meetingsWithChat,
        meetingsWithPolls,
        meetingsWithWhiteboard,
      };
    }, 300); // Cache for 5 minutes
  }

  async getParticipantStats(
    userId: string,
    timeRange?: AnalyticsTimeRange
  ): Promise<ParticipantStats[]> {
    const { start, end } = this.getDateRange(timeRange);

    const participants = await this.db
      .select({
        userId: users.id,
        userName: users.name,
        userEmail: users.email,
        userImage: users.image,
        callId: callParticipants.callId,
        joinedAt: callParticipants.joinedAt,
        leftAt: callParticipants.leftAt,
      })
      .from(callParticipants)
      .innerJoin(users, eq(callParticipants.userId, users.id))
      .innerJoin(calls, eq(callParticipants.callId, calls.id))
      .where(
        and(
          gte(calls.createdAt, start),
          lte(calls.createdAt, end),
          eq(calls.creatorId, userId)
        )
      );

    const userStatsMap = new Map<string, ParticipantStats>();

    participants.forEach((p) => {
      if (!p.userId || p.userId === userId) return;

      const existing = userStatsMap.get(p.userId) || {
        userId: p.userId,
        userName: p.userName || "Unknown",
        userEmail: p.userEmail || "",
        userImage: p.userImage,
        meetingsAttended: 0,
        totalDuration: 0,
        averageDuration: 0,
      };

      existing.meetingsAttended++;

      if (p.joinedAt) {
        // Use current time if leftAt is null (user didn't properly leave)
        const leftTime = p.leftAt ? new Date(p.leftAt).getTime() : Date.now();
        const duration = leftTime - new Date(p.joinedAt).getTime();
        existing.totalDuration += Math.max(0, duration);
      }

      userStatsMap.set(p.userId, existing);
    });

    const stats = Array.from(userStatsMap.values()).map((stat) => ({
      ...stat,
      averageDuration: stat.meetingsAttended > 0 ? Math.round(stat.totalDuration / stat.meetingsAttended) : 0,
    }));

    return stats.sort((a, b) => b.meetingsAttended - a.meetingsAttended);
  }

  async getTimeDistribution(
    userId: string,
    timeRange?: AnalyticsTimeRange
  ): Promise<TimeDistribution[]> {
    const { start, end } = this.getDateRange(timeRange);

    const callData = await this.db
      .select({
        callId: calls.id,
        createdAt: calls.createdAt,
      })
      .from(calls)
      .leftJoin(callParticipants, eq(calls.id, callParticipants.callId))
      .where(
        and(
          gte(calls.createdAt, start),
          lte(calls.createdAt, end),
          sql`(${calls.creatorId} = ${userId} OR ${callParticipants.userId} = ${userId})`
        )
      )
      .groupBy(calls.id, calls.createdAt);

    if (callData.length === 0) {
      const distribution: TimeDistribution[] = [];
      for (let hour = 0; hour < 24; hour++) {
        distribution.push({ hour, count: 0, duration: 0 });
      }
      return distribution;
    }

    const callIds = callData.map(c => c.callId);

    // Get participant durations for these calls (use NOW() for NULL leftAt)
    const participantTimes = await this.db
      .select({
        callId: callParticipants.callId,
        duration: sql<number>`EXTRACT(EPOCH FROM (COALESCE(${callParticipants.leftAt}, NOW()) - ${callParticipants.joinedAt})) * 1000`,
      })
      .from(callParticipants)
      .where(
        and(
          inArray(callParticipants.callId, callIds),
          eq(callParticipants.userId, userId)
        )
      );

    const callDurationMap = new Map<string, number>();
    participantTimes.forEach(pt => {
      if (pt.duration) {
        callDurationMap.set(pt.callId, (callDurationMap.get(pt.callId) || 0) + Number(pt.duration));
      }
    });

    const hourMap = new Map<number, { count: number; duration: number }>();

    callData.forEach((call) => {
      const hour = new Date(call.createdAt).getHours();
      const existing = hourMap.get(hour) || { count: 0, duration: 0 };

      existing.count++;
      existing.duration += callDurationMap.get(call.callId) || 0;

      hourMap.set(hour, existing);
    });

    const distribution: TimeDistribution[] = [];
    for (let hour = 0; hour < 24; hour++) {
      const data = hourMap.get(hour) || { count: 0, duration: 0 };
      distribution.push({
        hour,
        count: data.count,
        duration: data.duration,
      });
    }

    return distribution;
  }

  async getDailyStats(userId: string, timeRange?: AnalyticsTimeRange): Promise<DailyStats[]> {
    const { start, end } = this.getDateRange(timeRange);

    // First get all user's calls
    const userCalls = await this.db
      .select({
        callId: calls.id,
        createdAt: calls.createdAt,
      })
      .from(calls)
      .leftJoin(callParticipants, eq(calls.id, callParticipants.callId))
      .where(
        and(
          gte(calls.createdAt, start),
          lte(calls.createdAt, end),
          sql`(${calls.creatorId} = ${userId} OR ${callParticipants.userId} = ${userId})`
        )
      )
      .groupBy(calls.id, calls.createdAt);

    if (userCalls.length === 0) {
      return [];
    }

    const callIds = userCalls.map(c => c.callId);

    // Then get aggregated daily stats (use NOW() for NULL leftAt)
    const dailyData = await this.db
      .select({
        date: sql<string>`DATE(${calls.createdAt})::text`,
        meetings: sql<number>`COUNT(DISTINCT ${calls.id})::int`,
        participants: sql<number>`COUNT(DISTINCT ${callParticipants.userId})::int`,
        duration: sql<number>`COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(${callParticipants.leftAt}, NOW()) - ${callParticipants.joinedAt})) * 1000), 0)::bigint`,
      })
      .from(calls)
      .leftJoin(callParticipants, eq(calls.id, callParticipants.callId))
      .where(inArray(calls.id, callIds))
      .groupBy(sql`DATE(${calls.createdAt})`)
      .orderBy(asc(sql`DATE(${calls.createdAt})`));

    return dailyData.map((d) => ({
      date: d.date,
      meetings: d.meetings,
      participants: d.participants,
      duration: Number(d.duration) || 0,
    }));
  }

  async getMeetingDetails(
    userId: string,
    timeRange?: AnalyticsTimeRange,
    limit: number = 20,
    offset: number = 0
  ): Promise<{ meetings: MeetingDetail[]; total: number }> {
    const { start, end } = this.getDateRange(timeRange);

    // Get total count
    const countResult = await this.db
      .select({
        count: sql<number>`COUNT(DISTINCT ${calls.id})::int`,
      })
      .from(calls)
      .leftJoin(callParticipants, eq(calls.id, callParticipants.callId))
      .where(
        and(
          gte(calls.createdAt, start),
          lte(calls.createdAt, end),
          sql`(${calls.creatorId} = ${userId} OR ${callParticipants.userId} = ${userId})`
        )
      );

    const total = countResult[0]?.count || 0;

    // Get calls with pagination
    const userCalls = await this.db
      .select({
        callId: calls.id,
        callName: calls.name,
        createdAt: calls.createdAt,
      })
      .from(calls)
      .leftJoin(callParticipants, eq(calls.id, callParticipants.callId))
      .where(
        and(
          gte(calls.createdAt, start),
          lte(calls.createdAt, end),
          sql`(${calls.creatorId} = ${userId} OR ${callParticipants.userId} = ${userId})`
        )
      )
      .groupBy(calls.id, calls.name, calls.createdAt)
      .orderBy(sql`${calls.createdAt} DESC`)
      .limit(limit)
      .offset(offset);

    if (userCalls.length === 0) {
      return { meetings: [], total: 0 };
    }

    const callIds = userCalls.map(c => c.callId);

    // Get all stats in parallel
    const [participantCounts, chatCounts, pollCounts, whiteboardCounts, recordingCounts] = await Promise.all([
      this.db
        .select({
          callId: callParticipants.callId,
          count: sql<number>`COUNT(DISTINCT ${callParticipants.userId})::int`,
        })
        .from(callParticipants)
        .where(inArray(callParticipants.callId, callIds))
        .groupBy(callParticipants.callId),

      this.db
        .select({
          callId: chatMessages.callId,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(chatMessages)
        .where(inArray(chatMessages.callId, callIds))
        .groupBy(chatMessages.callId),

      this.db
        .select({
          callId: polls.callId,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(polls)
        .where(inArray(polls.callId, callIds))
        .groupBy(polls.callId),

      this.db
        .select({
          callId: whiteboards.callId,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(whiteboards)
        .where(inArray(whiteboards.callId, callIds))
        .groupBy(whiteboards.callId),

      this.db
        .select({
          callId: callRecordings.callId,
        })
        .from(callRecordings)
        .where(
          and(
            inArray(callRecordings.callId, callIds),
            eq(callRecordings.status, "completed")
          )
        ),
    ]);

    // Get durations from participant times (use NOW() for NULL leftAt)
    const durationResults = await this.db
      .select({
        callId: callParticipants.callId,
        duration: sql<number>`COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(${callParticipants.leftAt}, NOW()) - ${callParticipants.joinedAt})) * 1000), 0)::bigint`,
      })
      .from(callParticipants)
      .where(
        and(
          inArray(callParticipants.callId, callIds),
          eq(callParticipants.userId, userId)
        )
      )
      .groupBy(callParticipants.callId);

    const participantMap = new Map(participantCounts.map(p => [p.callId, p.count]));
    const chatMap = new Map(chatCounts.map(c => [c.callId, c.count]));
    const pollMap = new Map(pollCounts.map(p => [p.callId, p.count]));
    const whiteboardSet = new Set(whiteboardCounts.map(w => w.callId));
    const recordingSet = new Set(recordingCounts.map(r => r.callId));
    const durationMap = new Map(durationResults.map(d => [d.callId, Number(d.duration) || 0]));

    const meetings: MeetingDetail[] = userCalls.map(call => ({
      callId: call.callId,
      callName: call.callName,
      createdAt: call.createdAt,
      endedAt: null,
      participantCount: participantMap.get(call.callId) || 0,
      duration: durationMap.get(call.callId) || 0,
      chatMessageCount: chatMap.get(call.callId) || 0,
      pollCount: pollMap.get(call.callId) || 0,
      hasRecording: recordingSet.has(call.callId),
      hasWhiteboard: whiteboardSet.has(call.callId),
    }));

    return { meetings, total };
  }

  async saveAnalyticsSnapshot(userId: string): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const stats = await this.getMeetingStats(userId, { timeRange: "today" });

    await this.db
      .insert(meetingAnalyticsSnapshots)
      .values({
        userId,
        date: today,
        totalMeetings: stats.totalMeetings,
        hostedMeetings: stats.completedMeetings,
        attendedMeetings: stats.totalMeetings - stats.completedMeetings,
        scheduledMeetings: stats.recurringMeetings,
        totalDuration: Math.round(stats.totalDuration / 60000),
        averageDuration: Math.round(stats.averageDuration / 60000),
        totalParticipants: stats.totalParticipants,
        averageParticipants: Math.round(stats.averageParticipants),
        uniqueParticipants: stats.totalParticipants,
        meetingsWithRecording: stats.meetingsWithRecording,
        meetingsWithChat: stats.meetingsWithChat,
        meetingsWithPolls: stats.meetingsWithPolls,
        meetingsWithWhiteboard: stats.meetingsWithWhiteboard,
      })
      .onConflictDoUpdate({
        target: [meetingAnalyticsSnapshots.userId, meetingAnalyticsSnapshots.date],
        set: {
          totalMeetings: stats.totalMeetings,
          hostedMeetings: stats.completedMeetings,
          totalDuration: Math.round(stats.totalDuration / 60000),
          averageDuration: Math.round(stats.averageDuration / 60000),
          totalParticipants: stats.totalParticipants,
          averageParticipants: Math.round(stats.averageParticipants),
          meetingsWithRecording: stats.meetingsWithRecording,
          meetingsWithChat: stats.meetingsWithChat,
          meetingsWithPolls: stats.meetingsWithPolls,
          meetingsWithWhiteboard: stats.meetingsWithWhiteboard,
        },
      });
  }
}

export const analyticsService = AnalyticsService.getInstance();
