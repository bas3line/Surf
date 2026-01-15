/**
 * Structured Logger using Pino
 * Provides high-performance structured logging with context support
 */

import pino from "pino";
import { env } from "../config/env.js";

// Determine log level from environment
const getLogLevel = (): string => {
  if (process.env.LOG_LEVEL) {
    return process.env.LOG_LEVEL;
  }
  return env.NODE_ENV === "production" ? "info" : "debug";
};

// Sensitive fields to redact from logs
const REDACT_PATHS = [
  "password",
  "token",
  "secret",
  "apiKey",
  "authorization",
  "cookie",
  "*.password",
  "*.token",
  "*.secret",
  "*.apiKey",
  "req.headers.authorization",
  "req.headers.cookie",
  "res.headers.set-cookie",
];

// Create the base logger configuration
const loggerOptions: pino.LoggerOptions = {
  level: getLogLevel(),
  redact: {
    paths: REDACT_PATHS,
    censor: "[REDACTED]",
  },
  // Add standard fields
  base: {
    service: "shonen-service",
    env: env.NODE_ENV,
  },
  // Timestamp in ISO format
  timestamp: pino.stdTimeFunctions.isoTime,
  // Format error objects properly
  formatters: {
    level: (label) => ({ level: label }),
    bindings: (bindings) => ({
      pid: bindings.pid,
      host: bindings.hostname,
    }),
  },
};

// Use pino-pretty for development
const transport =
  env.NODE_ENV === "development"
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
          singleLine: false,
        },
      }
    : undefined;

// Create the logger instance
export const logger = pino(
  transport ? { ...loggerOptions, transport } : loggerOptions
);

/**
 * Create a child logger with additional context
 * @param context - Additional context to include in all log messages
 */
export function createLogger(context: Record<string, unknown>) {
  return logger.child(context);
}

/**
 * Create a request-scoped logger
 * @param requestId - Unique request identifier
 * @param userId - Optional user ID if authenticated
 */
export function createRequestLogger(requestId: string, userId?: string) {
  return logger.child({
    requestId,
    ...(userId ? { userId } : {}),
  });
}

/**
 * Log levels exposed for convenience
 */
export const LogLevel = {
  FATAL: "fatal",
  ERROR: "error",
  WARN: "warn",
  INFO: "info",
  DEBUG: "debug",
  TRACE: "trace",
} as const;

/**
 * Utility to safely serialize errors for logging
 */
export function serializeError(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
      // Include any additional properties
      ...(Object.keys(error).reduce(
        (acc, key) => {
          if (!["name", "message", "stack"].includes(key)) {
            acc[key] = (error as unknown as Record<string, unknown>)[key];
          }
          return acc;
        },
        {} as Record<string, unknown>
      )),
    };
  }

  if (typeof error === "string") {
    return { message: error };
  }

  return { error: String(error) };
}

/**
 * Log an audit event
 * Used for security-relevant actions
 */
export function auditLog(
  action: string,
  details: {
    userId?: string;
    resourceType?: string;
    resourceId?: string;
    ipAddress?: string;
    userAgent?: string;
    result: "success" | "failure";
    reason?: string;
    metadata?: Record<string, unknown>;
  }
) {
  logger.info(
    {
      type: "audit",
      action,
      ...details,
    },
    `Audit: ${action} - ${details.result}`
  );
}

/**
 * Log a performance metric
 */
export function perfLog(
  operation: string,
  durationMs: number,
  metadata?: Record<string, unknown>
) {
  logger.info(
    {
      type: "performance",
      operation,
      durationMs,
      ...metadata,
    },
    `Performance: ${operation} took ${durationMs}ms`
  );
}

/**
 * Log a business event
 */
export function eventLog(
  eventName: string,
  details: Record<string, unknown>
) {
  logger.info(
    {
      type: "event",
      event: eventName,
      ...details,
    },
    `Event: ${eventName}`
  );
}

// Export types
export type Logger = pino.Logger;
export type ChildLogger = pino.Logger;
