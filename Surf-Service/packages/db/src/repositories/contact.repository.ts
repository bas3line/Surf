/**
 * Contact Repository
 * Handles all contact-related database operations
 */

import { contacts, contactRequests, user } from "../schema";
import {
  BaseRepository,
  type Database,
  type DbOrTx,
  type PaginationOptions,
  type PaginatedResult,
  calculatePagination,
  createPaginatedResult,
  eq,
  and,
  or,
  sql,
  desc,
} from "./base.repository";

/**
 * Contact insert type
 */
export type ContactInsert = typeof contacts.$inferInsert;

/**
 * Contact select type
 */
export type ContactSelect = typeof contacts.$inferSelect;

/**
 * Contact request insert type
 */
export type ContactRequestInsert = typeof contactRequests.$inferInsert;

/**
 * Contact request select type
 */
export type ContactRequestSelect = typeof contactRequests.$inferSelect;

/**
 * Contact with user info
 */
export interface ContactWithUser extends ContactSelect {
  contact: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  };
}

/**
 * Contact request with sender info
 */
export interface ContactRequestWithSender extends ContactRequestSelect {
  sender: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  };
}

/**
 * Contact Repository
 */
export class ContactRepository extends BaseRepository {
  constructor(db: Database) {
    super(db);
  }

  /**
   * Get all contacts for a user
   */
  async findByUserId(
    userId: string,
    options?: PaginationOptions,
    tx?: DbOrTx
  ): Promise<ContactWithUser[]> {
    const db = this.getDb(tx);
    const { limit, offset } = calculatePagination(options);

    return db
      .select({
        userId: contacts.userId,
        contactId: contacts.contactId,
        createdAt: contacts.createdAt,
        contact: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(contacts)
      .innerJoin(user, eq(contacts.contactId, user.id))
      .where(eq(contacts.userId, userId))
      .orderBy(desc(contacts.createdAt))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Get contacts with pagination
   */
  async findByUserIdPaginated(
    userId: string,
    options: PaginationOptions = {},
    tx?: DbOrTx
  ): Promise<PaginatedResult<ContactWithUser>> {
    const db = this.getDb(tx);
    const { page, limit, offset } = calculatePagination(options);

    const items = await db
      .select({
        userId: contacts.userId,
        contactId: contacts.contactId,
        createdAt: contacts.createdAt,
        contact: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      // .from(user)
      .from(contacts)
      .innerJoin(user, eq(contacts.contactId, user.id))
      .where(eq(contacts.userId, userId))
      .orderBy(desc(contacts.createdAt))
      .limit(limit)
      .offset(offset);

    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(contacts)
      .where(eq(contacts.userId, userId));

    const total = countResult[0]?.count ?? 0;

    return createPaginatedResult(items, total, { page, limit });
  }

  /**
   * Check if two users are contacts
   */
  async areContacts(
    userId: string,
    contactId: string,
    tx?: DbOrTx
  ): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(contacts)
      .where(
        and(eq(contacts.userId, userId), eq(contacts.contactId, contactId))
      )
      .limit(1);

    return result.length > 0;
  }

  /**
   * Add a contact (bidirectional - adds both directions)
   */
  async addContact(
    userId: string,
    contactId: string,
    tx?: DbOrTx
  ): Promise<void> {
    const db = this.getDb(tx);

    await db.insert(contacts).values([
      { userId, contactId },
      { userId: contactId, contactId: userId },
    ]);
  }

  /**
   * Remove a contact (bidirectional - removes both directions)
   */
  async removeContact(
    userId: string,
    contactId: string,
    tx?: DbOrTx
  ): Promise<boolean> {
    const db = this.getDb(tx);

    const result = await db
      .delete(contacts)
      .where(
        or(
          and(eq(contacts.userId, userId), eq(contacts.contactId, contactId)),
          and(eq(contacts.userId, contactId), eq(contacts.contactId, userId))
        )
      )
      .returning();

    return result.length > 0;
  }

  /**
   * Count contacts for a user
   */
  async countByUserId(userId: string, tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(contacts)
      .where(eq(contacts.userId, userId));

    return result[0]?.count ?? 0;
  }

  // ============ Contact Requests ============

  /**
   * Create a contact request
   */
  async createRequest(
    data: ContactRequestInsert,
    tx?: DbOrTx
  ): Promise<ContactRequestSelect> {
    const db = this.getDb(tx);
    const result = await db.insert(contactRequests).values(data).returning();
    if (!result[0]) {
      throw new Error("Failed to create contact request");
    }
    return result[0];
  }

  /**
   * Find contact request by ID
   */
  async findRequestById(
    requestId: string,
    tx?: DbOrTx
  ): Promise<ContactRequestSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .select()
      .from(contactRequests)
      .where(eq(contactRequests.id, requestId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Find contact request by ID with sender info
   */
  async findRequestByIdWithSender(
    requestId: string,
    tx?: DbOrTx
  ): Promise<ContactRequestWithSender | null> {
    const db = this.getDb(tx);
    const result = await db
      .select({
        id: contactRequests.id,
        senderId: contactRequests.senderId,
        receiverEmail: contactRequests.receiverEmail,
        receiverId: contactRequests.receiverId,
        status: contactRequests.status,
        note: contactRequests.note,
        createdAt: contactRequests.createdAt,
        sender: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(contactRequests)
      .innerJoin(user, eq(contactRequests.senderId, user.id))
      .where(eq(contactRequests.id, requestId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Get pending contact requests for a user (received)
   */
  async findPendingRequestsForUser(
    userId: string,
    tx?: DbOrTx
  ): Promise<ContactRequestWithSender[]> {
    const db = this.getDb(tx);

    return db
      .select({
        id: contactRequests.id,
        senderId: contactRequests.senderId,
        receiverEmail: contactRequests.receiverEmail,
        receiverId: contactRequests.receiverId,
        status: contactRequests.status,
        note: contactRequests.note,
        createdAt: contactRequests.createdAt,
        sender: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(contactRequests)
      .innerJoin(user, eq(contactRequests.senderId, user.id))
      .where(
        and(
          eq(contactRequests.receiverId, userId),
          eq(contactRequests.status, "pending")
        )
      )
      .orderBy(desc(contactRequests.createdAt));
  }

  /**
   * Get sent contact requests by a user
   */
  async findSentRequests(
    senderId: string,
    tx?: DbOrTx
  ): Promise<ContactRequestSelect[]> {
    const db = this.getDb(tx);

    return db
      .select()
      .from(contactRequests)
      .where(eq(contactRequests.senderId, senderId))
      .orderBy(desc(contactRequests.createdAt));
  }

  /**
   * Check if a pending request exists between two users
   */
  async hasPendingRequest(
    senderId: string,
    receiverEmail: string,
    tx?: DbOrTx
  ): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(contactRequests)
      .where(
        and(
          eq(contactRequests.senderId, senderId),
          eq(contactRequests.receiverEmail, receiverEmail.toLowerCase()),
          eq(contactRequests.status, "pending")
        )
      )
      .limit(1);

    return result.length > 0;
  }

  /**
   * Update contact request status
   */
  async updateRequestStatus(
    requestId: string,
    status: "accepted" | "rejected",
    tx?: DbOrTx
  ): Promise<ContactRequestSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(contactRequests)
      .set({ status })
      .where(eq(contactRequests.id, requestId))
      .returning();

    return result[0] || null;
  }

  /**
   * Link contact request to receiver ID when user signs up
   */
  async linkRequestToReceiver(
    receiverEmail: string,
    receiverId: string,
    tx?: DbOrTx
  ): Promise<void> {
    const db = this.getDb(tx);
    await db
      .update(contactRequests)
      .set({ receiverId })
      .where(
        and(
          eq(contactRequests.receiverEmail, receiverEmail.toLowerCase()),
          eq(contactRequests.status, "pending")
        )
      );
  }

  /**
   * Delete a contact request
   */
  async deleteRequest(requestId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .delete(contactRequests)
      .where(eq(contactRequests.id, requestId))
      .returning();

    return result.length > 0;
  }
}
