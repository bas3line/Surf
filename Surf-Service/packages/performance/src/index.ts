/**
 * Performance Package
 * High-performance utilities for caching, pooling, and request optimization
 */

// Cache exports
export {
  MemoryCache,
  createMemoryCache,
  cacheKey,
  memoize,
  type CacheStats,
  type CacheOptions,
} from "./cache.js";

// Pool exports
export {
  Pool,
  createPool,
  withResource,
  type PoolConfig,
  type PoolStats,
  type PooledResource,
  type ResourceFactory,
} from "./pool.js";

// Middleware exports
export {
  responseCache,
  timing,
  timeout,
  dedup,
  etag,
  preflightCache,
  coalesce,
  clearResponseCache,
  getResponseCacheStats,
  type ResponseCacheOptions,
  type CompressionOptions,
} from "./middleware.js";

/**
 * Performance utilities for Shonen-Service
 *
 * Caching:
 * - MemoryCache: In-memory LRU/LFU/TTL cache
 * - memoize: Function memoization decorator
 * - cacheKey: Key builder utility
 *
 * Connection Pooling:
 * - Pool: Generic connection pool with health checks
 * - withResource: Auto-release wrapper
 *
 * Middleware:
 * - responseCache: HTTP response caching with stale-while-revalidate
 * - timing: Server-Timing header
 * - timeout: Request timeout handling
 * - dedup: Request deduplication
 * - etag: Conditional request support
 * - preflightCache: CORS preflight caching
 * - coalesce: Request batching
 *
 * Integration with Shonen-Media:
 * - Pool can be used for WebSocket connection management
 * - Cache can store media metadata and transcoding status
 * - Middleware optimizes API responses for media queries
 *
 * @example
 * ```typescript
 * import { createMemoryCache, createPool, responseCache } from "@shonen/performance";
 *
 * // Cache media metadata
 * const mediaCache = createMemoryCache<MediaMetadata>({
 *   maxSize: 10000,
 *   ttl: 3600, // 1 hour
 *   evictionPolicy: "lru",
 * });
 *
 * // Pool WebSocket connections
 * const wsPool = createPool({
 *   create: async () => new WebSocket(MEDIA_SERVER_URL),
 *   destroy: async (ws) => ws.close(),
 *   validate: async (ws) => ws.readyState === WebSocket.OPEN,
 * }, { min: 2, max: 10 });
 *
 * // Cache API responses
 * app.use("/api/media/*", responseCache({
 *   ttl: 60,
 *   staleWhileRevalidate: 300,
 *   shouldCache: (c) => !c.req.header("Authorization"),
 * }));
 * ```
 */
