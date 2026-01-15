/**
 * Mock Cache
 * In-memory cache mock for testing
 */

import type { MockCache } from "../types.js";

interface CacheEntry<T = unknown> {
  value: T;
  expiresAt: number | null;
}

/**
 * Create a mock cache instance
 */
export function createMockCache(): MockCache {
  const store = new Map<string, CacheEntry>();

  const isExpired = (entry: CacheEntry): boolean => {
    if (entry.expiresAt === null) return false;
    return Date.now() > entry.expiresAt;
  };

  return {
    async get<T>(key: string): Promise<T | null> {
      const entry = store.get(key);
      if (!entry) return null;
      if (isExpired(entry)) {
        store.delete(key);
        return null;
      }
      return entry.value as T;
    },

    async set<T>(key: string, value: T, ttl?: number): Promise<boolean> {
      store.set(key, {
        value,
        expiresAt: ttl ? Date.now() + ttl * 1000 : null,
      });
      return true;
    },

    async delete(key: string): Promise<boolean> {
      return store.delete(key);
    },

    async exists(key: string): Promise<boolean> {
      const entry = store.get(key);
      if (!entry) return false;
      if (isExpired(entry)) {
        store.delete(key);
        return false;
      }
      return true;
    },

    clear(): void {
      store.clear();
    },

    keys(): string[] {
      // Clean up expired entries
      for (const [key, entry] of store.entries()) {
        if (isExpired(entry)) {
          store.delete(key);
        }
      }
      return Array.from(store.keys());
    },

    reset(): void {
      store.clear();
    },
  };
}

/**
 * Create a mock cache service that mimics @surf/cache
 */
export function createMockCacheService() {
  const cache = createMockCache();
  let hits = 0;
  let misses = 0;

  return {
    ...cache,

    async get<T>(key: string): Promise<T | null> {
      const value = await cache.get<T>(key);
      if (value !== null) {
        hits++;
      } else {
        misses++;
      }
      return value;
    },

    async getOrSet<T>(
      key: string,
      options: { fetcher: () => Promise<T>; ttl?: number }
    ): Promise<T> {
      const cached = await cache.get<T>(key);
      if (cached !== null) {
        hits++;
        return cached;
      }
      misses++;
      const value = await options.fetcher();
      await cache.set(key, value, options.ttl);
      return value;
    },

    async mget<T>(keys: string[]): Promise<Array<{ key: string; value: T | null; hit: boolean }>> {
      return Promise.all(
        keys.map(async (key) => {
          const value = await cache.get<T>(key);
          if (value !== null) hits++;
          else misses++;
          return { key, value, hit: value !== null };
        })
      );
    },

    async mset<T>(items: Array<{ key: string; value: T; ttl?: number }>): Promise<boolean[]> {
      return Promise.all(
        items.map(async (item) => {
          return cache.set(item.key, item.value, item.ttl);
        })
      );
    },

    async mdel(keys: string[]): Promise<number> {
      let deleted = 0;
      for (const key of keys) {
        if (await cache.delete(key)) {
          deleted++;
        }
      }
      return deleted;
    },

    async deletePattern(pattern: string): Promise<number> {
      const regex = new RegExp(pattern.replace(/\*/g, ".*"));
      const keys = cache.keys().filter((key) => regex.test(key));
      let deleted = 0;
      for (const key of keys) {
        if (await cache.delete(key)) {
          deleted++;
        }
      }
      return deleted;
    },

    async ttl(key: string): Promise<number> {
      // Mock implementation - return -1 for no TTL
      return -1;
    },

    async expire(key: string, _ttlSeconds: number): Promise<boolean> {
      return await cache.exists(key);
    },

    getStats() {
      const total = hits + misses;
      return {
        hits,
        misses,
        hitRate: total > 0 ? (hits / total) * 100 : 0,
        keys: cache.keys().length,
        memoryUsage: 0,
        avgLatency: 0.1,
        connections: 1,
        uptime: 0,
        l1: { hits: 0, misses: 0, size: 0, hitRate: 0 },
      };
    },

    resetStats() {
      hits = 0;
      misses = 0;
    },

    async healthCheck() {
      return { healthy: true, latency: 0.1 };
    },

    isConnected() {
      return true;
    },
  };
}
