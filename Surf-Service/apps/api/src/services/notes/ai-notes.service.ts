import { aiGeneratedNotes, aiNoteShares, user } from "@surf/db/schema";
import { eq, and, desc, inArray } from "drizzle-orm";
import { CachedService, ServiceError } from "../base.service";

// Types for note content
interface ActionItem {
  task: string;
  assignee?: string;
  dueDate?: string;
  priority: "high" | "medium" | "low";
}

interface Topic {
  name: string;
  duration: number;
  summary: string;
}

interface Highlight {
  type: "decision" | "announcement" | "action" | "insight" | "question";
  title: string;
  description: string;
  importance: "high" | "medium" | "low";
}

export interface CreateAINoteInput {
  userId: string;
  callId?: string;
  recordingId?: string;
  title: string;
  summary: string;
  keyPoints: string[];
  actionItems: ActionItem[];
  decisions: string[];
  nextSteps: string[];
  topics?: Topic[];
  highlights?: Highlight[];
  sentiment: "positive" | "neutral" | "negative";
  participants?: string[];
  meetingDate?: Date;
}

export interface SharedWithUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  sharedAt: Date;
}

export interface AINoteOutput {
  id: string;
  userId: string;
  callId: string | null;
  recordingId: string | null;
  title: string;
  summary: string;
  keyPoints: string[];
  actionItems: ActionItem[];
  decisions: string[];
  nextSteps: string[];
  topics: Topic[];
  highlights: Highlight[];
  sentiment: "positive" | "neutral" | "negative";
  participants: string[];
  meetingDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  // Sharing info
  sharedWith?: SharedWithUser[];
  isSharedWithMe?: boolean;
}

/**
 * AI Notes Service
 * Manages AI-generated meeting notes with caching and sharing
 * Uses CachedService for Redis caching capabilities
 */
export class AiNotesService extends CachedService {
  /**
   * Safely parse JSON with a fallback default
   */
  private safeJsonParse<T>(value: string | null | undefined, defaultValue: T): T {
    if (!value) return defaultValue;
    try {
      return JSON.parse(value) as T;
    } catch {
      return defaultValue;
    }
  }

  /**
   * Parse a database note record into the output format
   */
  private parseNote(note: typeof aiGeneratedNotes.$inferSelect): AINoteOutput {
    return {
      id: note.id,
      userId: note.userId,
      callId: note.callId,
      recordingId: note.recordingId,
      title: note.title,
      summary: note.summary,
      keyPoints: this.safeJsonParse(note.keyPoints, []),
      actionItems: this.safeJsonParse(note.actionItems, []),
      decisions: this.safeJsonParse(note.decisions, []),
      nextSteps: this.safeJsonParse(note.nextSteps, []),
      topics: this.safeJsonParse(note.topics, []),
      highlights: this.safeJsonParse(note.highlights, []),
      sentiment: note.sentiment,
      participants: this.safeJsonParse(note.participants, []),
      meetingDate: note.meetingDate,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
    };
  }

  /**
   * Create a new AI-generated note
   */
  async createNote(input: CreateAINoteInput): Promise<AINoteOutput> {
    const [note] = await this.db
      .insert(aiGeneratedNotes)
      .values({
        userId: input.userId,
        callId: input.callId || null,
        recordingId: input.recordingId || null,
        title: input.title,
        summary: input.summary,
        keyPoints: JSON.stringify(input.keyPoints),
        actionItems: JSON.stringify(input.actionItems),
        decisions: JSON.stringify(input.decisions),
        nextSteps: JSON.stringify(input.nextSteps),
        topics: input.topics ? JSON.stringify(input.topics) : null,
        highlights: input.highlights ? JSON.stringify(input.highlights) : null,
        sentiment: input.sentiment,
        participants: input.participants ? JSON.stringify(input.participants) : null,
        meetingDate: input.meetingDate || null,
      })
      .returning();

    if (!note) {
      throw ServiceError.badRequest("Failed to create note");
    }

    // Invalidate user notes cache
    await this.invalidate(`user:${input.userId}:ai-notes`);

    return this.parseNote(note);
  }

  /**
   * Get all notes for a user (owned + shared with them)
   */
  async getUserNotes(userId: string): Promise<AINoteOutput[]> {
    const cacheKey = `user:${userId}:ai-notes`;

    return this.cached(cacheKey, async () => {
      // Get notes owned by user
      const ownedNotes = await this.db
        .select()
        .from(aiGeneratedNotes)
        .where(eq(aiGeneratedNotes.userId, userId))
        .orderBy(desc(aiGeneratedNotes.createdAt));

      // Get notes shared with user
      const sharedNoteIds = await this.db
        .select({ noteId: aiNoteShares.noteId })
        .from(aiNoteShares)
        .where(eq(aiNoteShares.sharedWithUserId, userId));

      const sharedNotes = sharedNoteIds.length > 0
        ? await this.db
            .select()
            .from(aiGeneratedNotes)
            .where(inArray(aiGeneratedNotes.id, sharedNoteIds.map(s => s.noteId)))
            .orderBy(desc(aiGeneratedNotes.createdAt))
        : [];

      // Parse and mark shared notes
      const ownedParsed = ownedNotes.map((note) => this.parseNote(note));
      const sharedParsed = sharedNotes.map((note) => ({
        ...this.parseNote(note),
        isSharedWithMe: true,
      }));

      // Combine and sort by createdAt
      return [...ownedParsed, ...sharedParsed].sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
      );
    }, 300);
  }

  /**
   * Get a note by ID (if user owns it or it's shared with them)
   */
  async getNoteById(noteId: string, userId: string): Promise<AINoteOutput | null> {
    // First try to find note owned by user
    const [ownedNote] = await this.db
      .select()
      .from(aiGeneratedNotes)
      .where(
        and(
          eq(aiGeneratedNotes.id, noteId),
          eq(aiGeneratedNotes.userId, userId)
        )
      )
      .limit(1);

    if (ownedNote) {
      return this.parseNote(ownedNote);
    }

    // Check if note is shared with user
    const [share] = await this.db
      .select()
      .from(aiNoteShares)
      .where(
        and(
          eq(aiNoteShares.noteId, noteId),
          eq(aiNoteShares.sharedWithUserId, userId)
        )
      )
      .limit(1);

    if (share) {
      const [sharedNote] = await this.db
        .select()
        .from(aiGeneratedNotes)
        .where(eq(aiGeneratedNotes.id, noteId))
        .limit(1);

      if (sharedNote) {
        return {
          ...this.parseNote(sharedNote),
          isSharedWithMe: true,
        };
      }
    }

    return null;
  }

  /**
   * Get note by call ID (meeting-level transcript)
   */
  async getNoteByCallId(callId: string, userId: string): Promise<AINoteOutput | null> {
    const [note] = await this.db
      .select()
      .from(aiGeneratedNotes)
      .where(
        and(
          eq(aiGeneratedNotes.callId, callId),
          eq(aiGeneratedNotes.userId, userId)
        )
      )
      .limit(1);

    if (!note) {
      return null;
    }

    return this.parseNote(note);
  }

  /**
   * Get note by recording ID
   */
  async getNoteByRecordingId(recordingId: string, userId: string): Promise<AINoteOutput | null> {
    const [note] = await this.db
      .select()
      .from(aiGeneratedNotes)
      .where(
        and(
          eq(aiGeneratedNotes.recordingId, recordingId),
          eq(aiGeneratedNotes.userId, userId)
        )
      )
      .limit(1);

    if (!note) {
      return null;
    }

    return this.parseNote(note);
  }

  /**
   * Update a note
   */
  async updateNote(
    noteId: string,
    userId: string,
    updates: Partial<Omit<CreateAINoteInput, "userId" | "callId" | "recordingId">>
  ): Promise<AINoteOutput | null> {
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (updates.title !== undefined) updateData.title = updates.title;
    if (updates.summary !== undefined) updateData.summary = updates.summary;
    if (updates.keyPoints !== undefined) updateData.keyPoints = JSON.stringify(updates.keyPoints);
    if (updates.actionItems !== undefined) updateData.actionItems = JSON.stringify(updates.actionItems);
    if (updates.decisions !== undefined) updateData.decisions = JSON.stringify(updates.decisions);
    if (updates.nextSteps !== undefined) updateData.nextSteps = JSON.stringify(updates.nextSteps);
    if (updates.topics !== undefined) updateData.topics = JSON.stringify(updates.topics);
    if (updates.highlights !== undefined) updateData.highlights = JSON.stringify(updates.highlights);
    if (updates.sentiment !== undefined) updateData.sentiment = updates.sentiment;
    if (updates.participants !== undefined) updateData.participants = JSON.stringify(updates.participants);
    if (updates.meetingDate !== undefined) updateData.meetingDate = updates.meetingDate;

    const [note] = await this.db
      .update(aiGeneratedNotes)
      .set(updateData)
      .where(
        and(
          eq(aiGeneratedNotes.id, noteId),
          eq(aiGeneratedNotes.userId, userId)
        )
      )
      .returning();

    if (!note) {
      return null;
    }

    // Invalidate user notes cache
    await this.invalidate(`user:${userId}:ai-notes`);

    return this.parseNote(note);
  }

  /**
   * Delete a note
   */
  async deleteNote(noteId: string, userId: string): Promise<boolean> {
    const result = await this.db
      .delete(aiGeneratedNotes)
      .where(
        and(
          eq(aiGeneratedNotes.id, noteId),
          eq(aiGeneratedNotes.userId, userId)
        )
      )
      .returning({ id: aiGeneratedNotes.id });

    if (result.length > 0) {
      // Invalidate user notes cache
      await this.invalidate(`user:${userId}:ai-notes`);
    }

    return result.length > 0;
  }

  /**
   * Share a note with another user
   */
  async shareNote(noteId: string, ownerId: string, shareWithUserId: string): Promise<boolean> {
    // Verify the user owns the note
    const [note] = await this.db
      .select()
      .from(aiGeneratedNotes)
      .where(
        and(
          eq(aiGeneratedNotes.id, noteId),
          eq(aiGeneratedNotes.userId, ownerId)
        )
      )
      .limit(1);

    if (!note) {
      throw ServiceError.notFound("Note", noteId);
    }

    // Don't allow sharing with yourself
    if (ownerId === shareWithUserId) {
      throw ServiceError.badRequest("Cannot share a note with yourself");
    }

    // Check if already shared
    const [existingShare] = await this.db
      .select()
      .from(aiNoteShares)
      .where(
        and(
          eq(aiNoteShares.noteId, noteId),
          eq(aiNoteShares.sharedWithUserId, shareWithUserId)
        )
      )
      .limit(1);

    if (existingShare) {
      return true; // Already shared
    }

    // Create the share
    await this.db.insert(aiNoteShares).values({
      noteId,
      sharedWithUserId: shareWithUserId,
      sharedByUserId: ownerId,
    });

    // Invalidate caches for both users
    await this.invalidate(
      `user:${ownerId}:ai-notes`,
      `user:${shareWithUserId}:ai-notes`
    );

    return true;
  }

  /**
   * Unshare a note from a user
   */
  async unshareNote(noteId: string, ownerId: string, unshareFromUserId: string): Promise<boolean> {
    // Verify the user owns the note
    const [note] = await this.db
      .select()
      .from(aiGeneratedNotes)
      .where(
        and(
          eq(aiGeneratedNotes.id, noteId),
          eq(aiGeneratedNotes.userId, ownerId)
        )
      )
      .limit(1);

    if (!note) {
      throw ServiceError.notFound("Note", noteId);
    }

    const result = await this.db
      .delete(aiNoteShares)
      .where(
        and(
          eq(aiNoteShares.noteId, noteId),
          eq(aiNoteShares.sharedWithUserId, unshareFromUserId)
        )
      )
      .returning({ id: aiNoteShares.id });

    if (result.length > 0) {
      // Invalidate caches for both users
      await this.invalidate(
        `user:${ownerId}:ai-notes`,
        `user:${unshareFromUserId}:ai-notes`
      );
    }

    return result.length > 0;
  }

  /**
   * Get list of users a note is shared with
   */
  async getSharedUsers(noteId: string, ownerId: string): Promise<SharedWithUser[]> {
    // Verify the user owns the note
    const [note] = await this.db
      .select()
      .from(aiGeneratedNotes)
      .where(
        and(
          eq(aiGeneratedNotes.id, noteId),
          eq(aiGeneratedNotes.userId, ownerId)
        )
      )
      .limit(1);

    if (!note) {
      throw ServiceError.notFound("Note", noteId);
    }

    const shares = await this.db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
        sharedAt: aiNoteShares.createdAt,
      })
      .from(aiNoteShares)
      .innerJoin(user, eq(aiNoteShares.sharedWithUserId, user.id))
      .where(eq(aiNoteShares.noteId, noteId));

    return shares;
  }
}

export const aiNotesService = new AiNotesService();
