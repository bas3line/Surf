/**
 * Caching Utilities
 * High-performance caching with multiple strategies
 */

/**
 * Cache entry with metadata
 */
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  createdAt: number;
  hits: number;
  size: number;
}

/**
 * Cache statistics
 */
export interface CacheStats {
  hits: number;
  misses: number;
  size: number;
  entries: number;
  hitRate: number;
  evictions: number;
}

/**
 * Cache options
 */
export interface CacheOptions {
  /** Maximum entries (for LRU) */
  maxSize?: number;
  /** Maximum memory in bytes */
  maxMemory?: number;
  /** Default TTL in seconds */
  ttl?: number;
  /** Eviction policy */
  evictionPolicy?: "lru" | "lfu" | "ttl";
  /** Update TTL on access */
  updateTtlOnAccess?: boolean;
  /** Size calculator function */
  sizeCalculator?: (value: unknown) => number;
  /** On eviction callback */
  onEviction?: (key: string, value: unknown) => void;
}

/**
 * In-memory cache implementation
 */
export class MemoryCache<T = unknown> {
  private cache = new Map<string, CacheEntry<T>>();
  private accessOrder: string[] = [];
  private options: Required<CacheOptions>;
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    size: 0,
    entries: 0,
    hitRate: 0,
    evictions: 0,
  };

  constructor(options: CacheOptions = {}) {
    this.options = {
      maxSize: options.maxSize ?? 1000,
      maxMemory: options.maxMemory ?? 100 * 1024 * 1024, // 100MB
      ttl: options.ttl ?? 300, // 5 minutes
      evictionPolicy: options.evictionPolicy ?? "lru",
      updateTtlOnAccess: options.updateTtlOnAccess ?? false,
      sizeCalculator: options.sizeCalculator ?? defaultSizeCalculator,
      onEviction: options.onEviction ?? (() => {}),
    };
  }

  /**
   * Get value from cache
   */
  get(key: string): T | undefined {
    const entry = this.cache.get(key);

    if (!entry) {
      this.stats.misses++;
      this.updateHitRate();
      return undefined;
    }

    // Check expiration
    if (entry.expiresAt < Date.now()) {
      this.delete(key);
      this.stats.misses++;
      this.updateHitRate();
      return undefined;
    }

    // Update access
    this.stats.hits++;
    entry.hits++;
    this.updateHitRate();

    // Update access order for LRU
    if (this.options.evictionPolicy === "lru") {
      this.updateAccessOrder(key);
    }

    // Update TTL if configured
    if (this.options.updateTtlOnAccess) {
      entry.expiresAt = Date.now() + this.options.ttl * 1000;
    }

    return entry.value;
  }

  /**
   * Set value in cache
   */
  set(key: string, value: T, ttl?: number): void {
    const size = this.options.sizeCalculator(value);
    const expiresAt = Date.now() + (ttl ?? this.options.ttl) * 1000;

    // Check if we need to evict
    this.ensureCapacity(size);

    const existingEntry = this.cache.get(key);
    if (existingEntry) {
      this.stats.size -= existingEntry.size;
    }

    const entry: CacheEntry<T> = {
      value,
      expiresAt,
      createdAt: Date.now(),
      hits: 0,
      size,
    };

    this.cache.set(key, entry);
    this.stats.size += size;
    this.stats.entries = this.cache.size;
    this.updateAccessOrder(key);
  }

  /**
   * Delete from cache
   */
  delete(key: string): boolean {
    const entry = this.cache.get(key);
    if (!entry) return false;

    this.cache.delete(key);
    this.stats.size -= entry.size;
    this.stats.entries = this.cache.size;
    this.removeFromAccessOrder(key);

    return true;
  }

  /**
   * Check if key exists
   */
  has(key: string): boolean {
    const entry = this.cache.get(key);
    if (!entry) return false;

    if (entry.expiresAt < Date.now()) {
      this.delete(key);
      return false;
    }

    return true;
  }

  /**
   * Clear entire cache
   */
  clear(): void {
    this.cache.clear();
    this.accessOrder = [];
    this.stats = {
      hits: 0,
      misses: 0,
      size: 0,
      entries: 0,
      hitRate: 0,
      evictions: 0,
    };
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    return { ...this.stats };
  }

  /**
   * Get or set with factory function
   */
  async getOrSet(key: string, factory: () => T | Promise<T>, ttl?: number): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const value = await factory();
    this.set(key, value, ttl);
    return value;
  }

  /**
   * Get multiple keys
   */
  getMany(keys: string[]): Map<string, T> {
    const result = new Map<string, T>();
    for (const key of keys) {
      const value = this.get(key);
      if (value !== undefined) {
        result.set(key, value);
      }
    }
    return result;
  }

  /**
   * Set multiple keys
   */
  setMany(entries: Array<{ key: string; value: T; ttl?: number }>): void {
    for (const { key, value, ttl } of entries) {
      this.set(key, value, ttl);
    }
  }

  /**
   * Delete multiple keys
   */
  deleteMany(keys: string[]): number {
    let deleted = 0;
    for (const key of keys) {
      if (this.delete(key)) deleted++;
    }
    return deleted;
  }

  /**
   * Delete keys matching pattern
   */
  deletePattern(pattern: RegExp): number {
    let deleted = 0;
    for (const key of this.cache.keys()) {
      if (pattern.test(key)) {
        if (this.delete(key)) deleted++;
      }
    }
    return deleted;
  }

  /**
   * Get all keys
   */
  keys(): string[] {
    return Array.from(this.cache.keys());
  }

  /**
   * Cleanup expired entries
   */
  cleanup(): number {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, entry] of this.cache) {
      if (entry.expiresAt < now) {
        this.delete(key);
        cleaned++;
      }
    }

    return cleaned;
  }

  /**
   * Ensure capacity for new entry
   */
  private ensureCapacity(newSize: number): void {
    // Check entry count
    while (this.cache.size >= this.options.maxSize) {
      this.evict();
    }

    // Check memory
    while (this.stats.size + newSize > this.options.maxMemory && this.cache.size > 0) {
      this.evict();
    }
  }

  /**
   * Evict one entry based on policy
   */
  private evict(): void {
    let keyToEvict: string | undefined;

    switch (this.options.evictionPolicy) {
      case "lru":
        keyToEvict = this.accessOrder[0];
        break;

      case "lfu":
        keyToEvict = this.findLeastFrequentlyUsed();
        break;

      case "ttl":
        keyToEvict = this.findSoonestExpiring();
        break;
    }

    if (keyToEvict) {
      const entry = this.cache.get(keyToEvict);
      if (entry) {
        this.options.onEviction(keyToEvict, entry.value);
      }
      this.delete(keyToEvict);
      this.stats.evictions++;
    }
  }

  /**
   * Find least frequently used entry
   */
  private findLeastFrequentlyUsed(): string | undefined {
    let minHits = Infinity;
    let lfuKey: string | undefined;

    for (const [key, entry] of this.cache) {
      if (entry.hits < minHits) {
        minHits = entry.hits;
        lfuKey = key;
      }
    }

    return lfuKey;
  }

  /**
   * Find soonest expiring entry
   */
  private findSoonestExpiring(): string | undefined {
    let minExpires = Infinity;
    let ttlKey: string | undefined;

    for (const [key, entry] of this.cache) {
      if (entry.expiresAt < minExpires) {
        minExpires = entry.expiresAt;
        ttlKey = key;
      }
    }

    return ttlKey;
  }

  /**
   * Update access order for LRU
   */
  private updateAccessOrder(key: string): void {
    const index = this.accessOrder.indexOf(key);
    if (index > -1) {
      this.accessOrder.splice(index, 1);
    }
    this.accessOrder.push(key);
  }

  /**
   * Remove from access order
   */
  private removeFromAccessOrder(key: string): void {
    const index = this.accessOrder.indexOf(key);
    if (index > -1) {
      this.accessOrder.splice(index, 1);
    }
  }

  /**
   * Update hit rate
   */
  private updateHitRate(): void {
    const total = this.stats.hits + this.stats.misses;
    this.stats.hitRate = total > 0 ? this.stats.hits / total : 0;
  }
}

/**
 * Default size calculator
 */
function defaultSizeCalculator(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "string") return value.length * 2;
  if (typeof value === "number") return 8;
  if (typeof value === "boolean") return 1;
  return JSON.stringify(value).length * 2;
}

/**
 * Create a memory cache
 */
export function createMemoryCache<T = unknown>(options?: CacheOptions): MemoryCache<T> {
  return new MemoryCache<T>(options);
}

/**
 * Cache key builder
 */
export function cacheKey(...parts: (string | number | undefined)[]): string {
  return parts.filter((p) => p !== undefined).join(":");
}

/**
 * Memoization decorator with cache
 */
export function memoize<T extends (...args: unknown[]) => unknown>(
  fn: T,
  options?: CacheOptions & { keyGenerator?: (...args: Parameters<T>) => string }
): T {
  const cache = new MemoryCache<ReturnType<T>>(options);
  const keyGenerator = options?.keyGenerator ?? ((...args) => JSON.stringify(args));

  return ((...args: Parameters<T>) => {
    const key = keyGenerator(...args);
    const cached = cache.get(key);

    if (cached !== undefined) {
      return cached;
    }

    const result = fn(...args) as ReturnType<T>;

    // Handle promises
    if (result instanceof Promise) {
      return result.then((value) => {
        cache.set(key, value as ReturnType<T>);
        return value;
      }) as ReturnType<T>;
    }

    cache.set(key, result);
    return result;
  }) as T;
}
