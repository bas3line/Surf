import { user as userTable, account as accountTable } from "@surf/db/schema";
import { eq, and } from "drizzle-orm";
import { CachedService, ServiceError } from "../base.service";
import { createId } from "@paralleldrive/cuid2";
import bcrypt from "bcryptjs";

/**
 * Auth Service
 * Handles user authentication, profile management, and account operations
 * Uses CachedService for Redis caching capabilities
 */
export class AuthService extends CachedService {
  /**
   * Check if an email already exists in the database
   * @param email - Email to check
   * @returns Promise<boolean> - True if email exists, false otherwise
   */
  async checkEmailExists(email: string): Promise<boolean> {
    try {
      const normalizedEmail = email.toLowerCase().trim();

      const existingUser = await this.db
        .select({ id: userTable.id })
        .from(userTable)
        .where(eq(userTable.email, normalizedEmail))
        .limit(1);

      return existingUser.length > 0;
    } catch (error) {
      console.error("[AuthService] Error checking email:", error);
      throw ServiceError.badRequest("Failed to check email existence");
    }
  }

  /**
   * Update user profile information
   * @param userId - User ID
   * @param data - Profile data to update
   * @returns Promise<void>
   */
  async updateProfile(
    userId: string,
    data: { name: string }
  ): Promise<void> {
    try {
      await this.db
        .update(userTable)
        .set({
          name: data.name,
          updatedAt: new Date()
        })
        .where(eq(userTable.id, userId));

      // Invalidate user-related caches
      await this.invalidate(
        `user:${userId}:profile`,
        `user:${userId}:settings`
      );
    } catch (error) {
      console.error("[AuthService] Error updating profile:", error);
      throw ServiceError.badRequest("Failed to update profile");
    }
  }

  /**
   * Update user profile image
   * @param userId - User ID
   * @param image - Image file
   * @returns Promise<string> - Data URL of the uploaded image
   */
  async updateProfileImage(
    userId: string,
    image: File
  ): Promise<string> {
    try {
      // Validate file type
      if (!image.type.startsWith("image/")) {
        throw ServiceError.badRequest("File must be an image");
      }

      // Validate file size (max 5MB)
      if (image.size > 5 * 1024 * 1024) {
        throw ServiceError.badRequest("Image size must be less than 5MB");
      }

      // Convert image to base64
      const buffer = await image.arrayBuffer();
      const base64 = Buffer.from(buffer).toString("base64");
      const dataUrl = `data:${image.type};base64,${base64}`;

      // Update user profile with the new image
      await this.db
        .update(userTable)
        .set({
          image: dataUrl,
          updatedAt: new Date(),
        })
        .where(eq(userTable.id, userId));

      // Invalidate user-related caches
      await this.invalidate(
        `user:${userId}:profile`,
        `user:${userId}:contacts`
      );

      return dataUrl;
    } catch (error) {
      console.error("[AuthService] Error updating profile image:", error);
      if (error instanceof ServiceError) {
        throw error;
      }
      throw ServiceError.badRequest("Failed to update profile image");
    }
  }

  /**
   * Get user by ID
   * @param userId - User ID
   * @returns Promise<User | null>
   */
  async getUserById(userId: string) {
    const cacheKey = `user:${userId}:profile`;

    return this.cached(cacheKey, async () => {
      const users = await this.db
        .select()
        .from(userTable)
        .where(eq(userTable.id, userId))
        .limit(1);

      return users[0] || null;
    }, 300);
  }

  /**
   * Get user by email
   * @param email - User email
   * @returns Promise<User | null>
   */
  async getUserByEmail(email: string) {
    try {
      const normalizedEmail = email.toLowerCase().trim();

      const users = await this.db
        .select()
        .from(userTable)
        .where(eq(userTable.email, normalizedEmail))
        .limit(1);

      return users[0] || null;
    } catch (error) {
      console.error("[AuthService] Error getting user by email:", error);
      throw ServiceError.badRequest("Failed to get user by email");
    }
  }

  /**
   * Sign up a new user with email and password
   * @param email - User email
   * @param password - User password
   * @param name - User name
   * @returns Promise<{ userId: string; message: string }>
   */
  async signUpWithEmail(data: {
    email: string;
    password: string;
    name: string;
  }) {
    const { email, password, name } = data;
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user already exists
    const existingUser = await this.getUserByEmail(normalizedEmail);
    if (existingUser) {
      throw ServiceError.conflict("User with this email already exists");
    }

    // Validate password strength
    if (password.length < 8) {
      throw ServiceError.badRequest("Password must be at least 8 characters long");
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user and account in transaction
    const userId = createId();
    const now = new Date();

    await this.withTransaction(async (tx) => {
      await tx.insert(userTable).values({
        id: userId,
        email: normalizedEmail,
        name,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
      });

      // Create credential account
      const accountId = createId();
      await tx.insert(accountTable).values({
        id: accountId,
        accountId: normalizedEmail,
        providerId: "credential",
        userId,
        password: hashedPassword,
        createdAt: now,
        updatedAt: now,
      });
    });

    return {
      userId,
      message: "Account created successfully",
    };
  }

  /**
   * Sign in a user with email and password
   * @param email - User email
   * @param password - User password
   * @returns Promise<{ user: User; message: string }>
   */
  async signInWithEmail(data: { email: string; password: string }) {
    const { email, password } = data;
    const normalizedEmail = email.toLowerCase().trim();

    // Get user
    const user = await this.getUserByEmail(normalizedEmail);
    if (!user) {
      throw ServiceError.unauthorized("Invalid email or password");
    }

    // Get credential account
    const accounts = await this.db
      .select()
      .from(accountTable)
      .where(
        and(
          eq(accountTable.userId, user.id),
          eq(accountTable.providerId, "credential")
        )
      )
      .limit(1);

    const account = accounts[0];
    if (!account || !account.password) {
      throw ServiceError.unauthorized("Invalid email or password");
    }

    // Verify password
    const isValid = await bcrypt.compare(password, account.password);
    if (!isValid) {
      throw ServiceError.unauthorized("Invalid email or password");
    }

    return {
      user,
      message: "Signed in successfully",
    };
  }
}

export const authService = new AuthService();
