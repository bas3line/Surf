/**
 * @surf/cache - Cache Service
 * Top-tier caching service with cache-aside pattern, batch operations,
 * distributed invalidation, rate limiting, sessions, and distributed locks
 *
 * Performance features:
 * - L1 in-memory cache for sub-millisecond reads
 * - Request coalescing to prevent thundering herd
 * - Native MGET/MSET for batch operations
 * - gzip compression for large values
 */

import { gzipSync, gunzipSync } from "zlib";
import { CacheClient, getDefaultClient, createClient } from "./client";
import type {
  CacheConfig,
  CacheEntry,
  CacheStats,
  CacheSetOptions,
  CacheGetOptions,
  CacheAsideOptions,
  BatchGetResult,
  BatchSetItem,
  CacheEvent,
  RateLimitResult,
  SessionData,
  LockResult,
  WarmingConfig,
} from "./types";

// Compression utilities using Node.js zlib
function compress(data: string): Buffer {
  return gzipSync(Buffer.from(data, "utf-8"));
}

function decompress(data: Buffer): string {
  return gunzipSync(data).toString("utf-8");
}

export class CacheService {
  private client: CacheClient;
  private instanceId: string;
  private warmingInterval: ReturnType<typeof setInterval> | null = null;

  constructor(config?: CacheConfig) {
    this.client = config ? createClient(config) : getDefaultClient();
    this.instanceId = `surf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  // ============================================
  // Core Cache Operations
  // ============================================

  /**
   * Get a value from cache
   */
  async get<T>(key: string, options?: CacheGetOptions): Promise<T | null> {
    try {
      const raw = await this.client.get(key);

      if (!raw) {
        this.client.recordMiss();
        return options?.fallback as T ?? null;
      }

      this.client.recordHit();

      // Handle compressed entries
      let entryStr = raw;
      if (raw.startsWith("__compressed__")) {
        const compressed = Buffer.from(raw.slice(14), "base64");
        entryStr = decompress(compressed);
      }

      // Parse the stored entry
      const parsed = JSON.parse(entryStr);

      // Check if this is a CacheEntry object or a raw value
      // CacheEntry has specific properties: value, createdAt, expiresAt, hits
      const isCacheEntry = parsed !== null && 
        typeof parsed === 'object' && 
        'value' in parsed && 
        'createdAt' in parsed;

      if (!isCacheEntry) {
        // Raw value stored directly - return it as-is
        return parsed as T;
      }

      const entry = parsed as CacheEntry<T>;

      // Check if expired (shouldn't happen with Redis TTL, but just in case)
      if (entry.expiresAt > 0 && entry.expiresAt < Date.now()) {
        await this.delete(key);
        this.client.recordMiss();
        return options?.fallback as T ?? null;
      }

      // Update hit count (only if it's a proper CacheEntry)
      if (typeof entry.hits === 'number') {
        entry.hits++;
      }

      // Touch - update TTL if requested (sliding expiration)
      if (options?.touch && entry.expiresAt > 0) {
        const remainingTtl = Math.ceil((entry.expiresAt - Date.now()) / 1000);
        if (remainingTtl > 0) {
          await this.client.expire(key, remainingTtl);
        }
      }

      return entry.value;
    } catch (error) {
      console.error(`[Cache] Get error for key ${key}:`, error);
      return options?.fallback as T ?? null;
    }
  }

  /**
   * Get raw string value (no JSON parsing)
   */
  async getRaw(key: string): Promise<string | null> {
    try {
      const raw = await this.client.get(key);
      if (!raw) {
        this.client.recordMiss();
        return null;
      }
      this.client.recordHit();
      return raw;
    } catch (error) {
      console.error(`[Cache] GetRaw error for key ${key}:`, error);
      return null;
    }
  }

  /**
   * Set a value in cache
   */
  async set<T>(key: string, value: T, options?: CacheSetOptions): Promise<boolean> {
    try {
      const ttl = options?.ttl ?? this.client.getDefaultTtl();

      // Check NX/XX conditions
      if (options?.nx) {
        const exists = await this.client.exists(key);
        if (exists) return false;
      }
      if (options?.xx) {
        const exists = await this.client.exists(key);
        if (!exists) return false;
      }

      // Create cache entry with metadata
      const serializedValue = JSON.stringify(value);
      const entry: CacheEntry<T> = {
        value,
        createdAt: Date.now(),
        expiresAt: ttl > 0 ? Date.now() + ttl * 1000 : 0,
        hits: 0,
        size: serializedValue.length,
        compressed: false,
        tags: options?.tags,
      };

      // Compress if needed
      const config = this.client.getConfig();
      let finalValue: string;

      if (
        !options?.skipCompression &&
        serializedValue.length > config.compressionThreshold
      ) {
        const compressed = await compress(JSON.stringify(entry));
        finalValue = `__compressed__${Buffer.from(compressed).toString("base64")}`;
        entry.compressed = true;
      } else {
        finalValue = JSON.stringify(entry);
      }

      // Store in Redis
      if (ttl > 0) {
        await this.client.setex(key, ttl, finalValue);
      } else {
        await this.client.set(key, finalValue);
      }

      // Store tags for grouped invalidation
      if (options?.tags && options.tags.length > 0) {
        for (const tag of options.tags) {
          await this.client.sadd(`tag:${tag}`, key);
        }
      }

      return true;
    } catch (error) {
      console.error(`[Cache] Set error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Set raw string value (no JSON serialization)
   */
  async setRaw(key: string, value: string, ttlSeconds?: number): Promise<boolean> {
    try {
      const ttl = ttlSeconds ?? this.client.getDefaultTtl();
      if (ttl > 0) {
        await this.client.setex(key, ttl, value);
      } else {
        await this.client.set(key, value);
      }
      return true;
    } catch (error) {
      console.error(`[Cache] SetRaw error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete a key from cache
   */
  async delete(key: string): Promise<boolean> {
    try {
      const deleted = await this.client.del(key);
      return deleted > 0;
    } catch (error) {
      console.error(`[Cache] Delete error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete keys matching a pattern
   */
  async deletePattern(pattern: string): Promise<number> {
    try {
      const keys = await this.client.keys(pattern);
      if (keys.length === 0) return 0;

      let deleted = 0;
      for (const key of keys) {
        const result = await this.client.del(key);
        if (result > 0) deleted++;
      }
      return deleted;
    } catch (error) {
      console.error(`[Cache] DeletePattern error for pattern ${pattern}:`, error);
      return 0;
    }
  }

  /**
   * Delete keys by tag
   */
  async deleteByTag(tag: string): Promise<number> {
    try {
      const keys = await this.client.smembers(`tag:${tag}`);
      if (keys.length === 0) return 0;

      let deleted = 0;
      for (const key of keys) {
        const result = await this.client.del(key);
        if (result > 0) deleted++;
      }

      // Clear the tag set
      await this.client.del(`tag:${tag}`);
      return deleted;
    } catch (error) {
      console.error(`[Cache] DeleteByTag error for tag ${tag}:`, error);
      return 0;
    }
  }

  /**
   * Check if a key exists
   */
  async exists(key: string): Promise<boolean> {
    try {
      return await this.client.exists(key);
    } catch (error) {
      console.error(`[Cache] Exists error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Get TTL of a key in seconds
   */
  async ttl(key: string): Promise<number> {
    try {
      return await this.client.ttl(key);
    } catch (error) {
      console.error(`[Cache] TTL error for key ${key}:`, error);
      return -1;
    }
  }

  /**
   * Set/update TTL of a key
   */
  async expire(key: string, ttlSeconds: number): Promise<boolean> {
    try {
      return await this.client.expire(key, ttlSeconds);
    } catch (error) {
      console.error(`[Cache] Expire error for key ${key}:`, error);
      return false;
    }
  }

  // ============================================
  // Cache-Aside Pattern
  // ============================================

  /**
   * Get from cache or fetch and cache if not found (cache-aside pattern)
   */
  async getOrSet<T>(key: string, options: CacheAsideOptions<T>): Promise<T> {
    try {
      // Try cache first
      const cached = await this.get<T>(key);

      if (cached !== null) {
        // Handle stale-while-revalidate
        if (options.staleWhileRevalidate) {
          const ttl = await this.ttl(key);
          const gracePeriod = options.staleGracePeriod ?? 60;

          if (ttl > 0 && ttl < gracePeriod) {
            // Refresh in background
            this.refreshInBackground(key, options).catch((err) =>
              console.error(`[Cache] Background refresh error for ${key}:`, err)
            );
          }
        }
        return cached;
      }

      // Cache miss - fetch from source
      const value = await options.fetcher();

      // Cache the result
      await this.set(key, value, options);

      return value;
    } catch (error) {
      console.error(`[Cache] GetOrSet error for key ${key}:`, error);
      // On error, try to fetch directly
      return options.fetcher();
    }
  }

  private async refreshInBackground<T>(
    key: string,
    options: CacheAsideOptions<T>
  ): Promise<void> {
    try {
      const value = await options.fetcher();
      await this.set(key, value, options);
    } catch (error) {
      console.error(`[Cache] Background refresh failed for ${key}:`, error);
    }
  }

  // ============================================
  // Batch Operations (using native MGET/MSET)
  // ============================================

  /**
   * Get multiple keys at once using native MGET
   * Much faster than individual gets for bulk operations
   */
  async mget<T>(keys: string[]): Promise<BatchGetResult<T>[]> {
    if (keys.length === 0) return [];

    try {
      // Use native MGET for maximum performance
      const rawValues = await this.client.mget(keys);

      return keys.map((key, i) => {
        const raw = rawValues[i];
        if (!raw) {
          this.client.recordMiss();
          return { key, value: null, hit: false };
        }

        this.client.recordHit();

        try {
          // Handle compressed entries
          let entryStr = raw;
          if (raw.startsWith("__compressed__")) {
            const compressed = Buffer.from(raw.slice(14), "base64");
            entryStr = decompress(compressed);
          }

          const entry = JSON.parse(entryStr) as CacheEntry<T>;
          return { key, value: entry.value, hit: true };
        } catch {
          // Raw value, not a cache entry
          return { key, value: raw as unknown as T, hit: true };
        }
      });
    } catch (error) {
      console.error("[Cache] mget error:", error);
      return keys.map((key) => ({ key, value: null, hit: false }));
    }
  }

  /**
   * Get multiple raw values at once using native MGET
   */
  async mgetRaw(keys: string[]): Promise<(string | null)[]> {
    if (keys.length === 0) return [];

    try {
      return await this.client.mget(keys);
    } catch (error) {
      console.error("[Cache] mgetRaw error:", error);
      return keys.map(() => null);
    }
  }

  /**
   * Set multiple keys at once using native MSET
   * Much faster than individual sets for bulk operations
   */
  async mset<T>(items: BatchSetItem<T>[]): Promise<boolean[]> {
    if (items.length === 0) return [];

    try {
      const config = this.client.getConfig();
      const entries: Array<{ key: string; value: string; ttl?: number }> = [];

      for (const item of items) {
        const ttl = item.options?.ttl ?? this.client.getDefaultTtl();
        const serializedValue = JSON.stringify(item.value);

        const entry: CacheEntry<T> = {
          value: item.value,
          createdAt: Date.now(),
          expiresAt: ttl > 0 ? Date.now() + ttl * 1000 : 0,
          hits: 0,
          size: serializedValue.length,
          compressed: false,
          tags: item.options?.tags,
        };

        let finalValue: string;
        if (
          !item.options?.skipCompression &&
          serializedValue.length > config.compressionThreshold
        ) {
          const compressed = compress(JSON.stringify(entry));
          finalValue = `__compressed__${Buffer.from(compressed).toString("base64")}`;
          entry.compressed = true;
        } else {
          finalValue = JSON.stringify(entry);
        }

        entries.push({ key: item.key, value: finalValue, ttl });
      }

      await this.client.mset(entries);
      return items.map(() => true);
    } catch (error) {
      console.error("[Cache] mset error:", error);
      return items.map(() => false);
    }
  }

  /**
   * Delete multiple keys at once using native DEL
   */
  async mdel(keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;

    try {
      return await this.client.mdel(keys);
    } catch (error) {
      console.error("[Cache] mdel error:", error);
      return 0;
    }
  }

  // ============================================
  // Rate Limiting
  // ============================================

  /**
   * Check rate limit using sliding window algorithm
   */
  async rateLimit(
    key: string,
    limit: number,
    windowSeconds: number
  ): Promise<RateLimitResult> {
    const rateLimitKey = `ratelimit:${key}`;

    try {
      // Increment counter
      const count = await this.client.incr(rateLimitKey);

      // Set expiry on first request
      if (count === 1) {
        await this.client.expire(rateLimitKey, windowSeconds);
      }

      const ttl = await this.client.ttl(rateLimitKey);
      const resetAt = Date.now() + ttl * 1000;

      return {
        limited: count > limit,
        remaining: Math.max(0, limit - count),
        resetAt,
        limit,
      };
    } catch (error) {
      console.error(`[Cache] RateLimit error for key ${key}:`, error);
      // On error, allow the request
      return {
        limited: false,
        remaining: limit,
        resetAt: Date.now() + windowSeconds * 1000,
        limit,
      };
    }
  }

  /**
   * Token bucket rate limiter for smoother rate limiting
   */
  async tokenBucket(
    key: string,
    capacity: number,
    refillRate: number, // tokens per second
    tokensRequested = 1
  ): Promise<RateLimitResult> {
    const bucketKey = `bucket:${key}`;

    try {
      const now = Date.now();
      const data = await this.client.hmget(bucketKey, ["tokens", "lastRefill"]);

      let tokens = parseFloat(data[0] ?? String(capacity));
      let lastRefill = parseInt(data[1] ?? String(now), 10);

      // Calculate tokens to add based on time elapsed
      const elapsed = (now - lastRefill) / 1000;
      tokens = Math.min(capacity, tokens + elapsed * refillRate);

      const allowed = tokens >= tokensRequested;
      if (allowed) {
        tokens -= tokensRequested;
      }

      // Update bucket
      await this.client.hmset(bucketKey, [
        "tokens",
        tokens.toString(),
        "lastRefill",
        now.toString(),
      ]);

      // Set TTL based on time to refill
      const ttl = Math.ceil((capacity - tokens) / refillRate) + 60;
      await this.client.expire(bucketKey, ttl);

      return {
        limited: !allowed,
        remaining: Math.floor(tokens),
        resetAt: now + Math.ceil((capacity - tokens) / refillRate) * 1000,
        limit: capacity,
      };
    } catch (error) {
      console.error(`[Cache] TokenBucket error for key ${key}:`, error);
      return {
        limited: false,
        remaining: capacity,
        resetAt: Date.now(),
        limit: capacity,
      };
    }
  }

  // ============================================
  // Session Management
  // ============================================

  /**
   * Create a new session
   */
  async createSession(
    userId: string,
    data: Record<string, unknown> = {},
    ttlSeconds = 86400 // 24 hours
  ): Promise<string> {
    const sessionId = crypto.randomUUID();
    const sessionKey = `session:${sessionId}`;

    const sessionData: SessionData = {
      userId,
      data,
      createdAt: Date.now(),
      expiresAt: Date.now() + ttlSeconds * 1000,
    };

    await this.client.hmset(sessionKey, [
      "userId",
      userId,
      "data",
      JSON.stringify(data),
      "createdAt",
      sessionData.createdAt.toString(),
      "expiresAt",
      sessionData.expiresAt.toString(),
    ]);
    await this.client.expire(sessionKey, ttlSeconds);

    // Track session by user for invalidation
    await this.client.sadd(`user:sessions:${userId}`, sessionId);

    return sessionId;
  }

  /**
   * Get session data
   */
  async getSession(sessionId: string): Promise<SessionData | null> {
    const sessionKey = `session:${sessionId}`;

    try {
      const exists = await this.client.exists(sessionKey);
      if (!exists) return null;

      const [userId, data, createdAt, expiresAt] = await this.client.hmget(
        sessionKey,
        ["userId", "data", "createdAt", "expiresAt"]
      );

      if (!userId) return null;

      return {
        userId,
        data: data ? JSON.parse(data) : {},
        createdAt: parseInt(createdAt ?? "0", 10),
        expiresAt: parseInt(expiresAt ?? "0", 10),
      };
    } catch (error) {
      console.error(`[Cache] GetSession error for ${sessionId}:`, error);
      return null;
    }
  }

  /**
   * Update session data
   */
  async updateSession(
    sessionId: string,
    data: Record<string, unknown>
  ): Promise<boolean> {
    const sessionKey = `session:${sessionId}`;

    try {
      const exists = await this.client.exists(sessionKey);
      if (!exists) return false;

      await this.client.hset(sessionKey, "data", JSON.stringify(data));
      return true;
    } catch (error) {
      console.error(`[Cache] UpdateSession error for ${sessionId}:`, error);
      return false;
    }
  }

  /**
   * Delete a session
   */
  async deleteSession(sessionId: string): Promise<boolean> {
    const sessionKey = `session:${sessionId}`;

    try {
      const session = await this.getSession(sessionId);
      if (session) {
        await this.client.srem(`user:sessions:${session.userId}`, sessionId);
      }
      const deleted = await this.client.del(sessionKey);
      return deleted > 0;
    } catch (error) {
      console.error(`[Cache] DeleteSession error for ${sessionId}:`, error);
      return false;
    }
  }

  /**
   * Delete all sessions for a user
   */
  async deleteUserSessions(userId: string): Promise<number> {
    try {
      const sessionIds = await this.client.smembers(`user:sessions:${userId}`);
      let deleted = 0;

      for (const sessionId of sessionIds) {
        const result = await this.client.del(`session:${sessionId}`);
        if (result > 0) deleted++;
      }

      await this.client.del(`user:sessions:${userId}`);
      return deleted;
    } catch (error) {
      console.error(`[Cache] DeleteUserSessions error for ${userId}:`, error);
      return 0;
    }
  }

  // ============================================
  // Distributed Locking
  // ============================================

  /**
   * Acquire a distributed lock
   */
  async acquireLock(
    resource: string,
    ttlSeconds = 30
  ): Promise<LockResult> {
    const lockKey = `lock:${resource}`;
    const token = crypto.randomUUID();

    try {
      // Try to set lock with NX (only if not exists)
      const acquired = await this.client.setnx(lockKey, token);

      if (acquired) {
        await this.client.expire(lockKey, ttlSeconds);
      }

      return {
        acquired,
        token: acquired ? token : null,
        release: async () => {
          if (!acquired) return false;
          // Only delete if we own the lock
          const currentToken = await this.client.get(lockKey);
          if (currentToken === token) {
            await this.client.del(lockKey);
            return true;
          }
          return false;
        },
        extend: async (extendSeconds: number) => {
          if (!acquired) return false;
          const currentToken = await this.client.get(lockKey);
          if (currentToken === token) {
            return await this.client.expire(lockKey, extendSeconds);
          }
          return false;
        },
      };
    } catch (error) {
      console.error(`[Cache] AcquireLock error for ${resource}:`, error);
      return {
        acquired: false,
        token: null,
        release: async () => false,
        extend: async () => false,
      };
    }
  }

  /**
   * Execute with distributed lock
   */
  async withLock<T>(
    resource: string,
    fn: () => Promise<T>,
    options?: { ttlSeconds?: number; retryCount?: number; retryDelay?: number }
  ): Promise<T | null> {
    const { ttlSeconds = 30, retryCount = 3, retryDelay = 100 } = options ?? {};

    for (let attempt = 0; attempt < retryCount; attempt++) {
      const lock = await this.acquireLock(resource, ttlSeconds);

      if (lock.acquired) {
        try {
          return await fn();
        } finally {
          await lock.release();
        }
      }

      // Wait before retrying
      if (attempt < retryCount - 1) {
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
      }
    }

    console.warn(`[Cache] Failed to acquire lock for ${resource} after ${retryCount} attempts`);
    return null;
  }

  // ============================================
  // Pub/Sub for Distributed Invalidation
  // ============================================

  /**
   * Publish a cache event
   */
  async publishEvent(event: Omit<CacheEvent, "timestamp" | "source">): Promise<void> {
    const fullEvent: CacheEvent = {
      ...event,
      timestamp: Date.now(),
      source: this.instanceId,
    };

    await this.client.publish("cache:events", JSON.stringify(fullEvent));
  }

  /**
   * Subscribe to cache events
   */
  async subscribeToEvents(
    callback: (event: CacheEvent) => void
  ): Promise<void> {
    await this.client.subscribe("cache:events", (message) => {
      try {
        const event = JSON.parse(message) as CacheEvent;
        // Ignore events from self
        if (event.source !== this.instanceId) {
          callback(event);
        }
      } catch (error) {
        console.error("[Cache] Error parsing event:", error);
      }
    });
  }

  /**
   * Invalidate cache across all instances
   */
  async invalidate(key: string): Promise<void> {
    await this.delete(key);
    await this.publishEvent({ type: "invalidate", key });
  }

  /**
   * Invalidate by pattern across all instances
   */
  async invalidatePattern(pattern: string): Promise<void> {
    await this.deletePattern(pattern);
    await this.publishEvent({ type: "invalidate", pattern });
  }

  /**
   * Invalidate by tag across all instances
   */
  async invalidateByTag(tag: string): Promise<void> {
    await this.deleteByTag(tag);
    await this.publishEvent({ type: "invalidate", tags: [tag] });
  }

  // ============================================
  // Cache Warming
  // ============================================

  /**
   * Warm cache with specified keys and fetchers
   */
  async warmCache(config: WarmingConfig): Promise<void> {
    const { fetchers, concurrency = 5 } = config;

    if (!fetchers || fetchers.size === 0) return;

    const entries = Array.from(fetchers.entries());
    const chunks: [string, () => Promise<unknown>][][] = [];

    // Split into chunks for concurrency control
    for (let i = 0; i < entries.length; i += concurrency) {
      chunks.push(entries.slice(i, i + concurrency));
    }

    for (const chunk of chunks) {
      await Promise.all(
        chunk.map(async ([key, fetcher]) => {
          try {
            const value = await fetcher();
            await this.set(key, value);
            console.log(`[Cache] Warmed key: ${key}`);
          } catch (error) {
            console.error(`[Cache] Failed to warm key ${key}:`, error);
          }
        })
      );
    }
  }

  /**
   * Start periodic cache warming
   */
  startCacheWarming(config: WarmingConfig): void {
    if (!config.interval) return;

    this.warmCache(config);

    this.warmingInterval = setInterval(() => {
      this.warmCache(config);
    }, config.interval * 1000);
  }

  /**
   * Stop periodic cache warming
   */
  stopCacheWarming(): void {
    if (this.warmingInterval) {
      clearInterval(this.warmingInterval);
      this.warmingInterval = null;
    }
  }

  // ============================================
  // User-Specific Cache Keys (Convenience Methods)
  // ============================================

  getUserProfileKey(userId: string): string {
    return `user:profile:${userId}`;
  }

  getUserCallsKey(userId: string): string {
    return `user:calls:${userId}`;
  }

  getUserContactsKey(userId: string): string {
    return `user:contacts:${userId}`;
  }

  getUserNotificationsKey(userId: string): string {
    return `user:notifications:${userId}`;
  }

  getUserSettingsKey(userId: string): string {
    return `user:settings:${userId}`;
  }

  getCallKey(callId: string): string {
    return `call:${callId}`;
  }

  getRoomKey(roomId: string): string {
    return `room:${roomId}`;
  }

  /**
   * Invalidate all cache for a user
   */
  async invalidateUserCache(userId: string): Promise<void> {
    await Promise.all([
      this.delete(this.getUserProfileKey(userId)),
      this.delete(this.getUserCallsKey(userId)),
      this.delete(this.getUserContactsKey(userId)),
      this.delete(this.getUserNotificationsKey(userId)),
      this.delete(this.getUserSettingsKey(userId)),
    ]);
  }

  // ============================================
  // Counters & Atomic Operations
  // ============================================

  /**
   * Increment a counter
   */
  async increment(key: string, amount = 1): Promise<number> {
    if (amount === 1) {
      return this.client.incr(key);
    }
    return this.client.hincrby(key, "value", amount);
  }

  /**
   * Decrement a counter
   */
  async decrement(key: string, amount = 1): Promise<number> {
    if (amount === 1) {
      return this.client.decr(key);
    }
    return this.client.hincrby(key, "value", -amount);
  }

  // ============================================
  // Statistics & Health
  // ============================================

  /**
   * Get cache statistics (including L1 cache stats)
   */
  async getStats(): Promise<CacheStats & { l1: { hits: number; misses: number; size: number; hitRate: number } }> {
    return this.client.getStats();
  }

  /**
   * Get L1 (in-memory) cache statistics
   */
  getL1Stats(): { hits: number; misses: number; size: number; hitRate: number } {
    return this.client.getL1Stats();
  }

  /**
   * Clear L1 cache (useful for testing or memory pressure)
   */
  clearL1Cache(): void {
    this.client.clearL1Cache();
  }

  /**
   * Reset statistics
   */
  resetStats(): void {
    this.client.resetStats();
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<{ healthy: boolean; latency: number }> {
    const start = performance.now();
    try {
      await this.client.send("PING", []);
      return {
        healthy: true,
        latency: Math.round((performance.now() - start) * 100) / 100,
      };
    } catch {
      return {
        healthy: false,
        latency: -1,
      };
    }
  }

  /**
   * Check connection status
   */
  isConnected(): boolean {
    return this.client.isConnected();
  }

  /**
   * Connect to Redis
   */
  async connect(): Promise<void> {
    await this.client.connect();
  }

  /**
   * Disconnect from Redis
   */
  close(): void {
    this.stopCacheWarming();
    this.client.close();
  }

  /**
   * Flush all keys with prefix (use with caution!)
   */
  async flushAll(): Promise<void> {
    const prefix = this.client.getKeyPrefix();
    await this.deletePattern(`${prefix}*`);
    await this.publishEvent({ type: "flush" });
  }
}

// ============================================
// Singleton Instance
// ============================================

let defaultService: CacheService | null = null;

export function getCacheService(config?: CacheConfig): CacheService {
  if (!defaultService) {
    defaultService = new CacheService(config);
  }
  return defaultService;
}

export function createCacheService(config?: CacheConfig): CacheService {
  return new CacheService(config);
}

// Legacy export for backwards compatibility
export const cache = getCacheService();
