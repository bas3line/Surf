import { polls, pollOptions, pollVotes, user, calls } from "@surf/db/schema";
import { eq, and, sql, desc } from "drizzle-orm";
import { CachedService, ServiceError } from "../base.service";

export interface CreatePollInput {
  callId: string;
  question: string;
  options: string[];
  allowMultipleAnswers?: boolean;
  isAnonymous?: boolean;
  createdBy: string;
}

export interface VoteInput {
  pollId: string;
  optionIds: string[];
  userId: string;
}

/**
 * Polls Service
 * Manages poll creation, voting, and results with caching support
 * Uses CachedService for Redis caching capabilities
 */
export class PollsService extends CachedService {
  /**
   * Get poll with full details including votes and voters
   */
  private async getPollWithDetails(pollId: string, userId: string) {
    const poll = await this.db
      .select()
      .from(polls)
      .where(eq(polls.id, pollId))
      .limit(1);

    if (!poll[0]) {
      return null;
    }

    const options = await this.db
      .select({
        id: pollOptions.id,
        pollId: pollOptions.pollId,
        text: pollOptions.text,
        orderIndex: pollOptions.orderIndex,
        createdAt: pollOptions.createdAt,
      })
      .from(pollOptions)
      .where(eq(pollOptions.pollId, pollId))
      .orderBy(pollOptions.orderIndex);

    // Get vote counts per option
    const voteCounts = await this.db
      .select({
        optionId: pollVotes.optionId,
        count: sql<number>`count(*)::int`,
      })
      .from(pollVotes)
      .where(eq(pollVotes.pollId, pollId))
      .groupBy(pollVotes.optionId);

    // Get user's votes
    const userVotes = await this.db
      .select({ optionId: pollVotes.optionId })
      .from(pollVotes)
      .where(and(eq(pollVotes.pollId, pollId), eq(pollVotes.userId, userId)));

    const userVotedOptionIds = new Set(userVotes.map((v) => v.optionId));
    const voteCountMap = new Map(voteCounts.map((v) => [v.optionId, v.count]));

    // Get total unique voters
    const totalVotersResult = await this.db
      .select({ count: sql<number>`count(distinct ${pollVotes.userId})::int` })
      .from(pollVotes)
      .where(eq(pollVotes.pollId, pollId));

    // Get creator name
    const creator = await this.db
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, poll[0].createdBy))
      .limit(1);

    // Get voters per option (if not anonymous)
    let votersMap = new Map<string, Array<{ id: string; name: string }>>();
    if (!poll[0].isAnonymous) {
      const voters = await this.db
        .select({
          optionId: pollVotes.optionId,
          oderId: user.id,
          voterName: user.name,
        })
        .from(pollVotes)
        .innerJoin(user, eq(pollVotes.userId, user.id))
        .where(eq(pollVotes.pollId, pollId));

      for (const voter of voters) {
        if (!votersMap.has(voter.optionId)) {
          votersMap.set(voter.optionId, []);
        }
        votersMap.get(voter.optionId)!.push({
          id: voter.oderId,
          name: voter.voterName || "Unknown",
        });
      }
    }

    return {
      id: poll[0].id,
      callId: poll[0].callId,
      question: poll[0].question,
      allowMultipleAnswers: poll[0].allowMultipleAnswers,
      isAnonymous: poll[0].isAnonymous,
      status: poll[0].status,
      createdBy: poll[0].createdBy,
      creatorName: creator[0]?.name || "Unknown",
      closedAt: poll[0].closedAt?.toISOString(),
      createdAt: poll[0].createdAt.toISOString(),
      totalVoters: totalVotersResult[0]?.count || 0,
      options: options.map((opt) => ({
        id: opt.id,
        pollId: opt.pollId,
        text: opt.text,
        orderIndex: opt.orderIndex,
        voteCount: voteCountMap.get(opt.id) || 0,
        hasVoted: userVotedOptionIds.has(opt.id),
        voters: votersMap.get(opt.id) || [],
        createdAt: opt.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Create a new poll
   */
  async createPoll(input: CreatePollInput) {
    const { callId, question, options, allowMultipleAnswers, isAnonymous, createdBy } = input;

    // Verify call exists
    const call = await this.db
      .select({ id: calls.id })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!call[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    // Create poll
    const [newPoll] = await this.db
      .insert(polls)
      .values({
        callId,
        question,
        allowMultipleAnswers: allowMultipleAnswers || false,
        isAnonymous: isAnonymous || false,
        createdBy,
      })
      .returning();

    // Create options
    await this.db.insert(pollOptions).values(
      options.map((text, index) => ({
        pollId: newPoll.id,
        text,
        orderIndex: index,
      }))
    );

    // Invalidate call polls cache
    await this.invalidate(`call:${callId}:polls`);

    return this.getPollWithDetails(newPoll.id, createdBy);
  }

  /**
   * Get all polls for a call
   */
  async getPollsByCall(callId: string, userId: string) {
    const cacheKey = `call:${callId}:polls`;

    // Get poll IDs (cached)
    const pollIds = await this.cached(cacheKey, async () => {
      const pollsList = await this.db
        .select({ id: polls.id })
        .from(polls)
        .where(eq(polls.callId, callId))
        .orderBy(desc(polls.createdAt));
      return pollsList.map((p) => p.id);
    }, 300);

    // Get full details for each poll (user-specific, not cached)
    const pollsWithDetails = await Promise.all(
      pollIds.map((id) => this.getPollWithDetails(id, userId))
    );

    return pollsWithDetails.filter(Boolean);
  }

  /**
   * Get a single poll
   */
  async getPoll(pollId: string, userId: string) {
    return this.getPollWithDetails(pollId, userId);
  }

  /**
   * Vote on a poll
   */
  async vote(input: VoteInput) {
    const { pollId, optionIds, userId } = input;

    const poll = await this.db
      .select()
      .from(polls)
      .where(eq(polls.id, pollId))
      .limit(1);

    if (!poll[0]) {
      throw ServiceError.notFound("Poll", pollId);
    }

    if (poll[0].status === "closed") {
      throw ServiceError.badRequest("Poll is closed");
    }

    if (!poll[0].allowMultipleAnswers && optionIds.length > 1) {
      throw ServiceError.badRequest("This poll only allows one answer");
    }

    // Remove existing votes from this user for this poll
    await this.db
      .delete(pollVotes)
      .where(and(eq(pollVotes.pollId, pollId), eq(pollVotes.userId, userId)));

    // Add new votes
    if (optionIds.length > 0) {
      await this.db.insert(pollVotes).values(
        optionIds.map((optionId) => ({
          pollId,
          optionId,
          userId,
        }))
      );
    }

    // Invalidate call polls cache
    await this.invalidate(`call:${poll[0].callId}:polls`);

    return this.getPollWithDetails(pollId, userId);
  }

  /**
   * Remove vote from a poll
   */
  async removeVote(pollId: string, userId: string) {
    const poll = await this.db
      .select()
      .from(polls)
      .where(eq(polls.id, pollId))
      .limit(1);

    if (!poll[0]) {
      throw ServiceError.notFound("Poll", pollId);
    }

    await this.db
      .delete(pollVotes)
      .where(and(eq(pollVotes.pollId, pollId), eq(pollVotes.userId, userId)));

    // Invalidate call polls cache
    await this.invalidate(`call:${poll[0].callId}:polls`);

    return { success: true };
  }

  /**
   * Close a poll
   */
  async closePoll(pollId: string, userId: string) {
    const poll = await this.db
      .select()
      .from(polls)
      .where(eq(polls.id, pollId))
      .limit(1);

    if (!poll[0]) {
      throw ServiceError.notFound("Poll", pollId);
    }

    if (poll[0].createdBy !== userId) {
      throw ServiceError.forbidden("Only the poll creator can close this poll");
    }

    await this.db
      .update(polls)
      .set({ status: "closed", closedAt: new Date() })
      .where(eq(polls.id, pollId));

    // Invalidate call polls cache
    await this.invalidate(`call:${poll[0].callId}:polls`);

    return this.getPollWithDetails(pollId, userId);
  }

  /**
   * Reopen a closed poll
   */
  async reopenPoll(pollId: string, userId: string) {
    const poll = await this.db
      .select()
      .from(polls)
      .where(eq(polls.id, pollId))
      .limit(1);

    if (!poll[0]) {
      throw ServiceError.notFound("Poll", pollId);
    }

    if (poll[0].createdBy !== userId) {
      throw ServiceError.forbidden("Only the poll creator can reopen this poll");
    }

    await this.db
      .update(polls)
      .set({ status: "active", closedAt: null })
      .where(eq(polls.id, pollId));

    // Invalidate call polls cache
    await this.invalidate(`call:${poll[0].callId}:polls`);

    return this.getPollWithDetails(pollId, userId);
  }

  /**
   * Delete a poll
   */
  async deletePoll(pollId: string, userId: string) {
    const poll = await this.db
      .select()
      .from(polls)
      .where(eq(polls.id, pollId))
      .limit(1);

    if (!poll[0]) {
      throw ServiceError.notFound("Poll", pollId);
    }

    if (poll[0].createdBy !== userId) {
      throw ServiceError.forbidden("Only the poll creator can delete this poll");
    }

    await this.db.delete(polls).where(eq(polls.id, pollId));

    // Invalidate call polls cache
    await this.invalidate(`call:${poll[0].callId}:polls`);

    return { success: true };
  }
}

export const pollsService = new PollsService();
