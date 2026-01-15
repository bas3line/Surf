/**
 * Error Handling Middleware
 * Provides global error handling and async wrapper utilities
 */

import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/**
 * Custom application error with HTTP status code
 */
export class AppError extends Error {
  constructor(
    public override message: string,
    public statusCode: number = 500,
    public code: string = "INTERNAL_ERROR",
    public details?: unknown
  ) {
    super(message);
    this.name = "AppError";
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      success: false,
      error: {
        code: this.code,
        message: this.message,
        details: this.details,
      },
    };
  }
}

/**
 * Resource not found error
 */
export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super(
      id ? `${resource} with id '${id}' not found` : `${resource} not found`,
      404,
      "NOT_FOUND",
      { resource, id }
    );
    this.name = "NotFoundError";
  }
}

/**
 * Unauthorized access error
 */
export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, 401, "UNAUTHORIZED");
    this.name = "UnauthorizedError";
  }
}

/**
 * Forbidden access error
 */
export class ForbiddenError extends AppError {
  constructor(message = "Access denied") {
    super(message, 403, "FORBIDDEN");
    this.name = "ForbiddenError";
  }
}

/**
 * Validation error for invalid input
 */
export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, "VALIDATION_ERROR", details);
    this.name = "ValidationError";
  }
}

/**
 * Conflict error (e.g., duplicate resource)
 */
export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 409, "CONFLICT", details);
    this.name = "ConflictError";
  }
}

/**
 * Rate limit exceeded error
 */
export class RateLimitError extends AppError {
  constructor(
    retryAfter?: number,
    message = "Too many requests, please try again later"
  ) {
    super(message, 429, "RATE_LIMIT_EXCEEDED", { retryAfter });
    this.name = "RateLimitError";
  }
}

/**
 * Bad request error for malformed requests
 */
export class BadRequestError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, "BAD_REQUEST", details);
    this.name = "BadRequestError";
  }
}

/**
 * Service unavailable error
 */
export class ServiceUnavailableError extends AppError {
  constructor(message = "Service temporarily unavailable") {
    super(message, 503, "SERVICE_UNAVAILABLE");
    this.name = "ServiceUnavailableError";
  }
}

/**
 * Internal server error
 */
export class InternalError extends AppError {
  constructor(message = "An internal error occurred", details?: unknown) {
    super(message, 500, "INTERNAL_ERROR", details);
    this.name = "InternalError";
  }
}

/**
 * Global error handler middleware
 * Catches all errors and formats them consistently
 */
export async function errorHandler(c: Context, next: Next) {
  try {
    await next();
  } catch (error) {
    // Log the error
    console.error("[Error]", error);

    // Handle AppError instances
    if (error instanceof AppError) {
      return c.json(error.toJSON(), error.statusCode as ContentfulStatusCode);
    }

    // Handle Hono's HTTPException
    if (error instanceof HTTPException) {
      return c.json(
        {
          success: false,
          error: {
            code: "HTTP_ERROR",
            message: error.message,
          },
        },
        error.status
      );
    }

    // Handle Zod validation errors
    if (
      error &&
      typeof error === "object" &&
      "name" in error &&
      error.name === "ZodError"
    ) {
      const zodError = error as { errors?: unknown[] };
      return c.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid request data",
            details: zodError.errors,
          },
        },
        400
      );
    }

    // Handle generic errors
    const errorMessage =
      error instanceof Error ? error.message : "An unexpected error occurred";

    // Don't expose internal error details in production
    const isProduction = process.env.NODE_ENV === "production";

    return c.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: isProduction
            ? "An internal error occurred"
            : errorMessage,
          ...(isProduction ? {} : { stack: error instanceof Error ? error.stack : undefined }),
        },
      },
      500
    );
  }
}

/**
 * Handle service-level errors with proper HTTP codes
 * Converts service error messages to appropriate HTTP responses
 */
export function handleServiceError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const message = error instanceof Error ? error.message : String(error);

  // Map common error patterns to appropriate error types
  const lowercaseMessage = message.toLowerCase();

  if (
    lowercaseMessage.includes("not found") ||
    lowercaseMessage.includes("does not exist")
  ) {
    return new NotFoundError("Resource");
  }

  if (
    lowercaseMessage.includes("unauthorized") ||
    lowercaseMessage.includes("not authenticated")
  ) {
    return new UnauthorizedError(message);
  }

  if (
    lowercaseMessage.includes("forbidden") ||
    lowercaseMessage.includes("permission denied") ||
    lowercaseMessage.includes("access denied")
  ) {
    return new ForbiddenError(message);
  }

  if (
    lowercaseMessage.includes("already exists") ||
    lowercaseMessage.includes("duplicate")
  ) {
    return new ConflictError(message);
  }

  if (
    lowercaseMessage.includes("invalid") ||
    lowercaseMessage.includes("validation")
  ) {
    return new ValidationError(message);
  }

  if (lowercaseMessage.includes("rate limit")) {
    return new RateLimitError();
  }

  return new InternalError(message);
}

/**
 * Wraps an async route handler to catch errors automatically
 * @param handler - The async route handler function
 */
export function wrapAsync<T extends Context>(
  handler: (c: T) => Promise<Response>
) {
  return async (c: T): Promise<Response> => {
    try {
      return await handler(c);
    } catch (error) {
      const appError = handleServiceError(error);
      return c.json(appError.toJSON(), appError.statusCode as ContentfulStatusCode);
    }
  };
}

/**
 * Create a response for a successful operation
 */
export function successResponse<T>(
  c: Context,
  data: T,
  meta?: Record<string, unknown>
) {
  return c.json({
    success: true,
    data,
    ...(meta ? { meta } : {}),
  });
}

/**
 * Create a paginated response
 */
export function paginatedResponse<T>(
  c: Context,
  items: T[],
  pagination: {
    page: number;
    limit: number;
    total: number;
    hasMore?: boolean;
  }
) {
  return c.json({
    success: true,
    data: items,
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total: pagination.total,
      hasMore: pagination.hasMore ?? pagination.page * pagination.limit < pagination.total,
      totalPages: Math.ceil(pagination.total / pagination.limit),
    },
  });
}
