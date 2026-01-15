/**
 * Performance Middleware
 * Hono middleware for request/response optimization
 */

import type { Context, MiddlewareHandler, Env } from "hono";
import { MemoryCache } from "./cache.js";

/**
 * Response caching middleware options
 */
export interface ResponseCacheOptions {
  /** Cache TTL in seconds */
  ttl?: number;
  /** Generate cache key from request */
  keyGenerator?: (c: Context) => string;
  /** Should cache this request */
  shouldCache?: (c: Context) => boolean;
  /** Vary headers */
  vary?: string[];
  /** Stale-while-revalidate time in seconds */
  staleWhileRevalidate?: number;
  /** Maximum entries in cache */
  maxSize?: number;
}

/**
 * Cached response entry
 */
interface CachedResponse {
  body: string;
  headers: Record<string, string>;
  status: number;
  cachedAt: number;
}

const responseCacheStore = new MemoryCache<CachedResponse>();

/**
 * Response caching middleware
 */
export function responseCache<E extends Env = Env>(
  options: ResponseCacheOptions = {}
): MiddlewareHandler<E> {
  const {
    ttl = 60,
    keyGenerator = defaultKeyGenerator,
    shouldCache = () => true,
    vary = [],
    staleWhileRevalidate = 0,
  } = options;

  return async (c, next) => {
    // Only cache GET requests
    if (c.req.method !== "GET") {
      return next();
    }

    // Check if should cache
    if (!shouldCache(c)) {
      return next();
    }

    const cacheKey = keyGenerator(c);

    // Check cache
    const cached = responseCacheStore.get(cacheKey);
    if (cached) {
      const age = Math.floor((Date.now() - cached.cachedAt) / 1000);

      // Return cached response
      const response = new Response(cached.body, {
        status: cached.status,
        headers: {
          ...cached.headers,
          "X-Cache": "HIT",
          Age: String(age),
          "Cache-Control": `max-age=${Math.max(0, ttl - age)}, public`,
        },
      });

      // Check if stale and needs revalidation
      if (staleWhileRevalidate > 0 && age > ttl && age <= ttl + staleWhileRevalidate) {
        // Return stale response but revalidate in background
        setTimeout(() => revalidate(c, cacheKey, next, ttl), 0);
        c.header("X-Cache-Status", "STALE");
      }

      return response;
    }

    // Execute handler and cache response
    await next();

    // Only cache successful responses
    if (c.res.status >= 200 && c.res.status < 300) {
      const body = await c.res.clone().text();
      const headers: Record<string, string> = {};

      c.res.headers.forEach((value, key) => {
        headers[key] = value;
      });

      responseCacheStore.set(cacheKey, {
        body,
        headers,
        status: c.res.status,
        cachedAt: Date.now(),
      }, ttl);

      // Add cache headers
      c.header("X-Cache", "MISS");
      c.header("Cache-Control", `max-age=${ttl}, public`);

      if (vary.length > 0) {
        c.header("Vary", vary.join(", "));
      }
    }
  };
}

/**
 * Revalidate cache entry
 */
async function revalidate(
  c: Context,
  _cacheKey: string,
  _next: () => Promise<void>,
  _ttl: number
): Promise<void> {
  try {
    // This is a background revalidation
    // In production, you might want to make a new request
    console.log(`Revalidating cache for ${c.req.url}`);
  } catch (error) {
    console.error("Cache revalidation failed:", error);
  }
}

/**
 * Default cache key generator
 */
function defaultKeyGenerator(c: Context): string {
  return `response:${c.req.method}:${c.req.url}`;
}

/**
 * Compression middleware options
 */
export interface CompressionOptions {
  /** Minimum size to compress (bytes) */
  threshold?: number;
  /** Content types to compress */
  contentTypes?: string[];
}

/**
 * Response timing middleware
 */
export function timing<E extends Env = Env>(): MiddlewareHandler<E> {
  return async (c, next) => {
    const start = performance.now();

    await next();

    const duration = performance.now() - start;

    // Add Server-Timing header
    c.header("Server-Timing", `total;dur=${duration.toFixed(2)}`);
    c.header("X-Response-Time", `${duration.toFixed(2)}ms`);
  };
}

/**
 * Request timeout middleware
 */
export function timeout<E extends Env = Env>(ms: number): MiddlewareHandler<E> {
  return async (c, next) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ms);

    try {
      // Store abort signal in context for handlers to use
      c.set("abortSignal" as never, controller.signal as never);

      await Promise.race([
        next(),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener("abort", () => {
            reject(new Error("Request timeout"));
          });
        }),
      ]);
    } catch (error) {
      if ((error as Error).message === "Request timeout") {
        return c.json(
          { error: { code: "TIMEOUT", message: "Request timed out", status: 408 } },
          408
        );
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  };
}

/**
 * Request deduplication middleware
 * Prevents duplicate concurrent requests
 */
export function dedup<E extends Env = Env>(
  options: {
    keyGenerator?: (c: Context) => string;
    ttl?: number;
  } = {}
): MiddlewareHandler<E> {
  const inflightRequests = new Map<string, Promise<Response>>();
  const keyGenerator = options.keyGenerator ?? defaultKeyGenerator;

  return async (c, next) => {
    // Only deduplicate GET requests
    if (c.req.method !== "GET") {
      return next();
    }

    const key = keyGenerator(c);

    // Check if request is in flight
    const inflight = inflightRequests.get(key);
    if (inflight) {
      c.header("X-Deduplicated", "true");
      return inflight.then((res) => res.clone());
    }

    // Execute request and store promise
    const responsePromise = (async () => {
      await next();
      return c.res.clone();
    })();

    inflightRequests.set(key, responsePromise);

    try {
      const response = await responsePromise;
      return response;
    } finally {
      // Remove after short delay to catch quick subsequent requests
      setTimeout(() => {
        inflightRequests.delete(key);
      }, options.ttl ?? 100);
    }
  };
}

/**
 * ETag middleware for conditional requests
 */
export function etag<E extends Env = Env>(): MiddlewareHandler<E> {
  return async (c, next) => {
    await next();

    // Only for successful GET responses
    if (c.req.method !== "GET" || c.res.status !== 200) {
      return;
    }

    // Generate ETag from response body
    const body = await c.res.clone().text();
    const hash = simpleHash(body);
    const etagValue = `"${hash}"`;

    // Check If-None-Match header
    const ifNoneMatch = c.req.header("If-None-Match");
    if (ifNoneMatch === etagValue) {
      return new Response(null, {
        status: 304,
        headers: { ETag: etagValue },
      });
    }

    // Add ETag header
    c.header("ETag", etagValue);
  };
}

/**
 * Simple hash function
 */
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

/**
 * Preflight caching middleware for CORS
 */
export function preflightCache<E extends Env = Env>(
  maxAge = 86400
): MiddlewareHandler<E> {
  return async (c, next) => {
    if (c.req.method === "OPTIONS") {
      c.header("Access-Control-Max-Age", String(maxAge));
    }
    await next();
  };
}

/**
 * Request coalescing - combine multiple identical requests
 */
export function coalesce<E extends Env = Env>(
  options: {
    windowMs?: number;
    maxBatch?: number;
    keyGenerator?: (c: Context) => string;
  } = {}
): MiddlewareHandler<E> {
  const { windowMs = 10, maxBatch = 100, keyGenerator = defaultKeyGenerator } = options;
  const batches = new Map<string, {
    contexts: Context[];
    timeout: NodeJS.Timeout;
    resolve: (response: Response) => void;
    reject: (error: Error) => void;
  }[]>();

  return async (c, next) => {
    const key = keyGenerator(c);

    return new Promise<Response>((resolve, reject) => {
      let batch = batches.get(key);

      if (!batch) {
        batch = [];
        batches.set(key, batch);
      }

      const entry = {
        contexts: [c],
        timeout: setTimeout(async () => {
          // Execute for all waiting requests
          try {
            await next();
            const response = c.res.clone();

            // Resolve all waiting
            for (const item of batch ?? []) {
              item.resolve(response.clone());
            }
          } catch (error) {
            for (const item of batch ?? []) {
              item.reject(error as Error);
            }
          } finally {
            batches.delete(key);
          }
        }, windowMs),
        resolve,
        reject,
      };

      if (batch.length < maxBatch) {
        batch.push(entry);
      } else {
        // Batch full, execute immediately
        clearTimeout(entry.timeout);
        next().then(() => resolve(c.res)).catch(reject);
      }
    });
  };
}

/**
 * Clear response cache
 */
export function clearResponseCache(pattern?: RegExp): void {
  if (pattern) {
    responseCacheStore.deletePattern(pattern);
  } else {
    responseCacheStore.clear();
  }
}

/**
 * Get response cache stats
 */
export function getResponseCacheStats() {
  return responseCacheStore.getStats();
}
