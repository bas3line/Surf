/**
 * CSRF Protection Middleware
 * Implements Double Submit Cookie pattern for CSRF protection
 */

import type { Context, Next } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { timingSafeEqual, randomBytes } from "crypto";

const CSRF_COOKIE_NAME = "csrf_token";
const CSRF_HEADER_NAME = "x-csrf-token";
const CSRF_TOKEN_LENGTH = 32;

// Methods that require CSRF protection
const PROTECTED_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Paths that are exempt from CSRF protection (e.g., API key authenticated endpoints)
const EXEMPT_PATHS = new Set([
  "/api/auth/callback", // OAuth callbacks
  "/api/recording/cleanup", // Admin API key protected
  "/api/calls/:id/transcript", // Internal service calls
  "/health",
  "/health/live",
  "/health/ready",
]);

// Paths that start with these prefixes are exempt (for API routes)
const EXEMPT_API_PREFIXES = [
  "/api/calls/", // Calls API - session authenticated
  "/api/contacts/", // Contacts API - session authenticated
  "/api/schedule/", // Schedule API - session authenticated
  "/api/chat/", // Chat API - session authenticated
  "/api/recordings/", // Recordings API - session authenticated
  "/api/recording/", // Recording API - session authenticated
  "/api/media/", // Media API - session authenticated
  "/api/notes/", // Notes API - session authenticated
  "/api/ai-notes/", // AI Notes API - session authenticated
  "/api/polls/", // Polls API - session authenticated
  "/api/settings/", // Settings API - session authenticated
  "/api/analytics/", // Analytics API - session authenticated
  "/api/calendar/", // Calendar API - session authenticated
  "/api/notifications/", // Notifications API - session authenticated
  "/api/admin/", // Admin API - API key authenticated
  "/api/reactions/", // Reactions API - session authenticated
  "/api/email/", // Email API - public contact form
  "/api/whiteboard/", // Whiteboard API - session authenticated
];

// Paths that start with these prefixes are exempt
const EXEMPT_PREFIXES = [
  "/api/", // All API routes use session cookies with SameSite protection
];

/**
 * Generate a cryptographically secure CSRF token
 */
function generateCsrfToken(): string {
  return randomBytes(CSRF_TOKEN_LENGTH).toString("hex");
}

/**
 * Constant-time comparison for CSRF tokens
 */
function verifyCsrfToken(token: string, expected: string): boolean {
  if (!token || !expected || token.length !== expected.length) {
    return false;
  }

  try {
    return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  } catch {
    return false;
  }
}

/**
 * Check if a path is exempt from CSRF protection
 */
function isExemptPath(path: string): boolean {
  // Check exact matches
  if (EXEMPT_PATHS.has(path)) {
    return true;
  }

  // Check prefixes
  for (const prefix of EXEMPT_PREFIXES) {
    if (path.startsWith(prefix)) {
      return true;
    }
  }

  // Check API prefixes (session-authenticated routes)
  for (const prefix of EXEMPT_API_PREFIXES) {
    if (path.startsWith(prefix)) {
      return true;
    }
  }

  return false;
}

/**
 * Check if request has API key authentication (skip CSRF for service-to-service calls)
 */
function hasApiKeyAuth(c: Context): boolean {
  const apiKey = c.req.header("x-api-key") || c.req.header("x-admin-api-key");
  return !!apiKey;
}

/**
 * CSRF Protection Middleware
 *
 * For GET/HEAD/OPTIONS requests: Sets a CSRF token cookie if not present
 * For POST/PUT/PATCH/DELETE: Validates CSRF token from header matches cookie
 */
export async function csrfProtection(c: Context, next: Next) {
  const method = c.req.method;
  const path = c.req.path;

  // Skip CSRF for exempt paths
  if (isExemptPath(path)) {
    return next();
  }

  // Skip CSRF for API key authenticated requests (service-to-service)
  if (hasApiKeyAuth(c)) {
    return next();
  }

  // For safe methods, ensure CSRF cookie is set
  if (!PROTECTED_METHODS.has(method)) {
    let csrfToken = getCookie(c, CSRF_COOKIE_NAME);

    if (!csrfToken) {
      csrfToken = generateCsrfToken();
      setCookie(c, CSRF_COOKIE_NAME, csrfToken, {
        httpOnly: false, // Must be readable by JavaScript
        secure: process.env.NODE_ENV === "production",
        sameSite: "Strict",
        path: "/",
        maxAge: 60 * 60 * 24, // 24 hours
      });
    }

    // Expose token in response header for initial page loads
    c.header("X-CSRF-Token", csrfToken);

    return next();
  }

  // For protected methods, validate CSRF token
  const cookieToken = getCookie(c, CSRF_COOKIE_NAME);
  const headerToken = c.req.header(CSRF_HEADER_NAME);

  if (!cookieToken || !headerToken) {
    return c.json(
      {
        success: false,
        error: {
          code: "CSRF_MISSING",
          message: "CSRF token is required",
        },
      },
      403
    );
  }

  if (!verifyCsrfToken(headerToken, cookieToken)) {
    return c.json(
      {
        success: false,
        error: {
          code: "CSRF_INVALID",
          message: "Invalid CSRF token",
        },
      },
      403
    );
  }

  return next();
}

/**
 * Generate and return a new CSRF token
 * Useful for API endpoints that need to provide tokens to SPAs
 */
export function getCsrfToken(c: Context): string {
  let csrfToken = getCookie(c, CSRF_COOKIE_NAME);

  if (!csrfToken) {
    csrfToken = generateCsrfToken();
    setCookie(c, CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "Strict",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
  }

  return csrfToken;
}
