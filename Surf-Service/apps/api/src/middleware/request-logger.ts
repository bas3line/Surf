/**
 * Request Logging Middleware
 * Logs incoming requests and outgoing responses with timing information
 */

import type { Context, Next } from "hono";
import { logger, createRequestLogger, type Logger } from "../lib/logger.js";

// Generate a unique request ID
function generateRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
}

// Get client IP address from request
function getClientIp(c: Context): string {
  return (
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    c.req.header("x-real-ip") ||
    c.req.header("cf-connecting-ip") ||
    "unknown"
  );
}

// Paths to skip logging (health checks, metrics, etc.)
const SKIP_PATHS = ["/health", "/health/live", "/health/ready", "/metrics"];

// Sensitive paths that should have reduced logging
const SENSITIVE_PATHS = ["/api/auth/login", "/api/auth/signup", "/api/auth/reset-password"];

/**
 * Request logging middleware
 * Logs request start, duration, and response status
 */
export function requestLogger() {
  return async (c: Context, next: Next) => {
    const path = c.req.path;

    // Skip logging for health checks and metrics
    if (SKIP_PATHS.some((skip) => path.startsWith(skip))) {
      return next();
    }

    const requestId = generateRequestId();
    const startTime = performance.now();

    // Get user info if available
    const user = c.get("user") as { id?: string } | null;
    const userId = user?.id;

    // Create request-scoped logger
    const reqLogger = createRequestLogger(requestId, userId);

    // Store logger and request ID in context for use in handlers
    c.set("logger" as never, reqLogger as never);
    c.set("requestId" as never, requestId as never);

    // Set request ID header for tracing
    c.header("X-Request-ID", requestId);

    // Determine if this is a sensitive path
    const isSensitive = SENSITIVE_PATHS.some((p) => path.startsWith(p));

    // Log request start
    const logData: Record<string, unknown> = {
      type: "request",
      method: c.req.method,
      path,
      query: isSensitive ? "[REDACTED]" : c.req.query(),
      ip: getClientIp(c),
      userAgent: c.req.header("user-agent"),
    };

    if (userId) {
      logData.userId = userId;
    }

    reqLogger.info(logData, `→ ${c.req.method} ${path}`);

    try {
      await next();
    } catch (error) {
      // Log error and re-throw
      const duration = Math.round(performance.now() - startTime);

      reqLogger.error(
        {
          type: "request",
          method: c.req.method,
          path,
          status: 500,
          duration,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        `← ${c.req.method} ${path} 500 (${duration}ms)`
      );

      throw error;
    }

    // Log response
    const duration = Math.round(performance.now() - startTime);
    const status = c.res.status;

    const responseLog: Record<string, unknown> = {
      type: "response",
      method: c.req.method,
      path,
      status,
      duration,
    };

    // Add warning for slow requests
    if (duration > 1000) {
      responseLog.slow = true;
    }

    // Choose log level based on status
    const logLevel = status >= 500 ? "error" : status >= 400 ? "warn" : "info";

    reqLogger[logLevel](
      responseLog,
      `← ${c.req.method} ${path} ${status} (${duration}ms)`
    );
  };
}

/**
 * Get logger from context
 * Returns the request-scoped logger or falls back to default logger
 */
export function getLogger(c: Context): Logger {
  return (c.get("logger" as never) as Logger) || logger;
}

/**
 * Get request ID from context
 */
export function getRequestId(c: Context): string | undefined {
  return c.get("requestId" as never) as string | undefined;
}

/**
 * Minimal request logger for high-throughput endpoints
 * Only logs errors and slow requests
 */
export function minimalRequestLogger(slowThresholdMs = 500) {
  return async (c: Context, next: Next) => {
    const requestId = generateRequestId();
    const startTime = performance.now();

    c.set("requestId" as never, requestId as never);
    c.header("X-Request-ID", requestId);

    try {
      await next();
    } catch (error) {
      const duration = Math.round(performance.now() - startTime);
      logger.error(
        {
          requestId,
          method: c.req.method,
          path: c.req.path,
          status: 500,
          duration,
          error: error instanceof Error ? error.message : String(error),
        },
        `Error: ${c.req.method} ${c.req.path}`
      );
      throw error;
    }

    const duration = Math.round(performance.now() - startTime);
    const status = c.res.status;

    // Only log errors or slow requests
    if (status >= 500 || duration > slowThresholdMs) {
      logger[status >= 500 ? "error" : "warn"](
        {
          requestId,
          method: c.req.method,
          path: c.req.path,
          status,
          duration,
          slow: duration > slowThresholdMs,
        },
        `${status >= 500 ? "Error" : "Slow"}: ${c.req.method} ${c.req.path} ${status} (${duration}ms)`
      );
    }
  };
}

/**
 * Log request body for debugging (use sparingly, only in development)
 */
export function debugRequestBody() {
  return async (c: Context, next: Next) => {
    if (process.env.NODE_ENV !== "development") {
      return next();
    }

    const contentType = c.req.header("content-type") || "";

    if (contentType.includes("application/json")) {
      try {
        const body = await c.req.json();
        logger.debug(
          {
            type: "debug",
            method: c.req.method,
            path: c.req.path,
            body,
          },
          `Request body: ${c.req.method} ${c.req.path}`
        );
      } catch {
        // Ignore parse errors
      }
    }

    return next();
  };
}
