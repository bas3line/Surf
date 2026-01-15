/**
 * @surf/cache - Type Definitions
 * Top-tier caching service types using Bun's native Redis client
 */

// Cache configuration options
export interface CacheConfig {
  /** Redis URL (defaults to REDIS_URL env or redis://localhost:6379) */
  url?: string;
  /** Default TTL in seconds (defaults to 300 = 5 minutes) */
  defaultTtl?: number;
  /** Key prefix for namespacing (defaults to "surf:") */
  keyPrefix?: string;
  /** Enable automatic pipelining (defaults to true) */
  enableAutoPipelining?: boolean;
  /** Connection timeout in milliseconds (defaults to 10000) */
  connectionTimeout?: number;
  /** Idle timeout in milliseconds (defaults to 30000) */
  idleTimeout?: number;
  /** Enable TLS (defaults to false) */
  tls?: boolean;
  /** Max retry attempts for reconnection (defaults to 10) */
  maxRetries?: number;
  /** Enable offline queue (defaults to true) */
  enableOfflineQueue?: boolean;
  /** Enable cache statistics tracking (defaults to true) */
  enableStats?: boolean;
  /** Enable pub/sub for distributed cache invalidation (defaults to false) */
  enablePubSub?: boolean;
  /** Compression threshold in bytes - values larger than this will be compressed (defaults to 1024) */
  compressionThreshold?: number;
}

// Cache entry with metadata
export interface CacheEntry<T = unknown> {
  /** The cached value */
  value: T;
  /** Unix timestamp when the entry was created */
  createdAt: number;
  /** Unix timestamp when the entry expires (0 = never) */
  expiresAt: number;
  /** Number of times this entry has been accessed */
  hits: number;
  /** Size in bytes of the serialized value */
  size: number;
  /** Whether the value was compressed */
  compressed: boolean;
  /** Tags for grouped invalidation */
  tags?: string[];
}

// Cache statistics
export interface CacheStats {
  /** Total number of cache hits */
  hits: number;
  /** Total number of cache misses */
  misses: number;
  /** Hit rate percentage (0-100) */
  hitRate: number;
  /** Total number of keys currently in cache */
  keys: number;
  /** Total memory usage in bytes (approximate) */
  memoryUsage: number;
  /** Average latency in milliseconds */
  avgLatency: number;
  /** Number of active connections */
  connections: number;
  /** Uptime in seconds */
  uptime: number;
}

// Cache operation options
export interface CacheSetOptions {
  /** TTL in seconds (overrides default) */
  ttl?: number;
  /** Only set if key doesn't exist (NX) */
  nx?: boolean;
  /** Only set if key exists (XX) */
  xx?: boolean;
  /** Tags for grouped invalidation */
  tags?: string[];
  /** Skip compression even if value exceeds threshold */
  skipCompression?: boolean;
}

export interface CacheGetOptions {
  /** Update TTL on access (sliding expiration) */
  touch?: boolean;
  /** Fallback value if key doesn't exist */
  fallback?: unknown;
}

export interface CacheDeleteOptions {
  /** Use pattern matching (glob-style) */
  pattern?: boolean;
}

// Cache-aside pattern options
export interface CacheAsideOptions<T> extends CacheSetOptions {
  /** Function to fetch data if not in cache */
  fetcher: () => Promise<T>;
  /** Stale-while-revalidate: serve stale data while refreshing in background */
  staleWhileRevalidate?: boolean;
  /** Grace period in seconds to serve stale data */
  staleGracePeriod?: number;
}

// Batch operation types
export interface BatchGetResult<T> {
  key: string;
  value: T | null;
  hit: boolean;
}

export interface BatchSetItem<T = unknown> {
  key: string;
  value: T;
  options?: CacheSetOptions;
}

// Cache event types for pub/sub
export type CacheEventType =
  | "invalidate"
  | "expire"
  | "evict"
  | "set"
  | "delete"
  | "flush";

export interface CacheEvent {
  type: CacheEventType;
  key?: string;
  pattern?: string;
  tags?: string[];
  timestamp: number;
  source: string;
}

// Cache key generators
export interface CacheKeyGenerator {
  /** Generate a cache key from arguments */
  generate: (...args: unknown[]) => string;
  /** Parse a cache key back to arguments */
  parse?: (key: string) => unknown[];
}

// Rate limiter result
export interface RateLimitResult {
  /** Whether the request is rate limited */
  limited: boolean;
  /** Remaining requests in the current window */
  remaining: number;
  /** Unix timestamp when the limit resets */
  resetAt: number;
  /** Total allowed requests in the window */
  limit: number;
}

// Session data structure
export interface SessionData {
  userId: string;
  data: Record<string, unknown>;
  createdAt: number;
  expiresAt: number;
}

// Lock result for distributed locking
export interface LockResult {
  /** Whether the lock was acquired */
  acquired: boolean;
  /** Lock token for releasing */
  token: string | null;
  /** Function to release the lock */
  release: () => Promise<boolean>;
  /** Function to extend the lock TTL */
  extend: (ttlSeconds: number) => Promise<boolean>;
}

// Cache warming configuration
export interface WarmingConfig {
  /** Keys to warm on startup */
  keys?: string[];
  /** Fetchers for each key */
  fetchers?: Map<string, () => Promise<unknown>>;
  /** Warm concurrency limit */
  concurrency?: number;
  /** Warm on interval (in seconds) */
  interval?: number;
}

// Circuit breaker state
export type CircuitState = "closed" | "open" | "half-open";

export interface CircuitBreakerConfig {
  /** Failure threshold before opening circuit */
  failureThreshold: number;
  /** Success threshold before closing circuit in half-open state */
  successThreshold: number;
  /** Time in ms before attempting to close circuit */
  resetTimeout: number;
}

// Decorator options
export interface CacheableOptions extends CacheSetOptions {
  /** Cache key or key generator function */
  key?: string | ((...args: unknown[]) => string);
  /** Condition function - only cache if returns true */
  condition?: (...args: unknown[]) => boolean;
  /** Unless function - don't cache if returns true */
  unless?: (result: unknown) => boolean;
}

export interface CacheEvictOptions {
  /** Key(s) to evict */
  key?: string | string[];
  /** Pattern(s) to evict */
  pattern?: string | string[];
  /** Tags to evict */
  tags?: string[];
  /** Evict before or after method execution */
  beforeInvocation?: boolean;
  /** Evict all keys with prefix */
  allEntries?: boolean;
}
