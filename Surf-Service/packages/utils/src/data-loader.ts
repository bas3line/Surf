/**
 * DataLoader
 * Batching and caching utility to prevent N+1 queries
 */

/**
 * Configuration options for DataLoader
 */
export interface DataLoaderOptions<K, V> {
  /** Maximum batch size (default: 100) */
  maxBatchSize?: number;
  /** Cache results for this many milliseconds (0 = no caching) */
  cacheMs?: number;
  /** Custom cache key function */
  cacheKeyFn?: (key: K) => string;
  /** Whether to batch requests (default: true) */
  batch?: boolean;
}

/**
 * Batch function signature
 * Takes an array of keys and returns a Map of key -> value
 */
export type BatchFunction<K, V> = (keys: K[]) => Promise<Map<K, V>>;

/**
 * Internal cache entry
 */
interface CacheEntry<V> {
  value: V | undefined;
  expiresAt: number;
}

/**
 * DataLoader - Batches and caches data loading operations
 *
 * Features:
 * - Automatically batches individual loads into a single batch request
 * - Optional caching with configurable TTL
 * - Prevents N+1 query problems
 *
 * @example
 * ```typescript
 * const userLoader = new DataLoader<string, User>(async (ids) => {
 *   const users = await db.select().from(users).where(inArray(users.id, ids));
 *   return new Map(users.map(u => [u.id, u]));
 * });
 *
 * // These three calls will be batched into a single database query
 * const [user1, user2, user3] = await Promise.all([
 *   userLoader.load('id1'),
 *   userLoader.load('id2'),
 *   userLoader.load('id3'),
 * ]);
 * ```
 */
export class DataLoader<K, V> {
  private readonly batchFn: BatchFunction<K, V>;
  private readonly maxBatchSize: number;
  private readonly cacheMs: number;
  private readonly cacheKeyFn: (key: K) => string;
  private readonly batchEnabled: boolean;

  private cache = new Map<string, CacheEntry<V>>();
  private batch: Map<K, Array<{
    resolve: (value: V | undefined) => void;
    reject: (error: Error) => void;
  }>> = new Map();
  private batchScheduled = false;

  constructor(
    batchFn: BatchFunction<K, V>,
    options: DataLoaderOptions<K, V> = {}
  ) {
    this.batchFn = batchFn;
    this.maxBatchSize = options.maxBatchSize ?? 100;
    this.cacheMs = options.cacheMs ?? 0;
    this.cacheKeyFn = options.cacheKeyFn ?? ((key: K) => String(key));
    this.batchEnabled = options.batch ?? true;
  }

  /**
   * Load a single value by key
   * @param key - The key to load
   * @returns The loaded value or undefined if not found
   */
  async load(key: K): Promise<V | undefined> {
    // Check cache first
    if (this.cacheMs > 0) {
      const cacheKey = this.cacheKeyFn(key);
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
      }
    }

    // If batching is disabled, load immediately
    if (!this.batchEnabled) {
      const results = await this.batchFn([key]);
      const value = results.get(key);
      this.cacheValue(key, value);
      return value;
    }

    // Add to batch
    return new Promise((resolve, reject) => {
      const callbacks = this.batch.get(key) || [];
      callbacks.push({ resolve, reject });
      this.batch.set(key, callbacks);

      // Schedule batch execution
      this.scheduleBatch();
    });
  }

  /**
   * Load multiple values by keys
   * @param keys - Array of keys to load
   * @returns Array of loaded values (undefined for missing keys)
   */
  async loadMany(keys: K[]): Promise<Array<V | undefined>> {
    return Promise.all(keys.map((key) => this.load(key)));
  }

  /**
   * Prime the cache with a value
   * @param key - The key to cache
   * @param value - The value to cache
   */
  prime(key: K, value: V | undefined): void {
    if (this.cacheMs > 0) {
      const cacheKey = this.cacheKeyFn(key);
      this.cache.set(cacheKey, {
        value,
        expiresAt: Date.now() + this.cacheMs,
      });
    }
  }

  /**
   * Clear a specific key from the cache
   * @param key - The key to clear
   */
  clear(key: K): void {
    const cacheKey = this.cacheKeyFn(key);
    this.cache.delete(cacheKey);
  }

  /**
   * Clear all cached values
   */
  clearAll(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
    };
  }

  /**
   * Schedule batch execution on next tick
   */
  private scheduleBatch(): void {
    if (this.batchScheduled) return;
    this.batchScheduled = true;

    // Use queueMicrotask for immediate batching within the same event loop tick
    queueMicrotask(() => {
      this.executeBatch();
    });
  }

  /**
   * Execute the current batch
   */
  private async executeBatch(): Promise<void> {
    this.batchScheduled = false;

    // Get all keys in current batch
    const keys = Array.from(this.batch.keys());
    if (keys.length === 0) return;

    // Clear current batch
    const currentBatch = this.batch;
    this.batch = new Map();

    // Process in chunks if exceeds max batch size
    for (let i = 0; i < keys.length; i += this.maxBatchSize) {
      const chunkKeys = keys.slice(i, i + this.maxBatchSize);
      await this.processBatchChunk(chunkKeys, currentBatch);
    }
  }

  /**
   * Process a chunk of the batch
   */
  private async processBatchChunk(
    keys: K[],
    batch: Map<K, Array<{ resolve: (value: V | undefined) => void; reject: (error: Error) => void }>>
  ): Promise<void> {
    try {
      const results = await this.batchFn(keys);

      for (const key of keys) {
        const value = results.get(key);
        this.cacheValue(key, value);

        const callbacks = batch.get(key);
        if (callbacks) {
          for (const { resolve } of callbacks) {
            resolve(value);
          }
        }
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      for (const key of keys) {
        const callbacks = batch.get(key);
        if (callbacks) {
          for (const { reject } of callbacks) {
            reject(err);
          }
        }
      }
    }
  }

  /**
   * Cache a value if caching is enabled
   */
  private cacheValue(key: K, value: V | undefined): void {
    if (this.cacheMs > 0) {
      const cacheKey = this.cacheKeyFn(key);
      this.cache.set(cacheKey, {
        value,
        expiresAt: Date.now() + this.cacheMs,
      });
    }
  }
}

/**
 * Create a simple in-memory cache with TTL
 */
export function createCache<K, V>(ttlMs: number): {
  get: (key: K) => V | undefined;
  set: (key: K, value: V) => void;
  delete: (key: K) => void;
  clear: () => void;
  size: () => number;
} {
  const cache = new Map<string, CacheEntry<V>>();

  const keyFn = (key: K): string => {
    if (typeof key === "string") return key;
    if (typeof key === "number") return String(key);
    return JSON.stringify(key);
  };

  return {
    get(key: K): V | undefined {
      const cacheKey = keyFn(key);
      const entry = cache.get(cacheKey);
      if (!entry) return undefined;
      if (entry.expiresAt <= Date.now()) {
        cache.delete(cacheKey);
        return undefined;
      }
      return entry.value;
    },

    set(key: K, value: V): void {
      const cacheKey = keyFn(key);
      cache.set(cacheKey, {
        value,
        expiresAt: Date.now() + ttlMs,
      });
    },

    delete(key: K): void {
      cache.delete(keyFn(key));
    },

    clear(): void {
      cache.clear();
    },

    size(): number {
      return cache.size;
    },
  };
}
