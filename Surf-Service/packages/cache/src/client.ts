/**
 * @surf/cache - Redis Client Wrapper
 * Uses ioredis for Node.js compatibility with maximum performance
 * Features: L1 in-memory cache, request coalescing, native batch ops
 */

import Redis from "ioredis";
import type { CacheConfig, CacheStats, CircuitState, CircuitBreakerConfig } from "./types";

/**
 * Build Redis URL from environment variables
 * Supports: REDIS_URL (full URL) or REDIS_HOST/PORT/USERNAME/PASSWORD (individual)
 */
function buildRedisUrl(): string {
  // If REDIS_URL is provided, use it directly
  if (process.env.REDIS_URL) {
    return process.env.REDIS_URL;
  }

  // Build URL from individual components
  const host = process.env.REDIS_HOST || "localhost";
  const port = process.env.REDIS_PORT || "6379";
  const username = process.env.REDIS_USERNAME;
  const password = process.env.REDIS_PASSWORD;

  // Build auth string if credentials provided
  let auth = "";
  if (username && password) {
    auth = `${username}:${password}@`;
  } else if (password) {
    auth = `:${password}@`;
  }

  return `redis://${auth}${host}:${port}`;
}

const DEFAULT_CONFIG: Required<CacheConfig> = {
  url: buildRedisUrl(),
  defaultTtl: 300,
  keyPrefix: "surf:",
  enableAutoPipelining: true,
  connectionTimeout: 10000,
  idleTimeout: 30000,
  tls: false,
  maxRetries: 10,
  enableOfflineQueue: true,
  enableStats: true,
  enablePubSub: false,
  compressionThreshold: 1024,
};

// ============================================
// L1 In-Memory Cache (LRU with TTL)
// ============================================

interface L1CacheEntry {
  value: string;
  expiresAt: number;
  accessCount: number;
  lastAccess: number;
}

class L1Cache {
  private cache = new Map<string, L1CacheEntry>();
  private maxSize: number;
  private defaultTtlMs: number;
  private hits = 0;
  private misses = 0;

  constructor(maxSize = 10000, defaultTtlMs = 5000) {
    this.maxSize = maxSize;
    this.defaultTtlMs = defaultTtlMs;
  }

  get(key: string): string | null {
    const entry = this.cache.get(key);

    if (!entry) {
      this.misses++;
      return null;
    }

    // Check expiration
    if (entry.expiresAt < Date.now()) {
      this.cache.delete(key);
      this.misses++;
      return null;
    }

    // Update access stats (for LRU)
    entry.accessCount++;
    entry.lastAccess = Date.now();
    this.hits++;

    return entry.value;
  }

  set(key: string, value: string, ttlMs?: number): void {
    // Evict if at capacity
    if (this.cache.size >= this.maxSize) {
      this.evictLRU();
    }

    this.cache.set(key, {
      value,
      expiresAt: Date.now() + (ttlMs ?? this.defaultTtlMs),
      accessCount: 1,
      lastAccess: Date.now(),
    });
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  deletePattern(pattern: string): number {
    const regex = new RegExp(pattern.replace(/\*/g, ".*"));
    let deleted = 0;

    for (const key of this.cache.keys()) {
      if (regex.test(key)) {
        this.cache.delete(key);
        deleted++;
      }
    }

    return deleted;
  }

  clear(): void {
    this.cache.clear();
  }

  private evictLRU(): void {
    // Find least recently used entry
    let oldestKey: string | null = null;
    let oldestAccess = Infinity;

    for (const [key, entry] of this.cache) {
      // Also clean expired entries while scanning
      if (entry.expiresAt < Date.now()) {
        this.cache.delete(key);
        continue;
      }

      if (entry.lastAccess < oldestAccess) {
        oldestAccess = entry.lastAccess;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
    }
  }

  getStats(): { hits: number; misses: number; size: number; hitRate: number } {
    const total = this.hits + this.misses;
    return {
      hits: this.hits,
      misses: this.misses,
      size: this.cache.size,
      hitRate: total > 0 ? Math.round((this.hits / total) * 10000) / 100 : 0,
    };
  }

  resetStats(): void {
    this.hits = 0;
    this.misses = 0;
  }
}

// ============================================
// Request Coalescing (Prevents Thundering Herd)
// ============================================

class RequestCoalescer {
  private pending = new Map<string, Promise<unknown>>();

  async coalesce<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
    // Check if there's already a pending request for this key
    const existing = this.pending.get(key);
    if (existing) {
      return existing as Promise<T>;
    }

    // Create new request and store it
    const promise = fetcher().finally(() => {
      this.pending.delete(key);
    });

    this.pending.set(key, promise);
    return promise;
  }

  get pendingCount(): number {
    return this.pending.size;
  }
}

export class CacheClient {
  private client: Redis;
  private subscriber: Redis | null = null;
  private config: Required<CacheConfig>;
  private connected = false;
  private stats = {
    hits: 0,
    misses: 0,
    operations: 0,
    totalLatency: 0,
    errors: 0,
  };
  private startTime = Date.now();

  // L1 in-memory cache for hot data (5s TTL, 10k entries max)
  private l1Cache = new L1Cache(10000, 5000);

  // Request coalescer to prevent thundering herd
  private coalescer = new RequestCoalescer();

  // Circuit breaker state
  private circuitState: CircuitState = "closed";
  private circuitFailures = 0;
  private circuitSuccesses = 0;
  private circuitLastFailure = 0;
  private circuitConfig: CircuitBreakerConfig = {
    failureThreshold: 5,
    successThreshold: 3,
    resetTimeout: 30000,
  };

  constructor(config: CacheConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    // Create ioredis client with auto-pipelining for performance
    this.client = new Redis(this.config.url, {
      keyPrefix: this.config.keyPrefix,
      enableAutoPipelining: this.config.enableAutoPipelining,
      connectTimeout: this.config.connectionTimeout,
      maxRetriesPerRequest: this.config.maxRetries,
      enableOfflineQueue: this.config.enableOfflineQueue,
      lazyConnect: true,
    });

    this.client.on("connect", () => {
      this.connected = true;
      console.log("[Cache] Connected to Redis (ioredis) with L1 cache");
    });

    this.client.on("error", (err) => {
      console.error("[Cache] Redis connection error:", err.message);
    });

    this.client.on("close", () => {
      this.connected = false;
    });
  }

  /**
   * Connect to Redis
   */
  async connect(): Promise<void> {
    if (!this.connected) {
      await this.client.connect();
    }
  }

  /**
   * Disconnect from Redis
   */
  close(): void {
    this.client.disconnect();
    this.subscriber?.disconnect();
    this.connected = false;
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.connected || this.client.status === "ready";
  }

  /**
   * Get the prefixed key (ioredis handles prefix automatically)
   */
  prefixKey(key: string): string {
    // ioredis adds prefix automatically, so we just return the key
    return key;
  }

  /**
   * Get the full prefixed key for L1 cache
   */
  private getL1Key(key: string): string {
    return `${this.config.keyPrefix}${key}`;
  }

  /**
   * Execute a Redis command with circuit breaker and stats tracking
   */
  async execute<T>(operation: () => Promise<T>): Promise<T> {
    // Check circuit breaker
    if (this.circuitState === "open") {
      if (Date.now() - this.circuitLastFailure > this.circuitConfig.resetTimeout) {
        this.circuitState = "half-open";
      } else {
        throw new Error("[Cache] Circuit breaker is open");
      }
    }

    const startTime = performance.now();

    try {
      const result = await operation();

      // Track success
      if (this.config.enableStats) {
        this.stats.operations++;
        this.stats.totalLatency += performance.now() - startTime;
      }

      // Circuit breaker success handling
      if (this.circuitState === "half-open") {
        this.circuitSuccesses++;
        if (this.circuitSuccesses >= this.circuitConfig.successThreshold) {
          this.circuitState = "closed";
          this.circuitFailures = 0;
          this.circuitSuccesses = 0;
        }
      }

      return result;
    } catch (error) {
      // Track failure
      if (this.config.enableStats) {
        this.stats.errors++;
        this.stats.operations++;
        this.stats.totalLatency += performance.now() - startTime;
      }

      // Circuit breaker failure handling
      this.circuitFailures++;
      this.circuitLastFailure = Date.now();

      if (this.circuitFailures >= this.circuitConfig.failureThreshold) {
        this.circuitState = "open";
        console.error("[Cache] Circuit breaker opened due to failures");
      }

      throw error;
    }
  }

  // ============================================
  // Basic Redis Operations (with L1 cache)
  // ============================================

  async get(key: string): Promise<string | null> {
    const l1Key = this.getL1Key(key);

    // Check L1 cache first (fastest path)
    const l1Result = this.l1Cache.get(l1Key);
    if (l1Result !== null) {
      return l1Result;
    }

    // Use request coalescing to prevent thundering herd
    return this.coalescer.coalesce(`get:${l1Key}`, async () => {
      return this.execute(async () => {
        const value = await this.client.get(key);

        // Store in L1 cache if found
        if (value !== null) {
          this.l1Cache.set(l1Key, value);
        }

        return value;
      });
    });
  }

  async getBuffer(key: string): Promise<Buffer | null> {
    return this.execute(async () => {
      return await this.client.getBuffer(key);
    });
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const l1Key = this.getL1Key(key);

    // Update L1 cache immediately (with shorter TTL for freshness)
    const l1TtlMs = Math.min((ttlSeconds ?? 300) * 1000, 5000);
    this.l1Cache.set(l1Key, value, l1TtlMs);

    await this.execute(async () => {
      if (ttlSeconds && ttlSeconds > 0) {
        await this.client.setex(key, ttlSeconds, value);
      } else {
        await this.client.set(key, value);
      }
    });
  }

  async setex(key: string, ttlSeconds: number, value: string): Promise<void> {
    const l1Key = this.getL1Key(key);

    // Update L1 cache
    const l1TtlMs = Math.min(ttlSeconds * 1000, 5000);
    this.l1Cache.set(l1Key, value, l1TtlMs);

    await this.execute(async () => {
      await this.client.setex(key, ttlSeconds, value);
    });
  }

  async setnx(key: string, value: string): Promise<boolean> {
    const result = await this.execute(async () => {
      return await this.client.setnx(key, value);
    });
    return result === 1;
  }

  async del(key: string): Promise<number> {
    const l1Key = this.getL1Key(key);

    // Invalidate L1 cache immediately
    this.l1Cache.delete(l1Key);

    return this.execute(async () => {
      return await this.client.del(key);
    });
  }

  async exists(key: string): Promise<boolean> {
    const result = await this.execute(async () => {
      return await this.client.exists(key);
    });
    return result === 1;
  }

  async expire(key: string, ttlSeconds: number): Promise<boolean> {
    const result = await this.execute(async () => {
      return await this.client.expire(key, ttlSeconds);
    });
    return result === 1;
  }

  async ttl(key: string): Promise<number> {
    return this.execute(async () => {
      return await this.client.ttl(key);
    });
  }

  async incr(key: string): Promise<number> {
    return this.execute(async () => {
      return await this.client.incr(key);
    });
  }

  async decr(key: string): Promise<number> {
    return this.execute(async () => {
      return await this.client.decr(key);
    });
  }

  // ============================================
  // Hash Operations
  // ============================================

  async hget(key: string, field: string): Promise<string | null> {
    return this.execute(async () => {
      return await this.client.hget(key, field);
    });
  }

  async hset(key: string, field: string, value: string): Promise<void> {
    await this.execute(async () => {
      await this.client.hset(key, field, value);
    });
  }

  async hmset(key: string, fieldValues: string[]): Promise<void> {
    await this.execute(async () => {
      // Convert array to object for ioredis hmset
      const obj: Record<string, string> = {};
      for (let i = 0; i < fieldValues.length; i += 2) {
        const field = fieldValues[i];
        const value = fieldValues[i + 1];
        if (field !== undefined && value !== undefined) {
          obj[field] = value;
        }
      }
      await this.client.hmset(key, obj);
    });
  }

  async hmget(key: string, fields: string[]): Promise<(string | null)[]> {
    return this.execute(async () => {
      return await this.client.hmget(key, ...fields);
    });
  }

  async hdel(key: string, ...fields: string[]): Promise<number> {
    return this.execute(async () => {
      return await this.client.hdel(key, ...fields);
    });
  }

  async hincrby(key: string, field: string, increment: number): Promise<number> {
    return this.execute(async () => {
      return await this.client.hincrby(key, field, increment);
    });
  }

  // ============================================
  // Set Operations
  // ============================================

  async sadd(key: string, ...members: string[]): Promise<number> {
    return this.execute(async () => {
      return await this.client.sadd(key, ...members);
    });
  }

  async srem(key: string, ...members: string[]): Promise<number> {
    return this.execute(async () => {
      return await this.client.srem(key, ...members);
    });
  }

  async smembers(key: string): Promise<string[]> {
    return this.execute(async () => {
      return await this.client.smembers(key);
    });
  }

  async sismember(key: string, member: string): Promise<boolean> {
    const result = await this.execute(async () => {
      return await this.client.sismember(key, member);
    });
    return result === 1;
  }

  // ============================================
  // Native Batch Operations (MGET/MSET)
  // ============================================

  /**
   * Get multiple keys in a single Redis call (much faster than individual gets)
   */
  async mget(keys: string[]): Promise<(string | null)[]> {
    if (keys.length === 0) return [];

    const l1Keys = keys.map((k) => this.getL1Key(k));
    const results: (string | null)[] = new Array(keys.length).fill(null);
    const missingIndices: number[] = [];

    // Check L1 cache first
    for (let i = 0; i < l1Keys.length; i++) {
      const l1Key = l1Keys[i]!;
      const l1Value = this.l1Cache.get(l1Key);
      if (l1Value !== null) {
        results[i] = l1Value;
      } else {
        missingIndices.push(i);
      }
    }

    // If all found in L1, return immediately
    if (missingIndices.length === 0) {
      return results;
    }

    // Fetch missing keys from Redis using native MGET
    const missingKeys = missingIndices.map((i) => keys[i]!);
    const redisResults = await this.execute(async () => {
      return await this.client.mget(...missingKeys);
    });

    // Merge results and update L1 cache
    for (let i = 0; i < missingIndices.length; i++) {
      const originalIndex = missingIndices[i]!;
      const value = redisResults[i] ?? null;
      results[originalIndex] = value;

      // Cache non-null values in L1
      if (value !== null) {
        this.l1Cache.set(l1Keys[originalIndex]!, value);
      }
    }

    return results;
  }

  /**
   * Set multiple keys in a single Redis call
   */
  async mset(entries: Array<{ key: string; value: string; ttl?: number }>): Promise<void> {
    if (entries.length === 0) return;

    // Update L1 cache immediately
    for (const entry of entries) {
      const l1Key = this.getL1Key(entry.key);
      const l1TtlMs = Math.min((entry.ttl ?? 300) * 1000, 5000);
      this.l1Cache.set(l1Key, entry.value, l1TtlMs);
    }

    // Check if all entries have the same TTL (or no TTL)
    const hasTtl = entries.some((e) => e.ttl !== undefined && e.ttl > 0);

    if (!hasTtl) {
      // Use native MSET for entries without TTL
      const args: string[] = [];
      for (const entry of entries) {
        args.push(entry.key, entry.value);
      }

      await this.execute(async () => {
        await this.client.mset(...args);
      });
    } else {
      // Use pipeline for entries with TTL
      const pipeline = this.client.pipeline();
      for (const entry of entries) {
        const ttl = entry.ttl ?? this.config.defaultTtl;
        pipeline.setex(entry.key, ttl, entry.value);
      }
      await this.execute(async () => {
        await pipeline.exec();
      });
    }
  }

  /**
   * Delete multiple keys in a single Redis call
   */
  async mdel(keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;

    // Invalidate L1 cache immediately
    for (const key of keys) {
      this.l1Cache.delete(this.getL1Key(key));
    }

    return this.execute(async () => {
      return await this.client.del(...keys);
    });
  }

  // ============================================
  // Key Scanning (Pattern Matching)
  // ============================================

  async keys(pattern: string): Promise<string[]> {
    return this.execute(async () => {
      // ioredis adds prefix automatically
      return await this.client.keys(pattern);
    });
  }

  async scan(cursor: string, pattern: string, count = 100): Promise<[string, string[]]> {
    const result = await this.execute(async () => {
      return await this.client.scan(cursor, "MATCH", pattern, "COUNT", count);
    });
    return [result[0], result[1]];
  }

  // ============================================
  // Pub/Sub Operations
  // ============================================

  async publish(channel: string, message: string): Promise<number> {
    return this.execute(async () => {
      return await this.client.publish(channel, message);
    });
  }

  async subscribe(
    channel: string,
    callback: (message: string, channel: string) => void
  ): Promise<void> {
    if (!this.subscriber) {
      this.subscriber = new Redis(this.config.url, {
        keyPrefix: this.config.keyPrefix,
        lazyConnect: true,
      });
      await this.subscriber.connect();
    }

    this.subscriber.on("message", (ch, msg) => {
      callback(msg, ch);
    });

    await this.subscriber.subscribe(channel);
  }

  async unsubscribe(channel?: string): Promise<void> {
    if (this.subscriber) {
      if (channel) {
        await this.subscriber.unsubscribe(channel);
      } else {
        this.subscriber.disconnect();
        this.subscriber = null;
      }
    }
  }

  // ============================================
  // Raw Command Execution
  // ============================================

  async send(command: string, args: (string | number)[]): Promise<unknown> {
    return this.execute(async () => {
      return await this.client.call(command, ...args);
    });
  }

  // ============================================
  // Stats & Monitoring
  // ============================================

  recordHit(): void {
    if (this.config.enableStats) {
      this.stats.hits++;
    }
  }

  recordMiss(): void {
    if (this.config.enableStats) {
      this.stats.misses++;
    }
  }

  async getStats(): Promise<CacheStats & { l1: { hits: number; misses: number; size: number; hitRate: number } }> {
    const hitRate =
      this.stats.hits + this.stats.misses > 0
        ? (this.stats.hits / (this.stats.hits + this.stats.misses)) * 100
        : 0;

    const avgLatency =
      this.stats.operations > 0
        ? this.stats.totalLatency / this.stats.operations
        : 0;

    // Get key count using DBSIZE
    let keys = 0;
    try {
      keys = await this.client.dbsize();
    } catch {
      // Ignore errors
    }

    // Get memory usage using INFO memory
    let memoryUsage = 0;
    try {
      const info = await this.client.info("memory");
      const match = info.match(/used_memory:(\d+)/);
      if (match && match[1]) {
        memoryUsage = parseInt(match[1], 10);
      }
    } catch {
      // Ignore errors
    }

    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      hitRate: Math.round(hitRate * 100) / 100,
      keys,
      memoryUsage,
      avgLatency: Math.round(avgLatency * 100) / 100,
      connections: this.connected ? 1 : 0,
      uptime: Math.round((Date.now() - this.startTime) / 1000),
      l1: this.l1Cache.getStats(),
    };
  }

  resetStats(): void {
    this.stats = {
      hits: 0,
      misses: 0,
      operations: 0,
      totalLatency: 0,
      errors: 0,
    };
    this.l1Cache.resetStats();
  }

  /**
   * Clear L1 cache (useful for testing or memory pressure)
   */
  clearL1Cache(): void {
    this.l1Cache.clear();
  }

  /**
   * Get L1 cache statistics
   */
  getL1Stats(): { hits: number; misses: number; size: number; hitRate: number } {
    return this.l1Cache.getStats();
  }

  // ============================================
  // Circuit Breaker Configuration
  // ============================================

  setCircuitBreakerConfig(config: Partial<CircuitBreakerConfig>): void {
    this.circuitConfig = { ...this.circuitConfig, ...config };
  }

  getCircuitState(): CircuitState {
    return this.circuitState;
  }

  resetCircuitBreaker(): void {
    this.circuitState = "closed";
    this.circuitFailures = 0;
    this.circuitSuccesses = 0;
  }

  // ============================================
  // Getters
  // ============================================

  getConfig(): Required<CacheConfig> {
    return this.config;
  }

  getDefaultTtl(): number {
    return this.config.defaultTtl;
  }

  getKeyPrefix(): string {
    return this.config.keyPrefix;
  }
}

// Singleton instance
let defaultClient: CacheClient | null = null;

export function getDefaultClient(config?: CacheConfig): CacheClient {
  if (!defaultClient) {
    defaultClient = new CacheClient(config);
  }
  return defaultClient;
}

export function createClient(config?: CacheConfig): CacheClient {
  return new CacheClient(config);
}
