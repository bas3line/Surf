/**
 * User Repository
 * Handles all user-related database operations
 */

import { user } from "../schema";
import {
  BaseRepository,
  type Database,
  type DbOrTx,
  type PaginationOptions,
  type PaginatedResult,
  calculatePagination,
  createPaginatedResult,
  eq,
  or,
  sql,
  inArray,
  ilike,
} from "./base.repository";

/**
 * User insert type
 */
export type UserInsert = typeof user.$inferInsert;

/**
 * User select type
 */
export type UserSelect = typeof user.$inferSelect;

/**
 * User Repository
 */
export class UserRepository extends BaseRepository {
  constructor(db: Database) {
    super(db);
  }

  /**
   * Find user by ID
   */
  async findById(id: string, tx?: DbOrTx): Promise<UserSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .select()
      .from(user)
      .where(eq(user.id, id))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Find users by IDs
   */
  async findByIds(ids: string[], tx?: DbOrTx): Promise<UserSelect[]> {
    if (ids.length === 0) return [];

    const db = this.getDb(tx);
    return db.select().from(user).where(inArray(user.id, ids));
  }

  /**
   * Find user by email
   */
  async findByEmail(email: string, tx?: DbOrTx): Promise<UserSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .select()
      .from(user)
      .where(eq(user.email, email.toLowerCase()))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Find users by emails
   */
  async findByEmails(emails: string[], tx?: DbOrTx): Promise<UserSelect[]> {
    if (emails.length === 0) return [];

    const db = this.getDb(tx);
    const normalizedEmails = emails.map((e) => e.toLowerCase());

    return db.select().from(user).where(inArray(user.email, normalizedEmails));
  }

  /**
   * Check if email exists
   */
  async emailExists(email: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(user)
      .where(eq(user.email, email.toLowerCase()))
      .limit(1);

    return result.length > 0;
  }

  /**
   * Search users by name or email
   */
  async search(
    query: string,
    options?: PaginationOptions,
    tx?: DbOrTx
  ): Promise<UserSelect[]> {
    const db = this.getDb(tx);
    const searchPattern = `%${query}%`;
    const { limit, offset } = calculatePagination(options);

    return db
      .select()
      .from(user)
      .where(or(ilike(user.name, searchPattern), ilike(user.email, searchPattern)))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Search users with pagination
   */
  async searchPaginated(
    query: string,
    options: PaginationOptions = {},
    tx?: DbOrTx
  ): Promise<PaginatedResult<UserSelect>> {
    const db = this.getDb(tx);
    const { page, limit, offset } = calculatePagination(options);
    const searchPattern = `%${query}%`;

    const condition = or(
      ilike(user.name, searchPattern),
      ilike(user.email, searchPattern)
    );

    // Get items
    const items = await db
      .select()
      .from(user)
      .where(condition)
      .limit(limit)
      .offset(offset);

    // Get total count
    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(user)
      .where(condition);

    const total = countResult[0]?.count ?? 0;

    return createPaginatedResult(items, total, { page, limit });
  }

  /**
   * Create a new user
   */
  async create(data: UserInsert, tx?: DbOrTx): Promise<UserSelect> {
    const db = this.getDb(tx);
    const result = await db.insert(user).values(data).returning();
    if (!result[0]) {
      throw new Error("Failed to create user");
    }
    return result[0];
  }

  /**
   * Update user profile
   */
  async updateProfile(
    userId: string,
    data: { name?: string; image?: string },
    tx?: DbOrTx
  ): Promise<UserSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(user)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId))
      .returning();

    return result[0] || null;
  }

  /**
   * Verify user email
   */
  async verifyEmail(userId: string, tx?: DbOrTx): Promise<UserSelect | null> {
    const db = this.getDb(tx);
    const result = await db
      .update(user)
      .set({
        emailVerified: true,
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId))
      .returning();

    return result[0] || null;
  }

  /**
   * Delete user by ID
   */
  async delete(userId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db.delete(user).where(eq(user.id, userId)).returning();
    return result.length > 0;
  }

  /**
   * Count all users
   */
  async count(tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(user);

    return result[0]?.count ?? 0;
  }

  /**
   * Count verified users
   */
  async countVerified(tx?: DbOrTx): Promise<number> {
    const db = this.getDb(tx);
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(user)
      .where(eq(user.emailVerified, true));

    return result[0]?.count ?? 0;
  }

  /**
   * Check if user exists
   */
  async exists(userId: string, tx?: DbOrTx): Promise<boolean> {
    const db = this.getDb(tx);
    const result = await db
      .select({ exists: sql<boolean>`1` })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    return result.length > 0;
  }
}
