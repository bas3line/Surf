/**
 * Admin Cache Routes
 * Endpoints for cache monitoring and management (admin only)
 */

import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import { getCacheService } from "@surf/cache";
import type { ReqVariables } from "../../index.js";
import { CACHE_KEYS, CACHE_PATTERNS, CACHE_TTLS, CACHE_PREFIXES } from "../../config/cache.js";

const cacheRouter = new Hono<{ Variables: ReqVariables }>();

// Admin check middleware
const requireAdmin = async (c: Context, next: () => Promise<void>) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  // Check if user has admin role (adjust based on your role system)
  if (user.role !== "admin" && user.role !== "superadmin") {
    return c.json({ error: "Forbidden - Admin access required" }, 403);
  }

  await next();
};

// Apply admin check to all routes
cacheRouter.use("*", requireAdmin);

/**
 * GET /stats
 * Get cache statistics
 */
cacheRouter.get("/stats", async (c: Context) => {
  try {
    const cache = getCacheService();
    const stats = await cache.getStats();
    const health = await cache.healthCheck();
    const l1Stats = cache.getL1Stats();

    return c.json({
      success: true,
      data: {
        redis: {
          hits: stats.hits,
          misses: stats.misses,
          hitRate: stats.hitRate,
          keys: stats.keys,
          memoryUsage: stats.memoryUsage,
          avgLatency: stats.avgLatency,
          connections: stats.connections,
          uptime: stats.uptime,
        },
        l1: {
          hits: l1Stats.hits,
          misses: l1Stats.misses,
          size: l1Stats.size,
          hitRate: l1Stats.hitRate,
        },
        health: {
          healthy: health.healthy,
          latency: health.latency,
        },
        config: {
          ttls: CACHE_TTLS,
          prefixes: Object.keys(CACHE_PREFIXES),
        },
      },
    });
  } catch (error) {
    console.error("[Cache Stats] Error:", error);
    return c.json({ error: "Failed to get cache stats" }, 500);
  }
});

/**
 * GET /health
 * Cache health check
 */
cacheRouter.get("/health", async (c: Context) => {
  try {
    const cache = getCacheService();
    const health = await cache.healthCheck();
    const isConnected = cache.isConnected();

    return c.json({
      success: true,
      data: {
        healthy: health.healthy,
        connected: isConnected,
        latency: health.latency,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("[Cache Health] Error:", error);
    return c.json({
      success: false,
      data: {
        healthy: false,
        connected: false,
        latency: -1,
        error: error instanceof Error ? error.message : "Unknown error",
        timestamp: new Date().toISOString(),
      },
    }, 503);
  }
});

// Invalidation schemas
const invalidateKeySchema = z.object({
  key: z.string().min(1, "Key is required"),
});

const invalidatePatternSchema = z.object({
  pattern: z.string().min(1, "Pattern is required"),
});

const invalidateUserSchema = z.object({
  userId: z.string().min(1, "User ID is required"),
});

const invalidateTagSchema = z.object({
  tag: z.string().min(1, "Tag is required"),
});

const invalidateCallSchema = z.object({
  callId: z.string().min(1, "Call ID is required"),
});

/**
 * POST /invalidate/key
 * Invalidate a specific cache key
 */
cacheRouter.post(
  "/invalidate/key",
  zValidator("json", invalidateKeySchema),
  async (c: Context) => {
    try {
      const { key } = await c.req.json<{ key: string }>();
      const cache = getCacheService();

      const deleted = await cache.delete(key);

      return c.json({
        success: true,
        data: {
          key,
          deleted,
        },
      });
    } catch (error) {
      console.error("[Cache Invalidate Key] Error:", error);
      return c.json({ error: "Failed to invalidate key" }, 500);
    }
  }
);

/**
 * POST /invalidate/pattern
 * Invalidate cache keys matching a pattern
 */
cacheRouter.post(
  "/invalidate/pattern",
  zValidator("json", invalidatePatternSchema),
  async (c: Context) => {
    try {
      const { pattern } = await c.req.json<{ pattern: string }>();
      const cache = getCacheService();

      const deletedCount = await cache.deletePattern(pattern);

      return c.json({
        success: true,
        data: {
          pattern,
          deletedCount,
        },
      });
    } catch (error) {
      console.error("[Cache Invalidate Pattern] Error:", error);
      return c.json({ error: "Failed to invalidate pattern" }, 500);
    }
  }
);

/**
 * POST /invalidate/tag
 * Invalidate cache keys by tag
 */
cacheRouter.post(
  "/invalidate/tag",
  zValidator("json", invalidateTagSchema),
  async (c: Context) => {
    try {
      const { tag } = await c.req.json<{ tag: string }>();
      const cache = getCacheService();

      const deletedCount = await cache.deleteByTag(tag);

      return c.json({
        success: true,
        data: {
          tag,
          deletedCount,
        },
      });
    } catch (error) {
      console.error("[Cache Invalidate Tag] Error:", error);
      return c.json({ error: "Failed to invalidate by tag" }, 500);
    }
  }
);

/**
 * POST /invalidate/user
 * Invalidate all cache for a specific user
 */
cacheRouter.post(
  "/invalidate/user",
  zValidator("json", invalidateUserSchema),
  async (c: Context) => {
    try {
      const { userId } = await c.req.json<{ userId: string }>();
      const cache = getCacheService();

      // Get all keys for user from CACHE_PATTERNS
      const keys = CACHE_PATTERNS.allUserData(userId);

      let deletedCount = 0;
      for (const key of keys) {
        const deleted = await cache.delete(key);
        if (deleted) deletedCount++;
      }

      // Also invalidate using the cache service method
      await cache.invalidateUserCache(userId);

      return c.json({
        success: true,
        data: {
          userId,
          keysInvalidated: keys.length,
          deletedCount,
        },
      });
    } catch (error) {
      console.error("[Cache Invalidate User] Error:", error);
      return c.json({ error: "Failed to invalidate user cache" }, 500);
    }
  }
);

/**
 * POST /invalidate/call
 * Invalidate all cache for a specific call
 */
cacheRouter.post(
  "/invalidate/call",
  zValidator("json", invalidateCallSchema),
  async (c: Context) => {
    try {
      const { callId } = await c.req.json<{ callId: string }>();
      const cache = getCacheService();

      // Get all keys for call from CACHE_PATTERNS
      const keys = CACHE_PATTERNS.allCallData(callId);

      let deletedCount = 0;
      for (const key of keys) {
        const deleted = await cache.delete(key);
        if (deleted) deletedCount++;
      }

      return c.json({
        success: true,
        data: {
          callId,
          keysInvalidated: keys.length,
          deletedCount,
        },
      });
    } catch (error) {
      console.error("[Cache Invalidate Call] Error:", error);
      return c.json({ error: "Failed to invalidate call cache" }, 500);
    }
  }
);

/**
 * POST /reset-stats
 * Reset cache statistics
 */
cacheRouter.post("/reset-stats", async (c: Context) => {
  try {
    const cache = getCacheService();
    cache.resetStats();

    return c.json({
      success: true,
      message: "Cache statistics reset",
    });
  } catch (error) {
    console.error("[Cache Reset Stats] Error:", error);
    return c.json({ error: "Failed to reset stats" }, 500);
  }
});

/**
 * POST /clear-l1
 * Clear L1 (in-memory) cache
 */
cacheRouter.post("/clear-l1", async (c: Context) => {
  try {
    const cache = getCacheService();
    cache.clearL1Cache();

    return c.json({
      success: true,
      message: "L1 cache cleared",
    });
  } catch (error) {
    console.error("[Cache Clear L1] Error:", error);
    return c.json({ error: "Failed to clear L1 cache" }, 500);
  }
});

/**
 * POST /flush
 * Flush all cache (DANGEROUS - requires confirmation)
 */
const flushSchema = z.object({
  confirm: z.literal(true, {
    errorMap: () => ({ message: "Confirmation required: set confirm to true" }),
  }),
});

cacheRouter.post(
  "/flush",
  zValidator("json", flushSchema),
  async (c: Context) => {
    try {
      const cache = getCacheService();
      await cache.flushAll();

      return c.json({
        success: true,
        message: "All cache flushed",
        warning: "This action cleared all cache entries",
      });
    } catch (error) {
      console.error("[Cache Flush] Error:", error);
      return c.json({ error: "Failed to flush cache" }, 500);
    }
  }
);

/**
 * GET /keys
 * Get available cache key patterns (for documentation)
 */
cacheRouter.get("/keys", async (c: Context) => {
  try {
    return c.json({
      success: true,
      data: {
        prefixes: CACHE_PREFIXES,
        ttls: CACHE_TTLS,
        generators: Object.keys(CACHE_KEYS),
        patterns: Object.keys(CACHE_PATTERNS),
      },
    });
  } catch (error) {
    console.error("[Cache Keys] Error:", error);
    return c.json({ error: "Failed to get cache keys" }, 500);
  }
});

/**
 * GET /ttl/:key
 * Get TTL of a specific key
 */
cacheRouter.get("/ttl/:key", async (c: Context) => {
  try {
    const key = c.req.param("key");
    const cache = getCacheService();

    const ttl = await cache.ttl(key);
    const exists = await cache.exists(key);

    return c.json({
      success: true,
      data: {
        key,
        exists,
        ttl,
        ttlHuman: ttl > 0 ? `${Math.floor(ttl / 60)}m ${ttl % 60}s` : ttl === -1 ? "no expiry" : "not found",
      },
    });
  } catch (error) {
    console.error("[Cache TTL] Error:", error);
    return c.json({ error: "Failed to get TTL" }, 500);
  }
});

export default cacheRouter;
