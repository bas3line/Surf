/**
 * Feature Flag Storage Implementations
 * Built-in storage adapters for feature flags
 */

import type { FeatureFlag, FlagStorage } from "./types.js";

// ============ In-Memory Storage ============

/**
 * In-memory storage implementation
 * Suitable for development and testing
 */
export class InMemoryStorage implements FlagStorage {
  private flags: Map<string, FeatureFlag> = new Map();

  constructor(initialFlags: FeatureFlag[] = []) {
    for (const flag of initialFlags) {
      this.flags.set(flag.key, flag);
    }
  }

  async get(key: string): Promise<FeatureFlag | null> {
    return this.flags.get(key) ?? null;
  }

  async getAll(): Promise<FeatureFlag[]> {
    return Array.from(this.flags.values());
  }

  async set(flag: FeatureFlag): Promise<void> {
    this.flags.set(flag.key, { ...flag, updatedAt: new Date() });
  }

  async delete(key: string): Promise<void> {
    this.flags.delete(key);
  }

  async exists(key: string): Promise<boolean> {
    return this.flags.has(key);
  }

  /**
   * Clear all flags (useful for testing)
   */
  clear(): void {
    this.flags.clear();
  }

  /**
   * Get current flag count
   */
  size(): number {
    return this.flags.size;
  }
}

// ============ Redis Storage ============

/**
 * Redis client interface (minimal)
 */
export interface RedisClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
  del(key: string | string[]): Promise<number>;
  exists(key: string | string[]): Promise<number>;
  keys(pattern: string): Promise<string[]>;
  hget(key: string, field: string): Promise<string | null>;
  hset(key: string, field: string, value: string): Promise<number>;
  hdel(key: string, field: string | string[]): Promise<number>;
  hexists(key: string, field: string): Promise<number>;
  hgetall(key: string): Promise<Record<string, string>>;
}

/**
 * Redis storage implementation
 * Suitable for production with multiple instances
 */
export class RedisStorage implements FlagStorage {
  private client: RedisClient;
  private prefix: string;
  private hashKey: string;

  constructor(client: RedisClient, prefix = "feature_flags") {
    this.client = client;
    this.prefix = prefix;
    this.hashKey = `${prefix}:flags`;
  }

  async get(key: string): Promise<FeatureFlag | null> {
    const data = await this.client.hget(this.hashKey, key);
    if (!data) return null;

    try {
      return JSON.parse(data) as FeatureFlag;
    } catch {
      return null;
    }
  }

  async getAll(): Promise<FeatureFlag[]> {
    const data = await this.client.hgetall(this.hashKey);
    const flags: FeatureFlag[] = [];

    for (const value of Object.values(data)) {
      try {
        flags.push(JSON.parse(value) as FeatureFlag);
      } catch {
        // Skip invalid entries
      }
    }

    return flags;
  }

  async set(flag: FeatureFlag): Promise<void> {
    const data = JSON.stringify({ ...flag, updatedAt: new Date() });
    await this.client.hset(this.hashKey, flag.key, data);
  }

  async delete(key: string): Promise<void> {
    await this.client.hdel(this.hashKey, key);
  }

  async exists(key: string): Promise<boolean> {
    const result = await this.client.hexists(this.hashKey, key);
    return result === 1;
  }
}

// ============ Cached Storage ============

/**
 * Caching wrapper for any storage implementation
 */
export class CachedStorage implements FlagStorage {
  private storage: FlagStorage;
  private cache: Map<string, { flag: FeatureFlag; expiresAt: number }> = new Map();
  private allFlagsCache: { flags: FeatureFlag[]; expiresAt: number } | null = null;
  private ttl: number;

  constructor(storage: FlagStorage, ttlMs = 60000) {
    this.storage = storage;
    this.ttl = ttlMs;
  }

  async get(key: string): Promise<FeatureFlag | null> {
    const cached = this.cache.get(key);
    const now = Date.now();

    if (cached && cached.expiresAt > now) {
      return cached.flag;
    }

    const flag = await this.storage.get(key);
    if (flag) {
      this.cache.set(key, { flag, expiresAt: now + this.ttl });
    } else {
      this.cache.delete(key);
    }

    return flag;
  }

  async getAll(): Promise<FeatureFlag[]> {
    const now = Date.now();

    if (this.allFlagsCache && this.allFlagsCache.expiresAt > now) {
      return this.allFlagsCache.flags;
    }

    const flags = await this.storage.getAll();
    this.allFlagsCache = { flags, expiresAt: now + this.ttl };

    // Also update individual cache entries
    for (const flag of flags) {
      this.cache.set(flag.key, { flag, expiresAt: now + this.ttl });
    }

    return flags;
  }

  async set(flag: FeatureFlag): Promise<void> {
    await this.storage.set(flag);
    this.cache.set(flag.key, { flag, expiresAt: Date.now() + this.ttl });
    this.allFlagsCache = null; // Invalidate all flags cache
  }

  async delete(key: string): Promise<void> {
    await this.storage.delete(key);
    this.cache.delete(key);
    this.allFlagsCache = null;
  }

  async exists(key: string): Promise<boolean> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return true;
    }
    return this.storage.exists(key);
  }

  /**
   * Clear the cache
   */
  clearCache(): void {
    this.cache.clear();
    this.allFlagsCache = null;
  }

  /**
   * Refresh cache from storage
   */
  async refresh(): Promise<void> {
    this.clearCache();
    await this.getAll();
  }
}

// ============ Environment Storage ============

/**
 * Environment variable storage (read-only)
 * Flags are defined in environment variables
 * Format: FF_FLAG_NAME=enabled|disabled|percentage:50
 */
export class EnvStorage implements FlagStorage {
  private prefix: string;
  private flags: Map<string, FeatureFlag> = new Map();

  constructor(prefix = "FF_") {
    this.prefix = prefix;
    this.loadFromEnv();
  }

  private loadFromEnv(): void {
    for (const [key, value] of Object.entries(process.env)) {
      if (!key.startsWith(this.prefix) || !value) continue;

      const flagKey = key
        .slice(this.prefix.length)
        .toLowerCase()
        .replace(/_/g, "-");

      const flag = this.parseEnvValue(flagKey, value);
      if (flag) {
        this.flags.set(flagKey, flag);
      }
    }
  }

  private parseEnvValue(key: string, value: string): FeatureFlag | null {
    const lowerValue = value.toLowerCase();

    // Simple enabled/disabled
    if (lowerValue === "true" || lowerValue === "enabled" || lowerValue === "1") {
      return {
        key,
        name: key,
        status: "enabled",
        defaultValue: true,
      };
    }

    if (lowerValue === "false" || lowerValue === "disabled" || lowerValue === "0") {
      return {
        key,
        name: key,
        status: "disabled",
        defaultValue: false,
      };
    }

    // Percentage rollout: "percentage:50"
    if (lowerValue.startsWith("percentage:")) {
      const percentage = parseInt(lowerValue.split(":")[1] ?? "0", 10);
      return {
        key,
        name: key,
        status: "percentage",
        percentage: Math.min(100, Math.max(0, percentage)),
        defaultValue: false,
      };
    }

    return null;
  }

  async get(key: string): Promise<FeatureFlag | null> {
    return this.flags.get(key) ?? null;
  }

  async getAll(): Promise<FeatureFlag[]> {
    return Array.from(this.flags.values());
  }

  async set(_flag: FeatureFlag): Promise<void> {
    throw new Error("EnvStorage is read-only");
  }

  async delete(_key: string): Promise<void> {
    throw new Error("EnvStorage is read-only");
  }

  async exists(key: string): Promise<boolean> {
    return this.flags.has(key);
  }

  /**
   * Reload from environment
   */
  reload(): void {
    this.flags.clear();
    this.loadFromEnv();
  }
}
