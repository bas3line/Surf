import { emailSchema } from "@/validators";
import { auth } from "@surf/auth/auth";
import { db } from "@surf/db";
import { user as userTable } from "@surf/db/schema";
import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { uploadToR2, deleteFromR2 } from "../../lib/r2.js";

// Allowed image MIME types with their magic bytes
const IMAGE_SIGNATURES: Record<string, number[]> = {
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47],
  "image/gif": [0x47, 0x49, 0x46, 0x38],
  "image/webp": [0x52, 0x49, 0x46, 0x46], // RIFF header (WebP starts with RIFF)
};

/**
 * Validate file magic bytes match the claimed MIME type
 */
function validateImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  const signature = IMAGE_SIGNATURES[mimeType];
  if (!signature) {
    return false;
  }

  // Special case for WebP - check for RIFF and WEBP markers
  if (mimeType === "image/webp") {
    return (
      buffer[0] === 0x52 && // R
      buffer[1] === 0x49 && // I
      buffer[2] === 0x46 && // F
      buffer[3] === 0x46 && // F
      buffer[8] === 0x57 && // W
      buffer[9] === 0x45 && // E
      buffer[10] === 0x42 && // B
      buffer[11] === 0x50 // P
    );
  }

  // Check magic bytes for other formats
  for (let i = 0; i < signature.length; i++) {
    if (buffer[i] !== signature[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Generate a unique key for profile images
 */
function generateProfileImageKey(userId: string, extension: string): string {
  const timestamp = Date.now();
  const randomId = Math.random().toString(36).substring(2, 8);
  return `profiles/${userId}/${timestamp}-${randomId}.${extension}`;
}

const authRouter = new Hono<{ Variables: ReqVariables }>();

const updateProfileSchema = z.object({
  name: z.string().min(1, "Name is required").max(100, "Name is too long"),
});

/**
 * POST /check-email
 * Check if an email already exists in the system
 */
authRouter.post(
  "/check-email",
  zValidator("json", emailSchema),
  async (c: Context) => {
    try {
      const { email } = await c.req.json<{ email: string }>();
      const normalizedEmail = email.toLowerCase().trim();

      const existingUser = await db
        .select({ id: userTable.id })
        .from(userTable)
        .where(eq(userTable.email, normalizedEmail))
        .limit(1);

      return c.json({ exists: existingUser.length > 0 });
    } catch (error) {
      console.error("[POST /check-email] Error:", error);
      return c.json({ error: "Internal server error" }, 500);
    }
  }
);

/**
 * GET /error
 * Redirect specific Better Auth error to app
 */
authRouter.get("/error", async (c) => {
  const url = new URL(c.req.url);
  const error = url.searchParams.get("error");

  if (error === "please_restart_the_process") {
    return c.redirect("/app", 302);
  }
  return auth.handler(c.req.raw);
});

/**
 * POST|GET /*
 * Better Auth handler for all auth-related requests
 */
authRouter.on(["POST", "GET"], "/*", async (c: Context) => {
  return auth.handler(c.req.raw);
});

/**
 * PATCH /update-profile
 * Update user profile information
 */
authRouter.patch("/update-profile", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const result = updateProfileSchema.safeParse(body);

    if (!result.success) {
      return c.json(
        { message: result.error.issues[0]?.message || "Invalid input" },
        400
      );
    }

    const { name } = result.data;
    await db
      .update(userTable)
      .set({ name, updatedAt: new Date() })
      .where(eq(userTable.id, user.id));

    return c.json({ message: "Profile updated successfully" });
  } catch (err) {
    console.error("[PATCH /update-profile] Error:", err);
    return c.json({ message: "An unexpected error occurred" }, 500);
  }
});

/**
 * PATCH /update-profile-image
 * Handle profile image upload - stores in R2 object storage
 */
authRouter.patch("/update-profile-image", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const formData = await c.req.formData();
    const image = formData.get("image") as File;

    if (!image) {
      return c.json({ message: "No image provided" }, 400);
    }

    // Validate MIME type is an allowed image type
    const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!allowedTypes.includes(image.type)) {
      return c.json({
        message: "Invalid image type. Allowed: JPEG, PNG, GIF, WebP"
      }, 400);
    }

    // Validate file size (max 5MB)
    if (image.size > 5 * 1024 * 1024) {
      return c.json({ message: "Image size must be less than 5MB" }, 400);
    }

    // Read file into buffer
    const arrayBuffer = await image.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Validate magic bytes match claimed MIME type
    if (!validateImageMagicBytes(buffer, image.type)) {
      return c.json({
        message: "File content does not match declared type"
      }, 400);
    }

    // Get file extension from MIME type
    const extensions: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/gif": "gif",
      "image/webp": "webp",
    };
    const extension = extensions[image.type] || "jpg";

    // Generate unique key for R2
    const key = generateProfileImageKey(user.id, extension);

    // Upload to R2
    const uploadResult = await uploadToR2(key, buffer, image.type, {
      userId: user.id,
      originalName: image.name,
    });

    if (!uploadResult) {
      return c.json({
        message: "Storage service unavailable. Please try again later."
      }, 503);
    }

    // Get the current user to check for old image
    const [currentUser] = await db
      .select({ image: userTable.image })
      .from(userTable)
      .where(eq(userTable.id, user.id))
      .limit(1);

    // Delete old image from R2 if it exists and is an R2 URL
    if (currentUser?.image && currentUser.image.includes("/profiles/")) {
      const oldKey = currentUser.image.split("/profiles/")[1];
      if (oldKey) {
        await deleteFromR2(`profiles/${oldKey}`).catch((err) => {
          console.warn("[update-profile-image] Failed to delete old image:", err);
        });
      }
    }

    // Update user with new image URL
    await db
      .update(userTable)
      .set({ image: uploadResult.url, updatedAt: new Date() })
      .where(eq(userTable.id, user.id));

    return c.json({
      message: "Profile image updated successfully",
      image: uploadResult.url,
    });
  } catch (err) {
    console.error("[PATCH /update-profile-image] Error:", err);
    const errorMessage =
      err instanceof Error ? err.message : "An unexpected error occurred";
    return c.json({ message: errorMessage }, 500);
  }
});

export default authRouter;
