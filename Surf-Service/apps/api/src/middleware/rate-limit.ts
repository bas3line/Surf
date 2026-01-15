/**
 * Rate Limiting Middleware
 * Provides rate limiting utilities for API routes using Redis
 */

import type { Context, Next } from "hono";
import { RateLimiterRedis, RateLimiterRes, RateLimiterMemory } from "rate-limiter-flexible";
import redisClient from "../config/redis.js";

// Fallback in-memory rate limiters for when Redis is unavailable
const memoryRateLimiters = new Map<string, RateLimiterMemory>();

/**
 * Rate limit configuration interface
 */
export interface RateLimitConfig {
  /** Maximum number of requests allowed in the window */
  points: number;
  /** Duration of the window in seconds */
  duration: number;
  /** How long to block if limit is exceeded (seconds) */
  blockDuration?: number;
  /** Key prefix for Redis */
  keyPrefix?: string;
  /** Whether to use IP-based limiting */
  useIp?: boolean;
  /** Whether to use user ID-based limiting */
  useUserId?: boolean;
  /** Custom key generator */
  keyGenerator?: (c: Context) => string;
}

/**
 * Get client identifier for rate limiting
 */
function getClientIdentifier(c: Context, config: RateLimitConfig): string {
  // Use custom key generator if provided
  if (config.keyGenerator) {
    return config.keyGenerator(c);
  }

  // Try to get user ID if authenticated and useUserId is enabled
  if (config.useUserId !== false) {
    const user = c.get("user") as { id?: string } | null;
    if (user?.id) {
      return `user:${user.id}`;
    }
  }

  // Fall back to IP address
  if (config.useIp !== false) {
    const forwarded = c.req.header("x-forwarded-for");
    const ip = forwarded
      ? forwarded.split(",")[0]?.trim() || "unknown"
      : c.req.header("x-real-ip") ||
        (c.req.raw as unknown as { socket?: { remoteAddress?: string } })?.socket
          ?.remoteAddress ||
        "unknown";
    return `ip:${ip}`;
  }

  return "global";
}

/**
 * Factory function to create rate limiting middleware
 */
export function rateLimit(config: RateLimitConfig) {
  const rateLimiter = new RateLimiterRedis({
    storeClient: redisClient,
    points: config.points,
    duration: config.duration,
    blockDuration: config.blockDuration || 0,
    keyPrefix: config.keyPrefix || "rl",
  });

  return async (c: Context, next: Next) => {
    const key = getClientIdentifier(c, config);

    try {
      const rateLimitRes = await rateLimiter.consume(key);

      // Add rate limit headers
      c.header("X-RateLimit-Limit", String(config.points));
      c.header("X-RateLimit-Remaining", String(rateLimitRes.remainingPoints));
      c.header(
        "X-RateLimit-Reset",
        String(Math.ceil(Date.now() / 1000 + rateLimitRes.msBeforeNext / 1000))
      );

      return next();
    } catch (error) {
      if (error instanceof RateLimiterRes) {
        // Rate limit exceeded
        const retryAfter = Math.ceil(error.msBeforeNext / 1000);

        c.header("X-RateLimit-Limit", String(config.points));
        c.header("X-RateLimit-Remaining", "0");
        c.header("X-RateLimit-Reset", String(Math.ceil(Date.now() / 1000 + retryAfter)));
        c.header("Retry-After", String(retryAfter));

        return c.json(
          {
            success: false,
            error: {
              code: "RATE_LIMIT_EXCEEDED",
              message: "Too many requests, please try again later",
              retryAfter,
            },
          },
          429
        );
      }

      // On Redis error, use fallback in-memory rate limiter (fail-closed)
      console.error("[RateLimit] Redis error, using memory fallback:", error);

      // Get or create fallback memory-based rate limiter
      const memoryKey = config.keyPrefix || "rl:default";
      let memoryLimiter = memoryRateLimiters.get(memoryKey);
      if (!memoryLimiter) {
        memoryLimiter = new RateLimiterMemory({
          points: config.points,
          duration: config.duration,
          blockDuration: config.blockDuration || 0,
        });
        memoryRateLimiters.set(memoryKey, memoryLimiter);
      }

      try {
        const memResult = await memoryLimiter.consume(key);
        c.header("X-RateLimit-Limit", String(config.points));
        c.header("X-RateLimit-Remaining", String(memResult.remainingPoints));
        c.header("X-RateLimit-Fallback", "memory");
        return next();
      } catch (memError) {
        if (memError instanceof RateLimiterRes) {
          const retryAfter = Math.ceil(memError.msBeforeNext / 1000);
          c.header("Retry-After", String(retryAfter));
          return c.json(
            {
              success: false,
              error: {
                code: "RATE_LIMIT_EXCEEDED",
                message: "Too many requests, please try again later",
                retryAfter,
              },
            },
            429
          );
        }
        // On complete failure, still allow request but log warning
        console.error("[RateLimit] Memory fallback also failed:", memError);
        return next();
      }
    }
  };
}

/**
 * Pre-configured rate limiter for authentication routes
 * 5 requests per minute, blocked for 5 minutes if exceeded
 */
export const authRateLimit = rateLimit({
  points: 5,
  duration: 60,
  blockDuration: 300, // 5 minutes
  keyPrefix: "rl:auth",
  useIp: true,
  useUserId: false, // Always use IP for auth routes
});

/**
 * Pre-configured rate limiter for general API routes
 * 100 requests per minute
 */
export const apiRateLimit = rateLimit({
  points: 100,
  duration: 60,
  keyPrefix: "rl:api",
});

/**
 * Pre-configured rate limiter for file upload routes
 * 10 uploads per minute
 */
export const uploadRateLimit = rateLimit({
  points: 10,
  duration: 60,
  blockDuration: 60,
  keyPrefix: "rl:upload",
});

/**
 * Pre-configured rate limiter for sensitive operations
 * 3 requests per minute (password reset, account deletion, etc.)
 */
export const sensitiveRateLimit = rateLimit({
  points: 3,
  duration: 60,
  blockDuration: 600, // 10 minutes
  keyPrefix: "rl:sensitive",
});

/**
 * Pre-configured rate limiter for search operations
 * 30 requests per minute
 */
export const searchRateLimit = rateLimit({
  points: 30,
  duration: 60,
  keyPrefix: "rl:search",
});

/**
 * Pre-configured rate limiter for WebSocket connections
 * 10 connections per minute per user
 */
export const wsRateLimit = rateLimit({
  points: 10,
  duration: 60,
  blockDuration: 120,
  keyPrefix: "rl:ws",
});

/**
 * Sliding window rate limiter using the cache service
 * More precise than token bucket for strict limits
 */
export function slidingWindowRateLimit(
  limit: number,
  windowSeconds: number,
  keyPrefix = "swrl"
) {
  return async (c: Context, next: Next) => {
    const key = getClientIdentifier(c, {
      points: limit,
      duration: windowSeconds,
    });
    const now = Date.now();
    const windowStart = now - windowSeconds * 1000;
    const rateLimitKey = `${keyPrefix}:${key}`;

    try {
      // Use sorted set for sliding window
      const multi = redisClient.multi();

      // Remove old entries
      multi.zremrangebyscore(rateLimitKey, 0, windowStart);

      // Add current request
      multi.zadd(rateLimitKey, now, `${now}:${Math.random()}`);

      // Count requests in window
      multi.zcard(rateLimitKey);

      // Set expiry
      multi.expire(rateLimitKey, windowSeconds);

      const results = await multi.exec();
      const count = results?.[2]?.[1] as number;

      // Add rate limit headers
      c.header("X-RateLimit-Limit", String(limit));
      c.header("X-RateLimit-Remaining", String(Math.max(0, limit - count)));
      c.header("X-RateLimit-Reset", String(Math.ceil((now + windowSeconds * 1000) / 1000)));

      if (count > limit) {
        c.header("Retry-After", String(windowSeconds));
        return c.json(
          {
            success: false,
            error: {
              code: "RATE_LIMIT_EXCEEDED",
              message: "Too many requests, please try again later",
              retryAfter: windowSeconds,
            },
          },
          429
        );
      }

      return next();
    } catch (error) {
      // Fail closed on Redis errors - use in-memory fallback
      console.error("[SlidingWindowRateLimit] Redis error, using fallback:", error);

      // Simple in-memory tracking as fallback
      const memoryKey = `swrl:fallback:${key}`;
      let memoryLimiter = memoryRateLimiters.get(memoryKey);
      if (!memoryLimiter) {
        memoryLimiter = new RateLimiterMemory({
          points: limit,
          duration: windowSeconds,
        });
        memoryRateLimiters.set(memoryKey, memoryLimiter);
      }

      try {
        const memResult = await memoryLimiter.consume(key);
        c.header("X-RateLimit-Limit", String(limit));
        c.header("X-RateLimit-Remaining", String(memResult.remainingPoints));
        c.header("X-RateLimit-Fallback", "memory");
        return next();
      } catch (memError) {
        if (memError instanceof RateLimiterRes) {
          c.header("Retry-After", String(windowSeconds));
          return c.json(
            {
              success: false,
              error: {
                code: "RATE_LIMIT_EXCEEDED",
                message: "Too many requests, please try again later",
                retryAfter: windowSeconds,
              },
            },
            429
          );
        }
        // On complete failure, deny request (fail closed)
        console.error("[SlidingWindowRateLimit] Memory fallback also failed:", memError);
        return c.json(
          {
            success: false,
            error: {
              code: "SERVICE_UNAVAILABLE",
              message: "Rate limiting service unavailable",
            },
          },
          503
        );
      }
    }
  };
}

/**
 * Burst rate limiter - allows burst of requests then throttles
 * Useful for APIs that allow occasional high traffic
 * @param burstLimit - Maximum burst requests allowed
 * @param _sustainedRate - Sustained rate (reserved for future token bucket implementation)
 * @param windowSeconds - Time window in seconds
 * @param keyPrefix - Redis key prefix
 */
export function burstRateLimit(
  burstLimit: number,
  _sustainedRate: number,
  windowSeconds: number,
  keyPrefix = "brl"
) {
  return rateLimit({
    points: burstLimit,
    duration: windowSeconds,
    keyPrefix,
    keyGenerator: (c) => {
      const user = c.get("user") as { id?: string } | null;
      if (user?.id) return `user:${user.id}`;
      const ip = c.req.header("x-forwarded-for")?.split(",")[0] || "unknown";
      return `ip:${ip}`;
    },
  });
}

/**
 * Skip rate limiting for specific conditions
 */
export function skipRateLimitIf(
  condition: (c: Context) => boolean,
  rateLimiter: ReturnType<typeof rateLimit>
) {
  return async (c: Context, next: Next) => {
    if (condition(c)) {
      return next();
    }
    return rateLimiter(c, next);
  };
}

/**
 * Combine multiple rate limiters (must pass all)
 */
export function combineRateLimiters(
  ...limiters: Array<ReturnType<typeof rateLimit>>
) {
  return async (c: Context, next: Next) => {
    for (const limiter of limiters) {
      const result = await new Promise<boolean>((resolve) => {
        let passed = false;
        limiter(c, async () => {
          passed = true;
          resolve(true);
        });
        // If limiter didn't call next, it returned a response
        setTimeout(() => {
          if (!passed) resolve(false);
        }, 0);
      });

      if (!result) {
        // Rate limit was exceeded, response already set
        return;
      }
    }
    return next();
  };
}

// ============ Tiered Rate Limiting ============

/**
 * User tier for rate limiting
 */
export type UserTier = "free" | "basic" | "pro" | "enterprise" | "admin";

/**
 * Tiered rate limit configuration
 */
export interface TieredRateLimitConfig {
  /** Limits for each tier */
  tiers: Record<UserTier, { points: number; duration: number; blockDuration?: number }>;
  /** Key prefix for Redis */
  keyPrefix?: string;
  /** Function to get user tier from context */
  getTier?: (c: Context) => UserTier | Promise<UserTier>;
  /** Default tier for unauthenticated users */
  defaultTier?: UserTier;
  /** Whether to use IP for unauthenticated requests */
  useIpForAnonymous?: boolean;
}

/**
 * Default tier limits
 */
export const DEFAULT_TIER_LIMITS: Record<UserTier, { points: number; duration: number; blockDuration?: number }> = {
  free: { points: 60, duration: 60, blockDuration: 120 },
  basic: { points: 120, duration: 60, blockDuration: 60 },
  pro: { points: 300, duration: 60 },
  enterprise: { points: 1000, duration: 60 },
  admin: { points: 10000, duration: 60 }, // Effectively unlimited
};

/**
 * Tiered rate limiter factory
 */
export function tieredRateLimit(config: TieredRateLimitConfig) {
  const tierLimiters = new Map<UserTier, RateLimiterRedis>();

  // Create a rate limiter for each tier
  for (const [tier, limits] of Object.entries(config.tiers)) {
    tierLimiters.set(
      tier as UserTier,
      new RateLimiterRedis({
        storeClient: redisClient,
        points: limits.points,
        duration: limits.duration,
        blockDuration: limits.blockDuration || 0,
        keyPrefix: `${config.keyPrefix || "trl"}:${tier}`,
      })
    );
  }

  return async (c: Context, next: Next) => {
    // Get user tier
    let tier: UserTier = config.defaultTier || "free";

    const user = c.get("user") as { id?: string; tier?: UserTier } | null;

    if (user?.id) {
      if (config.getTier) {
        tier = await config.getTier(c);
      } else if (user.tier) {
        tier = user.tier;
      }
    }

    const rateLimiter = tierLimiters.get(tier);
    if (!rateLimiter) {
      console.error(`[TieredRateLimit] No limiter for tier: ${tier}`);
      return next();
    }

    const limits = config.tiers[tier];

    // Get key for rate limiting
    let key: string;
    if (user?.id) {
      key = `user:${user.id}`;
    } else if (config.useIpForAnonymous !== false) {
      const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
        c.req.header("x-real-ip") ||
        "unknown";
      key = `ip:${ip}`;
    } else {
      key = "global";
    }

    try {
      const rateLimitRes = await rateLimiter.consume(key);

      // Add rate limit headers
      c.header("X-RateLimit-Limit", String(limits.points));
      c.header("X-RateLimit-Remaining", String(rateLimitRes.remainingPoints));
      c.header("X-RateLimit-Reset", String(Math.ceil(Date.now() / 1000 + rateLimitRes.msBeforeNext / 1000)));
      c.header("X-RateLimit-Tier", tier);

      return next();
    } catch (error) {
      if (error instanceof RateLimiterRes) {
        const retryAfter = Math.ceil(error.msBeforeNext / 1000);

        c.header("X-RateLimit-Limit", String(limits.points));
        c.header("X-RateLimit-Remaining", "0");
        c.header("X-RateLimit-Reset", String(Math.ceil(Date.now() / 1000 + retryAfter)));
        c.header("X-RateLimit-Tier", tier);
        c.header("Retry-After", String(retryAfter));

        return c.json(
          {
            success: false,
            error: {
              code: "RATE_LIMIT_EXCEEDED",
              message: `Rate limit exceeded for ${tier} tier. Please try again later or upgrade your plan.`,
              tier,
              retryAfter,
            },
          },
          429
        );
      }

      console.error("[TieredRateLimit] Error:", error);
      return next();
    }
  };
}

/**
 * Pre-configured tiered rate limiter for API routes
 */
export const tieredApiRateLimit = tieredRateLimit({
  tiers: DEFAULT_TIER_LIMITS,
  keyPrefix: "trl:api",
});

// ============ Dynamic Rate Limiting ============

/**
 * Dynamic rate limit configuration based on load
 */
export interface DynamicRateLimitConfig {
  /** Base points allowed */
  basePoints: number;
  /** Minimum points (under heavy load) */
  minPoints: number;
  /** Maximum points (under light load) */
  maxPoints: number;
  /** Duration in seconds */
  duration: number;
  /** Key prefix */
  keyPrefix?: string;
  /** Function to get current load (0-1) */
  getLoadFactor?: () => Promise<number>;
}

/**
 * Dynamic rate limiter that adjusts based on system load
 */
export function dynamicRateLimit(config: DynamicRateLimitConfig) {
  let currentPoints = config.basePoints;

  // Update points based on load every 10 seconds
  const updateInterval = setInterval(async () => {
    try {
      const loadFactor = config.getLoadFactor
        ? await config.getLoadFactor()
        : await getDefaultLoadFactor();

      // Interpolate between min and max based on load
      // High load = fewer points, low load = more points
      currentPoints = Math.round(
        config.maxPoints - (config.maxPoints - config.minPoints) * loadFactor
      );
    } catch (error) {
      console.error("[DynamicRateLimit] Error getting load:", error);
    }
  }, 10000);

  // Clean up interval on process exit
  process.on("beforeExit", () => clearInterval(updateInterval));

  return async (c: Context, next: Next) => {
    const rateLimiter = new RateLimiterRedis({
      storeClient: redisClient,
      points: currentPoints,
      duration: config.duration,
      keyPrefix: config.keyPrefix || "drl",
    });

    const key = getClientIdentifier(c, { points: currentPoints, duration: config.duration });

    try {
      const rateLimitRes = await rateLimiter.consume(key);

      c.header("X-RateLimit-Limit", String(currentPoints));
      c.header("X-RateLimit-Remaining", String(rateLimitRes.remainingPoints));
      c.header("X-RateLimit-Reset", String(Math.ceil(Date.now() / 1000 + rateLimitRes.msBeforeNext / 1000)));
      c.header("X-RateLimit-Dynamic", "true");

      return next();
    } catch (error) {
      if (error instanceof RateLimiterRes) {
        const retryAfter = Math.ceil(error.msBeforeNext / 1000);

        c.header("X-RateLimit-Limit", String(currentPoints));
        c.header("X-RateLimit-Remaining", "0");
        c.header("X-RateLimit-Reset", String(Math.ceil(Date.now() / 1000 + retryAfter)));
        c.header("Retry-After", String(retryAfter));

        return c.json(
          {
            success: false,
            error: {
              code: "RATE_LIMIT_EXCEEDED",
              message: "Too many requests. The server is currently under high load.",
              retryAfter,
            },
          },
          429
        );
      }

      console.error("[DynamicRateLimit] Error:", error);
      return next();
    }
  };
}

/**
 * Default load factor based on Redis latency
 */
async function getDefaultLoadFactor(): Promise<number> {
  const start = Date.now();
  try {
    await redisClient.ping();
    const latency = Date.now() - start;

    // Map latency to load factor (0-1)
    // < 5ms = 0 (no load), > 100ms = 1 (max load)
    return Math.min(1, Math.max(0, (latency - 5) / 95));
  } catch {
    return 0.5; // Assume medium load on error
  }
}

// ============ Endpoint-specific Rate Limiting ============

/**
 * Endpoint rate limit configuration
 */
export interface EndpointRateLimitConfig {
  /** Default limits for unspecified endpoints */
  default: { points: number; duration: number };
  /** Endpoint-specific limits (path pattern -> limits) */
  endpoints: Record<string, { points: number; duration: number; blockDuration?: number }>;
  /** Key prefix */
  keyPrefix?: string;
}

/**
 * Endpoint-specific rate limiter
 */
export function endpointRateLimit(config: EndpointRateLimitConfig) {
  const limiters = new Map<string, RateLimiterRedis>();

  // Create default limiter
  limiters.set(
    "default",
    new RateLimiterRedis({
      storeClient: redisClient,
      points: config.default.points,
      duration: config.default.duration,
      keyPrefix: `${config.keyPrefix || "erl"}:default`,
    })
  );

  // Create endpoint-specific limiters
  for (const [path, limits] of Object.entries(config.endpoints)) {
    limiters.set(
      path,
      new RateLimiterRedis({
        storeClient: redisClient,
        points: limits.points,
        duration: limits.duration,
        blockDuration: limits.blockDuration || 0,
        keyPrefix: `${config.keyPrefix || "erl"}:${path.replace(/\//g, "_")}`,
      })
    );
  }

  return async (c: Context, next: Next) => {
    const path = c.req.path;
    let limiter = limiters.get("default");
    let limits = config.default;

    // Find matching endpoint
    for (const [pattern, endpointLimits] of Object.entries(config.endpoints)) {
      if (matchEndpoint(path, pattern)) {
        limiter = limiters.get(pattern);
        limits = endpointLimits;
        break;
      }
    }

    if (!limiter) {
      return next();
    }

    const key = getClientIdentifier(c, { points: limits.points, duration: limits.duration });

    try {
      const rateLimitRes = await limiter.consume(key);

      c.header("X-RateLimit-Limit", String(limits.points));
      c.header("X-RateLimit-Remaining", String(rateLimitRes.remainingPoints));
      c.header("X-RateLimit-Reset", String(Math.ceil(Date.now() / 1000 + rateLimitRes.msBeforeNext / 1000)));

      return next();
    } catch (error) {
      if (error instanceof RateLimiterRes) {
        const retryAfter = Math.ceil(error.msBeforeNext / 1000);

        c.header("X-RateLimit-Limit", String(limits.points));
        c.header("X-RateLimit-Remaining", "0");
        c.header("X-RateLimit-Reset", String(Math.ceil(Date.now() / 1000 + retryAfter)));
        c.header("Retry-After", String(retryAfter));

        return c.json(
          {
            success: false,
            error: {
              code: "RATE_LIMIT_EXCEEDED",
              message: "Too many requests to this endpoint",
              retryAfter,
            },
          },
          429
        );
      }

      console.error("[EndpointRateLimit] Error:", error);
      return next();
    }
  };
}

/**
 * Match endpoint path against pattern
 */
function matchEndpoint(path: string, pattern: string): boolean {
  // Convert pattern to regex
  const regexPattern = pattern
    .replace(/\*/g, ".*")
    .replace(/\/:([^/]+)/g, "/[^/]+");
  return new RegExp(`^${regexPattern}$`).test(path);
}

// ============ Rate Limit Quota ============

/**
 * Quota configuration for monthly/daily limits
 */
export interface QuotaConfig {
  /** Daily limit */
  daily?: number;
  /** Monthly limit */
  monthly?: number;
  /** Key prefix */
  keyPrefix?: string;
  /** Function to get user identifier */
  getIdentifier?: (c: Context) => string | null;
}

/**
 * Quota rate limiter for daily/monthly limits
 */
export function quotaRateLimit(config: QuotaConfig) {
  return async (c: Context, next: Next) => {
    const identifier = config.getIdentifier
      ? config.getIdentifier(c)
      : (c.get("user") as { id?: string } | null)?.id;

    if (!identifier) {
      return next(); // Skip for unauthenticated users
    }

    const keyPrefix = config.keyPrefix || "quota";
    const now = new Date();
    const dayKey = `${keyPrefix}:daily:${identifier}:${now.toISOString().split("T")[0]}`;
    const monthKey = `${keyPrefix}:monthly:${identifier}:${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    try {
      const multi = redisClient.multi();

      if (config.daily) {
        multi.incr(dayKey);
        multi.expire(dayKey, 86400); // 24 hours
      }

      if (config.monthly) {
        multi.incr(monthKey);
        multi.expire(monthKey, 2678400); // 31 days
      }

      const results = await multi.exec();

      let dailyCount = 0;
      let monthlyCount = 0;

      if (config.daily && results) {
        dailyCount = results[0]?.[1] as number || 0;
      }

      if (config.monthly && results) {
        const offset = config.daily ? 2 : 0;
        monthlyCount = results[offset]?.[1] as number || 0;
      }

      // Check daily limit
      if (config.daily && dailyCount > config.daily) {
        return c.json(
          {
            success: false,
            error: {
              code: "DAILY_QUOTA_EXCEEDED",
              message: "Daily quota exceeded",
              limit: config.daily,
              used: dailyCount,
              resetsAt: getEndOfDay(now),
            },
          },
          429
        );
      }

      // Check monthly limit
      if (config.monthly && monthlyCount > config.monthly) {
        return c.json(
          {
            success: false,
            error: {
              code: "MONTHLY_QUOTA_EXCEEDED",
              message: "Monthly quota exceeded",
              limit: config.monthly,
              used: monthlyCount,
              resetsAt: getEndOfMonth(now),
            },
          },
          429
        );
      }

      // Add quota headers
      if (config.daily) {
        c.header("X-Quota-Daily-Limit", String(config.daily));
        c.header("X-Quota-Daily-Remaining", String(Math.max(0, config.daily - dailyCount)));
      }

      if (config.monthly) {
        c.header("X-Quota-Monthly-Limit", String(config.monthly));
        c.header("X-Quota-Monthly-Remaining", String(Math.max(0, config.monthly - monthlyCount)));
      }

      return next();
    } catch (error) {
      console.error("[QuotaRateLimit] Error:", error);
      return next(); // Fail open
    }
  };
}

/**
 * Get end of day timestamp
 */
function getEndOfDay(date: Date): string {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return end.toISOString();
}

/**
 * Get end of month timestamp
 */
function getEndOfMonth(date: Date): string {
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
  return end.toISOString();
}
