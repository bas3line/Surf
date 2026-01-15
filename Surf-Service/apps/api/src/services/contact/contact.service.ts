import { contactRequests, contacts, user as userTable } from "@surf/db/schema";
import { and, eq, or } from "drizzle-orm";
import { emailService } from "@/services/email/email.service";
import { CachedService, ServiceError } from "../base.service";

/**
 * Contact Service
 * Manages user contacts and contact requests with caching support
 * Uses CachedService for Redis caching capabilities
 */
export class ContactService extends CachedService {
  /**
   * Send contact invitation
   */
  async sendInvitation(data: {
    senderId: string;
    receiverEmail: string;
    senderEmail: string;
    senderName?: string;
  }) {
    const { senderId, receiverEmail, senderEmail, senderName } = data;

    // Normalize emails to lowercase for comparison
    const normalizedReceiverEmail = receiverEmail.toLowerCase().trim();
    const normalizedSenderEmail = senderEmail.toLowerCase().trim();

    if (normalizedReceiverEmail === normalizedSenderEmail) {
      throw ServiceError.badRequest("You cannot send a contact request to yourself.");
    }

    const [receiver] = await this.db
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(userTable.email, normalizedReceiverEmail));

    if (!receiver) {
      console.log(`[ContactService] User not found: ${normalizedReceiverEmail}, sending invitation email`);
      const result = await emailService.sendContactInvitation(
        normalizedReceiverEmail,
        senderName || "Someone",
        senderId
      );

      if (!result.success) {
        console.error("[ContactService] Email send failed:", result.error);
        throw ServiceError.badRequest(`Failed to send invitation email: ${result.error}`);
      }

      return { message: "Invitation email sent successfully" };
    }

    console.log(`[ContactService] User found: ${normalizedReceiverEmail}, adding as contact directly`);

    const receiverId = receiver.id;

    const [existingRelation] = await this.db
      .select({ check: contacts.userId })
      .from(contacts)
      .where(
        and(eq(contacts.userId, senderId), eq(contacts.contactId, receiverId))
      )
      .limit(1);

    if (existingRelation) {
      throw ServiceError.conflict("You are already contacts with this user.");
    }

    // Directly add as contacts if user is on the platform
    await this.db.insert(contacts).values([
      { userId: senderId, contactId: receiverId, createdAt: new Date() },
      { userId: receiverId, contactId: senderId, createdAt: new Date() },
    ]);

    // Invalidate contacts cache for both users
    await this.invalidate(
      `user:${senderId}:contacts`,
      `user:${receiverId}:contacts`
    );

    return { message: "Contact added successfully." };
  }

  /**
   * Get pending contact requests for user
   */
  async getPendingRequests(userId: string) {
    const pendingRequests = await this.db
      .select({
        id: contactRequests.id,
        senderId: contactRequests.senderId,
        senderName: userTable.name,
        senderEmail: userTable.email,
        profilePictureUrl: userTable.image,
        createdAt: contactRequests.createdAt,
      })
      .from(contactRequests)
      .leftJoin(userTable, eq(contactRequests.senderId, userTable.id))
      .where(
        and(
          eq(contactRequests.receiverId, userId),
          eq(contactRequests.status, "pending")
        )
      );

    const requests = pendingRequests.map((r) => ({
      ...r,
      senderName: r.senderName || "",
      senderEmail: r.senderEmail || "",
      profilePictureUrl: r.profilePictureUrl || null,
    }));

    return requests;
  }

  /**
   * Accept contact request
   */
  async acceptRequest(requestId: string, userId: string) {
    return await this.withTransaction(async (tx) => {
      const [request] = await tx
        .select()
        .from(contactRequests)
        .where(
          and(
            eq(contactRequests.id, requestId),
            eq(contactRequests.receiverId, userId),
            eq(contactRequests.status, "pending")
          )
        );

      if (!request) {
        throw ServiceError.notFound("Contact request", requestId);
      }

      const senderId = request.senderId;

      await tx
        .update(contactRequests)
        .set({ status: "accepted" })
        .where(eq(contactRequests.id, requestId));

      await tx.insert(contacts).values([
        { userId: userId, contactId: senderId, createdAt: new Date() },
        { userId: senderId, contactId: userId, createdAt: new Date() },
      ]);

      // Invalidate contacts cache for both users (outside transaction)
      await this.invalidate(
        `user:${userId}:contacts`,
        `user:${senderId}:contacts`
      );

      return { message: "Contact request accepted." };
    });
  }

  /**
   * Reject contact request
   */
  async rejectRequest(requestId: string, userId: string) {
    const result = await this.db
      .update(contactRequests)
      .set({ status: "rejected" })
      .where(
        and(
          eq(contactRequests.id, requestId),
          eq(contactRequests.receiverId, userId),
          eq(contactRequests.status, "pending")
        )
      );

    if (!result.rowCount || result.rowCount === 0) {
      throw ServiceError.notFound("Contact request", requestId);
    }

    return { message: "Contact request rejected." };
  }

  /**
   * Get all contacts for user
   */
  async getContacts(userId: string) {
    const cacheKey = `user:${userId}:contacts`;

    return this.cached(cacheKey, async () => {
      const userContacts = await this.db
        .select({
          id: userTable.id,
          name: userTable.name,
          email: userTable.email,
          image: userTable.image,
          createdAt: contacts.createdAt,
        })
        .from(contacts)
        .leftJoin(userTable, eq(contacts.contactId, userTable.id))
        .where(eq(contacts.userId, userId));

      return userContacts;
    }, 600); // Cache for 10 minutes
  }

  /**
   * Delete contact
   */
  async deleteContact(userId: string, contactId: string) {
    await this.withTransaction(async (tx) => {
      await tx
        .delete(contacts)
        .where(
          or(
            and(eq(contacts.userId, userId), eq(contacts.contactId, contactId)),
            and(eq(contacts.userId, contactId), eq(contacts.contactId, userId))
          )
        );
    });

    // Invalidate contacts cache for both users
    await this.invalidate(
      `user:${userId}:contacts`,
      `user:${contactId}:contacts`
    );

    return { message: "Contact deleted successfully." };
  }
}

export const contactService = new ContactService();
