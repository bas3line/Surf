import { meetingNotes, user, calls } from "@surf/db/schema";
import { eq, desc } from "drizzle-orm";
import { CachedService, ServiceError } from "../base.service";

export interface CreateNotesInput {
  callId: string;
  title?: string;
  content?: string;
  createdBy: string;
}

export interface UpdateNotesInput {
  title?: string;
  content?: string;
  lastEditedBy: string;
}

/**
 * Notes Service
 * Manages meeting notes with caching support
 * Uses CachedService for Redis caching capabilities
 */
export class NotesService extends CachedService {
  /**
   * Get notes with full details including creator and editor names
   */
  private async getNotesWithDetails(notesId: string) {
    const notes = await this.db
      .select({
        id: meetingNotes.id,
        callId: meetingNotes.callId,
        title: meetingNotes.title,
        content: meetingNotes.content,
        createdBy: meetingNotes.createdBy,
        lastEditedBy: meetingNotes.lastEditedBy,
        createdAt: meetingNotes.createdAt,
        updatedAt: meetingNotes.updatedAt,
      })
      .from(meetingNotes)
      .where(eq(meetingNotes.id, notesId))
      .limit(1);

    if (!notes[0]) {
      return null;
    }

    // Get creator name
    const creator = await this.db
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, notes[0].createdBy))
      .limit(1);

    // Get last editor name if exists
    let lastEditorName = null;
    if (notes[0].lastEditedBy) {
      const lastEditor = await this.db
        .select({ name: user.name })
        .from(user)
        .where(eq(user.id, notes[0].lastEditedBy))
        .limit(1);
      lastEditorName = lastEditor[0]?.name || null;
    }

    return {
      id: notes[0].id,
      callId: notes[0].callId,
      title: notes[0].title,
      content: notes[0].content,
      createdBy: notes[0].createdBy,
      creatorName: creator[0]?.name || "Unknown",
      lastEditedBy: notes[0].lastEditedBy,
      lastEditorName,
      createdAt: notes[0].createdAt.toISOString(),
      updatedAt: notes[0].updatedAt.toISOString(),
    };
  }

  /**
   * Create new meeting notes
   */
  async createNotes(input: CreateNotesInput) {
    const { callId, title, content, createdBy } = input;

    // Verify call exists
    const call = await this.db
      .select({ id: calls.id })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!call[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    // Create notes
    const [newNotes] = await this.db
      .insert(meetingNotes)
      .values({
        callId,
        title: title || "Meeting Notes",
        content: content || "",
        createdBy,
      })
      .returning();

    if (!newNotes) {
      throw ServiceError.badRequest("Failed to create notes");
    }

    // Invalidate call notes cache
    await this.invalidate(`call:${callId}:notes`);

    return this.getNotesWithDetails(newNotes.id);
  }

  /**
   * Get all notes for a call
   */
  async getNotesByCall(callId: string) {
    const cacheKey = `call:${callId}:notes`;

    // Get note IDs (cached)
    const noteIds = await this.cached(cacheKey, async () => {
      const notesList = await this.db
        .select({ id: meetingNotes.id })
        .from(meetingNotes)
        .where(eq(meetingNotes.callId, callId))
        .orderBy(desc(meetingNotes.createdAt));
      return notesList.map((n) => n.id);
    }, 300);

    // Get full details for each note
    const notesWithDetails = await Promise.all(
      noteIds.map((id) => this.getNotesWithDetails(id))
    );

    return notesWithDetails.filter(Boolean);
  }

  /**
   * Get or create default notes for a call
   */
  async getOrCreateDefaultNotes(callId: string, userId: string) {
    // Check if notes already exist for this call
    const existingNotes = await this.db
      .select({ id: meetingNotes.id })
      .from(meetingNotes)
      .where(eq(meetingNotes.callId, callId))
      .orderBy(meetingNotes.createdAt)
      .limit(1);

    if (existingNotes[0]) {
      return this.getNotesWithDetails(existingNotes[0].id);
    }

    // Verify call exists before creating notes
    const call = await this.db
      .select({ id: calls.id })
      .from(calls)
      .where(eq(calls.id, callId))
      .limit(1);

    if (!call[0]) {
      throw ServiceError.notFound("Call", callId);
    }

    // Create default notes
    const [newNotes] = await this.db
      .insert(meetingNotes)
      .values({
        callId,
        title: "Meeting Notes",
        content: "",
        createdBy: userId,
      })
      .returning();

    if (!newNotes) {
      throw ServiceError.badRequest("Failed to create notes");
    }

    // Invalidate call notes cache
    await this.invalidate(`call:${callId}:notes`);

    return this.getNotesWithDetails(newNotes.id);
  }

  /**
   * Get a single note by ID
   */
  async getNotes(notesId: string) {
    return this.getNotesWithDetails(notesId);
  }

  /**
   * Update notes
   */
  async updateNotes(notesId: string, input: UpdateNotesInput) {
    const notes = await this.db
      .select()
      .from(meetingNotes)
      .where(eq(meetingNotes.id, notesId))
      .limit(1);

    if (!notes[0]) {
      throw ServiceError.notFound("Notes", notesId);
    }

    const updateData: Partial<typeof meetingNotes.$inferInsert> = {
      updatedAt: new Date(),
      lastEditedBy: input.lastEditedBy,
    };

    if (input.title !== undefined) {
      updateData.title = input.title;
    }
    if (input.content !== undefined) {
      updateData.content = input.content;
    }

    await this.db
      .update(meetingNotes)
      .set(updateData)
      .where(eq(meetingNotes.id, notesId));

    // Invalidate call notes cache
    await this.invalidate(`call:${notes[0].callId}:notes`);

    return this.getNotesWithDetails(notesId);
  }

  /**
   * Delete notes
   */
  async deleteNotes(notesId: string, userId: string) {
    const notes = await this.db
      .select()
      .from(meetingNotes)
      .where(eq(meetingNotes.id, notesId))
      .limit(1);

    if (!notes[0]) {
      throw ServiceError.notFound("Notes", notesId);
    }

    // Only creator can delete
    if (notes[0].createdBy !== userId) {
      throw ServiceError.forbidden("Only the creator can delete these notes");
    }

    await this.db.delete(meetingNotes).where(eq(meetingNotes.id, notesId));

    // Invalidate call notes cache
    await this.invalidate(`call:${notes[0].callId}:notes`);

    return { success: true };
  }
}

export const notesService = new NotesService();
