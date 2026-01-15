/**
 * @surf/cache - Caching Decorators
 * TypeScript decorators for declarative caching
 */

import { getCacheService } from "./cache-service";
import type { CacheableOptions, CacheEvictOptions } from "./types";

/**
 * Generate cache key from method arguments
 */
function generateKey(
  target: object,
  propertyKey: string,
  args: unknown[],
  customKey?: string | ((...args: unknown[]) => string)
): string {
  if (typeof customKey === "function") {
    return customKey(...args);
  }

  if (typeof customKey === "string") {
    // Replace placeholders like {0}, {1} with actual args
    return customKey.replace(/\{(\d+)\}/g, (_, index) => {
      const arg = args[parseInt(index, 10)];
      return arg !== undefined ? String(arg) : "";
    });
  }

  // Default key generation
  const className = target.constructor.name;
  const argsHash = args.length > 0 ? `:${JSON.stringify(args)}` : "";
  return `${className}:${propertyKey}${argsHash}`;
}

/**
 * @Cacheable decorator
 * Caches the return value of the decorated method
 *
 * @example
 * class UserService {
 *   @Cacheable({ key: 'user:{0}', ttl: 3600 })
 *   async getUser(userId: string): Promise<User> {
 *     return await db.users.findUnique({ where: { id: userId } });
 *   }
 * }
 */
export function Cacheable(options: CacheableOptions = {}) {
  return function (
    target: object,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: unknown[]) {
      const cache = getCacheService();

      // Check condition
      if (options.condition && !options.condition(...args)) {
        return originalMethod.apply(this, args);
      }

      // Generate cache key
      const key = generateKey(target, propertyKey, args, options.key);

      // Try to get from cache
      const cached = await cache.get(key);
      if (cached !== null) {
        return cached;
      }

      // Execute original method
      const result = await originalMethod.apply(this, args);

      // Check unless condition
      if (options.unless && options.unless(result)) {
        return result;
      }

      // Cache the result
      await cache.set(key, result, {
        ttl: options.ttl,
        tags: options.tags,
      });

      return result;
    };

    return descriptor;
  };
}

/**
 * @CacheEvict decorator
 * Evicts cache entries when the decorated method is called
 *
 * @example
 * class UserService {
 *   @CacheEvict({ key: 'user:{0}' })
 *   async updateUser(userId: string, data: UpdateUserDto): Promise<User> {
 *     return await db.users.update({ where: { id: userId }, data });
 *   }
 *
 *   @CacheEvict({ pattern: 'user:*', allEntries: true })
 *   async clearAllUserCache(): Promise<void> {
 *     // Method that clears all user cache
 *   }
 * }
 */
export function CacheEvict(options: CacheEvictOptions = {}) {
  return function (
    target: object,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: unknown[]) {
      const cache = getCacheService();

      // Evict before invocation if specified
      if (options.beforeInvocation) {
        await evictCache(cache, target, propertyKey, args, options);
      }

      // Execute original method
      const result = await originalMethod.apply(this, args);

      // Evict after invocation (default)
      if (!options.beforeInvocation) {
        await evictCache(cache, target, propertyKey, args, options);
      }

      return result;
    };

    return descriptor;
  };
}

async function evictCache(
  cache: ReturnType<typeof getCacheService>,
  target: object,
  propertyKey: string,
  args: unknown[],
  options: CacheEvictOptions
): Promise<void> {
  // Evict by key(s)
  if (options.key) {
    const keys = Array.isArray(options.key) ? options.key : [options.key];
    for (const keyTemplate of keys) {
      const key = generateKey(target, propertyKey, args, keyTemplate);
      await cache.delete(key);
    }
  }

  // Evict by pattern(s)
  if (options.pattern) {
    const patterns = Array.isArray(options.pattern)
      ? options.pattern
      : [options.pattern];
    for (const pattern of patterns) {
      await cache.deletePattern(pattern);
    }
  }

  // Evict by tag(s)
  if (options.tags) {
    for (const tag of options.tags) {
      await cache.deleteByTag(tag);
    }
  }

  // Evict all entries with the class prefix
  if (options.allEntries) {
    const className = target.constructor.name;
    await cache.deletePattern(`${className}:*`);
  }
}

/**
 * @CachePut decorator
 * Always executes the method and updates the cache
 *
 * @example
 * class UserService {
 *   @CachePut({ key: 'user:{0}' })
 *   async updateUser(userId: string, data: UpdateUserDto): Promise<User> {
 *     const user = await db.users.update({ where: { id: userId }, data });
 *     return user; // Result is cached
 *   }
 * }
 */
export function CachePut(options: CacheableOptions = {}) {
  return function (
    target: object,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: unknown[]) {
      const cache = getCacheService();

      // Always execute the method
      const result = await originalMethod.apply(this, args);

      // Check condition and unless
      if (options.condition && !options.condition(...args)) {
        return result;
      }
      if (options.unless && options.unless(result)) {
        return result;
      }

      // Generate cache key and update cache
      const key = generateKey(target, propertyKey, args, options.key);
      await cache.set(key, result, {
        ttl: options.ttl,
        tags: options.tags,
      });

      return result;
    };

    return descriptor;
  };
}

/**
 * @Cached class decorator
 * Applies default caching options to all methods marked with @Cacheable
 *
 * @example
 * @Cached({ ttl: 3600, tags: ['users'] })
 * class UserService {
 *   @Cacheable()
 *   async getUser(userId: string): Promise<User> { ... }
 * }
 */
export function Cached(defaultOptions: CacheableOptions = {}) {
  return function <T extends new (...args: unknown[]) => object>(
    constructor: T
  ) {
    // Store default options on the class prototype
    (constructor.prototype as { __cacheDefaults?: CacheableOptions }).__cacheDefaults = defaultOptions;
    return constructor;
  };
}

/**
 * @RateLimit decorator
 * Rate limits the decorated method
 *
 * @example
 * class ApiController {
 *   @RateLimit({ limit: 100, window: 3600, keyGenerator: (req) => req.ip })
 *   async handleRequest(req: Request): Promise<Response> { ... }
 * }
 */
export function RateLimit(options: {
  limit: number;
  window: number;
  keyGenerator?: (...args: unknown[]) => string;
  onLimited?: () => unknown;
}) {
  return function (
    target: object,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: unknown[]) {
      const cache = getCacheService();

      // Generate rate limit key
      const key = options.keyGenerator
        ? options.keyGenerator(...args)
        : `${target.constructor.name}:${propertyKey}`;

      // Check rate limit
      const result = await cache.rateLimit(key, options.limit, options.window);

      if (result.limited) {
        if (options.onLimited) {
          return options.onLimited();
        }
        throw new Error(
          `Rate limit exceeded. Try again in ${Math.ceil((result.resetAt - Date.now()) / 1000)} seconds.`
        );
      }

      return originalMethod.apply(this, args);
    };

    return descriptor;
  };
}

/**
 * @WithLock decorator
 * Executes the method with a distributed lock
 *
 * @example
 * class PaymentService {
 *   @WithLock({ resource: 'payment:{0}', ttl: 30 })
 *   async processPayment(paymentId: string): Promise<void> {
 *     // Only one instance can process this payment at a time
 *   }
 * }
 */
export function WithLock(options: {
  resource: string | ((...args: unknown[]) => string);
  ttl?: number;
  retryCount?: number;
  retryDelay?: number;
  onLockFailed?: () => unknown;
}) {
  return function (
    target: object,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: unknown[]) {
      const cache = getCacheService();

      // Generate resource key
      const resource =
        typeof options.resource === "function"
          ? options.resource(...args)
          : options.resource.replace(/\{(\d+)\}/g, (_, index) => {
              const arg = args[parseInt(index, 10)];
              return arg !== undefined ? String(arg) : "";
            });

      // Execute with lock
      const result = await cache.withLock(
        resource,
        () => originalMethod.apply(this, args),
        {
          ttlSeconds: options.ttl,
          retryCount: options.retryCount,
          retryDelay: options.retryDelay,
        }
      );

      if (result === null && options.onLockFailed) {
        return options.onLockFailed();
      }

      return result;
    };

    return descriptor;
  };
}

/**
 * Helper function to wrap an async function with caching
 * (Alternative to decorators for functional style)
 *
 * @example
 * const cachedGetUser = cached(
 *   async (userId: string) => await db.users.findUnique({ where: { id: userId } }),
 *   { key: (userId) => `user:${userId}`, ttl: 3600 }
 * );
 */
export function cached<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
  options: {
    key: (...args: TArgs) => string;
    ttl?: number;
    tags?: string[];
    condition?: (...args: TArgs) => boolean;
  }
): (...args: TArgs) => Promise<TResult> {
  return async (...args: TArgs): Promise<TResult> => {
    const cache = getCacheService();

    // Check condition
    if (options.condition && !options.condition(...args)) {
      return fn(...args);
    }

    // Generate cache key
    const key = options.key(...args);

    // Try to get from cache
    const cachedResult = await cache.get<TResult>(key);
    if (cachedResult !== null) {
      return cachedResult;
    }

    // Execute function
    const result = await fn(...args);

    // Cache the result
    await cache.set(key, result, {
      ttl: options.ttl,
      tags: options.tags,
    });

    return result;
  };
}

/**
 * Helper function to wrap an async function with memoization
 * (In-memory memoization with optional cache backing)
 *
 * @example
 * const memoizedExpensiveCalculation = memoize(
 *   async (input: string) => await expensiveCalculation(input),
 *   { maxAge: 60000 }
 * );
 */
export function memoize<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
  options: {
    maxAge?: number; // Max age in milliseconds
    maxSize?: number; // Max cache size
    keyGenerator?: (...args: TArgs) => string;
  } = {}
): (...args: TArgs) => Promise<TResult> {
  const cache = new Map<string, { value: TResult; timestamp: number }>();
  const maxAge = options.maxAge ?? 60000;
  const maxSize = options.maxSize ?? 100;

  return async (...args: TArgs): Promise<TResult> => {
    const key = options.keyGenerator
      ? options.keyGenerator(...args)
      : JSON.stringify(args);

    const cached = cache.get(key);
    if (cached && Date.now() - cached.timestamp < maxAge) {
      return cached.value;
    }

    const result = await fn(...args);

    // Evict oldest if at max size
    if (cache.size >= maxSize) {
      const firstKey = cache.keys().next().value;
      if (firstKey) cache.delete(firstKey);
    }

    cache.set(key, { value: result, timestamp: Date.now() });
    return result;
  };
}
