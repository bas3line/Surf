/**
 * Route Factory
 * Provides utilities for creating standardized routes with
 * automatic error handling, validation, and response formatting.
 */

import type { Context, Env, MiddlewareHandler } from "hono";
import type { ZodSchema, ZodError } from "zod";

// ============ Types ============

/**
 * Standard API response format
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    hasMore?: boolean;
  };
}

/**
 * Pagination options
 */
export interface PaginationOptions {
  page?: number;
  limit?: number;
  cursor?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

/**
 * Route handler context with validated data
 */
export interface RouteContext<TBody = unknown, TParams = unknown, TQuery = unknown> {
  c: Context;
  body: TBody;
  params: TParams;
  query: TQuery;
  userId?: string;
  requestId: string;
}

/**
 * Route handler function
 */
export type RouteHandler<TBody = unknown, TParams = unknown, TQuery = unknown, TResponse = unknown> = (
  ctx: RouteContext<TBody, TParams, TQuery>
) => Promise<TResponse>;

/**
 * Route configuration
 */
export interface RouteConfig<TBody = unknown, TParams = unknown, TQuery = unknown> {
  bodySchema?: ZodSchema<TBody>;
  paramsSchema?: ZodSchema<TParams>;
  querySchema?: ZodSchema<TQuery>;
  middleware?: MiddlewareHandler[];
}

// ============ Response Helpers ============

/**
 * Create a success response
 */
export function success<T>(data: T, meta?: ApiResponse["meta"]): ApiResponse<T> {
  return {
    success: true,
    data,
    ...(meta && { meta }),
  };
}

/**
 * Create a paginated success response
 */
export function paginatedSuccess<T>(
  items: T[],
  options: {
    page: number;
    limit: number;
    total: number;
  }
): ApiResponse<T[]> {
  return {
    success: true,
    data: items,
    meta: {
      page: options.page,
      limit: options.limit,
      total: options.total,
      hasMore: options.page * options.limit < options.total,
    },
  };
}

/**
 * Create an error response
 */
export function error(
  code: string,
  message: string,
  details?: unknown
): ApiResponse<never> {
  return {
    success: false,
    error: {
      code,
      message,
      ...(details && { details }),
    },
  };
}

/**
 * Format Zod validation error
 */
export function formatZodError(err: ZodError): ApiResponse<never> {
  const details = err.errors.map((e) => ({
    path: e.path.join("."),
    message: e.message,
  }));

  return {
    success: false,
    error: {
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      details,
    },
  };
}

// ============ Route Factory ============

/**
 * Create a route handler with automatic validation and error handling
 */
export function createRoute<
  TBody = unknown,
  TParams = unknown,
  TQuery = unknown,
  TResponse = unknown
>(
  config: RouteConfig<TBody, TParams, TQuery>,
  handler: RouteHandler<TBody, TParams, TQuery, TResponse>
): MiddlewareHandler {
  return async (c: Context) => {
    try {
      // Get request ID
      const requestId =
        c.req.header("x-request-id") || crypto.randomUUID();

      // Parse and validate body
      let body: TBody = {} as TBody;
      if (config.bodySchema) {
        const rawBody = await c.req.json().catch(() => ({}));
        const result = config.bodySchema.safeParse(rawBody);
        if (!result.success) {
          return c.json(formatZodError(result.error), 400);
        }
        body = result.data;
      }

      // Parse and validate params
      let params: TParams = {} as TParams;
      if (config.paramsSchema) {
        const rawParams = c.req.param();
        const result = config.paramsSchema.safeParse(rawParams);
        if (!result.success) {
          return c.json(formatZodError(result.error), 400);
        }
        params = result.data;
      }

      // Parse and validate query
      let query: TQuery = {} as TQuery;
      if (config.querySchema) {
        const rawQuery = c.req.query();
        const result = config.querySchema.safeParse(rawQuery);
        if (!result.success) {
          return c.json(formatZodError(result.error), 400);
        }
        query = result.data;
      }

      // Get user ID from context (set by auth middleware)
      const userId = c.get("userId") as string | undefined;

      // Execute handler
      const result = await handler({
        c,
        body,
        params,
        query,
        userId,
        requestId,
      });

      // Return response
      if (result === null || result === undefined) {
        return c.json(success(null), 200);
      }

      return c.json(success(result), 200);
    } catch (err) {
      // Let error handler middleware handle this
      throw err;
    }
  };
}

// ============ Async Handler Wrapper ============

/**
 * Wrap an async handler to catch errors
 */
export function wrapAsync<E extends Env = Env>(
  handler: (c: Context<E>) => Promise<Response>
): MiddlewareHandler<E> {
  return async (c, next) => {
    try {
      const response = await handler(c);
      return response;
    } catch (err) {
      // Re-throw to let error handler middleware catch it
      throw err;
    }
  };
}

// ============ Middleware Composition ============

/**
 * Compose multiple middleware handlers
 */
export function compose(...handlers: MiddlewareHandler[]): MiddlewareHandler {
  return async (c, next) => {
    let index = 0;

    const dispatch = async (): Promise<void> => {
      if (index >= handlers.length) {
        await next();
        return;
      }

      const handler = handlers[index++];
      await handler(c, dispatch);
    };

    await dispatch();
  };
}

// ============ Response Shortcuts ============

/**
 * Send a JSON success response
 */
export function jsonSuccess<T>(c: Context, data: T, status: number = 200): Response {
  return c.json(success(data), status);
}

/**
 * Send a JSON error response
 */
export function jsonError(
  c: Context,
  code: string,
  message: string,
  status: number = 400,
  details?: unknown
): Response {
  return c.json(error(code, message, details), status);
}

/**
 * Send a not found response
 */
export function notFound(c: Context, resource: string): Response {
  return c.json(error("NOT_FOUND", `${resource} not found`), 404);
}

/**
 * Send an unauthorized response
 */
export function unauthorized(c: Context, message: string = "Unauthorized"): Response {
  return c.json(error("UNAUTHORIZED", message), 401);
}

/**
 * Send a forbidden response
 */
export function forbidden(c: Context, message: string = "Forbidden"): Response {
  return c.json(error("FORBIDDEN", message), 403);
}

/**
 * Send a bad request response
 */
export function badRequest(c: Context, message: string, details?: unknown): Response {
  return c.json(error("BAD_REQUEST", message, details), 400);
}

/**
 * Send a conflict response
 */
export function conflict(c: Context, message: string): Response {
  return c.json(error("CONFLICT", message), 409);
}

/**
 * Send a rate limited response
 */
export function rateLimited(c: Context, retryAfter?: number): Response {
  if (retryAfter) {
    c.header("Retry-After", retryAfter.toString());
  }
  return c.json(error("RATE_LIMITED", "Too many requests"), 429);
}

/**
 * Send a server error response
 */
export function serverError(c: Context, message: string = "Internal server error"): Response {
  return c.json(error("INTERNAL_ERROR", message), 500);
}

/**
 * Send a service unavailable response
 */
export function serviceUnavailable(c: Context, message: string = "Service unavailable"): Response {
  return c.json(error("SERVICE_UNAVAILABLE", message), 503);
}

// ============ Pagination Helpers ============

/**
 * Parse pagination from query parameters
 */
export function parsePagination(query: Record<string, string>): PaginationOptions {
  return {
    page: query.page ? parseInt(query.page, 10) : 1,
    limit: query.limit ? Math.min(parseInt(query.limit, 10), 100) : 20,
    cursor: query.cursor,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder === "desc" ? "desc" : "asc",
  };
}

/**
 * Calculate offset from page and limit
 */
export function calculateOffset(page: number, limit: number): number {
  return (page - 1) * limit;
}

// ============ Request Helpers ============

/**
 * Get client IP from request
 */
export function getClientIp(c: Context): string {
  return (
    c.req.header("cf-connecting-ip") ||
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    c.req.header("x-real-ip") ||
    "unknown"
  );
}

/**
 * Get user agent from request
 */
export function getUserAgent(c: Context): string {
  return c.req.header("user-agent") || "unknown";
}

/**
 * Check if request is from a mobile device
 */
export function isMobileRequest(c: Context): boolean {
  const ua = getUserAgent(c).toLowerCase();
  return /mobile|android|iphone|ipad|ipod|blackberry|windows phone/i.test(ua);
}
