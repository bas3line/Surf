/**
 * Authentication Middleware
 * Provides authentication and authorization middleware for Hono routes
 */

import type { Context, Next } from "hono";
import { auth } from "@surf/auth/auth";
import { timingSafeEqual } from "crypto";
import type { ReqVariables } from "../index.js";

/**
 * Constant-time string comparison to prevent timing attacks
 * @param a First string to compare
 * @param b Second string to compare
 * @returns true if strings are equal
 */
function secureCompare(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }

  // Pad strings to same length to prevent length-based timing attacks
  const maxLength = Math.max(a.length, b.length);
  const aPadded = a.padEnd(maxLength, "\0");
  const bPadded = b.padEnd(maxLength, "\0");

  try {
    return timingSafeEqual(Buffer.from(aPadded), Buffer.from(bPadded)) && a.length === b.length;
  } catch {
    return false;
  }
}

type AuthContext = Context<{ Variables: ReqVariables }>;

/**
 * Requires the user to be authenticated
 * Returns 401 if not authenticated
 */
export async function requireAuth(c: AuthContext, next: Next) {
  const user = c.get("user");
  const session = c.get("session");

  if (!user || !session) {
    return c.json(
      {
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        },
      },
      401
    );
  }

  return next();
}

/**
 * Allows both authenticated and anonymous access
 * Sets user to null if not authenticated, but continues
 */
export async function optionalAuth(c: AuthContext, next: Next) {
  // The session middleware already sets user to null if not authenticated
  // This middleware just explicitly allows anonymous access
  return next();
}

/**
 * Role-based access control middleware factory
 * @param roles - Array of allowed roles
 */
export function requireRole(...roles: string[]) {
  return async (c: AuthContext, next: Next) => {
    const user = c.get("user");

    if (!user) {
      return c.json(
        {
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Authentication required",
          },
        },
        401
      );
    }

    // Check if user has required role
    // Assumes user object has a 'role' field
    const userRole = (user as { role?: string }).role || "user";

    if (!roles.includes(userRole)) {
      return c.json(
        {
          success: false,
          error: {
            code: "FORBIDDEN",
            message: "Insufficient permissions",
          },
        },
        403
      );
    }

    return next();
  };
}

/**
 * Validates X-API-Key header for internal service-to-service calls
 * Used for communication with Shonen-Media and Shonen-AI
 */
export function requireApiKey(expectedKey?: string) {
  return async (c: Context, next: Next) => {
    const apiKey = c.req.header("X-API-Key");

    if (!apiKey) {
      return c.json(
        {
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "API key required",
          },
        },
        401
      );
    }

    // If a specific key is expected, validate it
    const keyToCheck = expectedKey || process.env.INTERNAL_API_KEY;

    // Fail closed: if no API key is configured, deny access
    if (!keyToCheck) {
      console.error("[requireApiKey] No API key configured - denying access");
      return c.json(
        {
          success: false,
          error: {
            code: "SERVICE_MISCONFIGURED",
            message: "API key validation not configured",
          },
        },
        500
      );
    }

    // Use constant-time comparison to prevent timing attacks
    if (!secureCompare(apiKey, keyToCheck)) {
      return c.json(
        {
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Invalid API key",
          },
        },
        401
      );
    }

    return next();
  };
}

/**
 * Extract authenticated user from context
 * Throws error if user is not authenticated
 * @throws Error if user is not authenticated
 */
export function getAuthUser(c: AuthContext) {
  const user = c.get("user");

  if (!user) {
    throw new Error("User not authenticated");
  }

  return user;
}

/**
 * Extract user from context, returns null if not authenticated
 */
export function getOptionalUser(c: AuthContext) {
  return c.get("user") || null;
}

/**
 * Get session from context
 * Returns null if no session exists
 */
export function getSession(c: AuthContext) {
  return c.get("session") || null;
}

/**
 * Middleware to verify session is still valid
 * Checks against the auth service to ensure session hasn't been revoked
 */
export async function verifySession(c: AuthContext, next: Next) {
  const session = c.get("session");

  if (!session) {
    return c.json(
      {
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "No active session",
        },
      },
      401
    );
  }

  // Verify session is still valid with the auth service
  try {
    const currentSession = await auth.api.getSession({
      headers: c.req.raw.headers,
    });

    if (!currentSession || currentSession.session.id !== session.id) {
      return c.json(
        {
          success: false,
          error: {
            code: "SESSION_EXPIRED",
            message: "Session has expired or been revoked",
          },
        },
        401
      );
    }
  } catch {
    return c.json(
      {
        success: false,
        error: {
          code: "SESSION_VERIFICATION_FAILED",
          message: "Unable to verify session",
        },
      },
      401
    );
  }

  return next();
}
