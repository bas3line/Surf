/**
 * @surf/cache
 * High-performance distributed caching service using Bun's native Redis client
 *
 * Features:
 * - Cache-aside pattern with stale-while-revalidate
 * - Batch operations (mget, mset, mdel)
 * - Rate limiting (sliding window & token bucket)
 * - Session management
 * - Distributed locking
 * - Pub/Sub for distributed cache invalidation
 * - Cache warming
 * - TypeScript decorators (@Cacheable, @CacheEvict, @CachePut, @RateLimit, @WithLock)
 * - Circuit breaker for fault tolerance
 * - Compression for large values
 * - Statistics and health monitoring
 *
 * @example
 * ```typescript
 * import { getCacheService, Cacheable, cached } from '@surf/cache';
 *
 * // Singleton service
 * const cache = getCacheService();
 *
 * // Basic operations
 * await cache.set('user:123', userData, { ttl: 3600 });
 * const user = await cache.get<User>('user:123');
 *
 * // Cache-aside pattern
 * const user = await cache.getOrSet('user:123', {
 *   fetcher: () => db.users.findUnique({ where: { id: '123' } }),
 *   ttl: 3600,
 *   staleWhileRevalidate: true,
 * });
 *
 * // Rate limiting
 * const result = await cache.rateLimit('api:user:123', 100, 3600);
 * if (result.limited) {
 *   throw new Error('Rate limit exceeded');
 * }
 *
 * // Distributed locking
 * await cache.withLock('payment:123', async () => {
 *   await processPayment('123');
 * });
 *
 * // Using decorators
 * class UserService {
 *   @Cacheable({ key: 'user:{0}', ttl: 3600 })
 *   async getUser(userId: string): Promise<User> {
 *     return await db.users.findUnique({ where: { id: userId } });
 *   }
 *
 *   @CacheEvict({ key: 'user:{0}' })
 *   async updateUser(userId: string, data: UpdateUserDto): Promise<User> {
 *     return await db.users.update({ where: { id: userId }, data });
 *   }
 * }
 *
 * // Functional style
 * const cachedGetUser = cached(
 *   async (userId: string) => await db.users.findUnique({ where: { id: userId } }),
 *   { key: (userId) => `user:${userId}`, ttl: 3600 }
 * );
 * ```
 */

// Export types
export type {
  CacheConfig,
  CacheEntry,
  CacheStats,
  CacheSetOptions,
  CacheGetOptions,
  CacheDeleteOptions,
  CacheAsideOptions,
  BatchGetResult,
  BatchSetItem,
  CacheEventType,
  CacheEvent,
  CacheKeyGenerator,
  RateLimitResult,
  SessionData,
  LockResult,
  WarmingConfig,
  CircuitState,
  CircuitBreakerConfig,
  CacheableOptions,
  CacheEvictOptions,
} from "./types";

// Export client
export {
  CacheClient,
  getDefaultClient,
  createClient,
} from "./client";

// Export cache service
export {
  CacheService,
  getCacheService,
  createCacheService,
  cache,
} from "./cache-service";

// Export decorators
export {
  Cacheable,
  CacheEvict,
  CachePut,
  Cached,
  RateLimit,
  WithLock,
  cached,
  memoize,
} from "./decorators";
