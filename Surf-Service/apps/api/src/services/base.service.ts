/**
 * Base Service Class
 * Provides common functionality for all services with full package integration
 *
 * Integrates:
 * - @surf/cache: Redis caching with decorators
 * - @surf/nats: Event publishing/subscribing
 * - @surf/circuit-breaker: Fault tolerance for external calls
 * - @surf/feature-flags: Feature gating
 */

import { db } from "@surf/db";

// Package imports
import { getCacheService, type CacheService } from "@surf/cache";
import { getNatsClient, createPublisher, type EventPublisher, type NatsClient, SUBJECTS } from "@surf/nats";
import {
  CircuitBreaker,
  CircuitBreakerRegistry,
  apiCircuitConfig,
  thirdPartyCircuitConfig,
  type CircuitBreakerConfig,
} from "@surf/circuit-breaker";
import { getFeatureFlagClient, type FeatureFlagClient, FLAGS } from "@surf/feature-flags";

/**
 * Result type for service operations
 */
export type ServiceResult<T, E = Error> =
  | { success: true; data: T }
  | { success: false; error: E };

/**
 * Service error with code
 */
export class ServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number = 400,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "ServiceError";
  }

  static notFound(resource: string, id?: string): ServiceError {
    return new ServiceError(
      id ? `${resource} '${id}' not found` : `${resource} not found`,
      "NOT_FOUND",
      404
    );
  }

  static unauthorized(message = "Unauthorized"): ServiceError {
    return new ServiceError(message, "UNAUTHORIZED", 401);
  }

  static forbidden(message = "Forbidden"): ServiceError {
    return new ServiceError(message, "FORBIDDEN", 403);
  }

  static badRequest(message: string, details?: unknown): ServiceError {
    return new ServiceError(message, "BAD_REQUEST", 400, details);
  }

  static conflict(message: string): ServiceError {
    return new ServiceError(message, "CONFLICT", 409);
  }

  static internal(message = "Internal server error"): ServiceError {
    return new ServiceError(message, "INTERNAL_ERROR", 500);
  }
}

// ============ Service Infrastructure ============

/**
 * Singleton infrastructure instances
 * Lazily initialized when first service requests them
 */
let _cacheService: CacheService | null = null;
let _natsClient: NatsClient | null = null;
let _eventPublisher: EventPublisher | null = null;
let _featureFlags: FeatureFlagClient | null = null;
let _circuitRegistry: CircuitBreakerRegistry | null = null;

/**
 * Get or initialize cache service
 */
export function getCache(): CacheService {
  if (!_cacheService) {
    _cacheService = getCacheService();
  }
  return _cacheService;
}

/**
 * Get or initialize NATS client
 */
export function getNats(): NatsClient {
  if (!_natsClient) {
    _natsClient = getNatsClient();
  }
  return _natsClient;
}

/**
 * Get or initialize event publisher
 */
export function getPublisher(): EventPublisher {
  if (!_eventPublisher) {
    _eventPublisher = createPublisher(getNats(), "shonen-service");
  }
  return _eventPublisher;
}

/**
 * Get or initialize feature flag client
 */
export function getFlags(): FeatureFlagClient {
  if (!_featureFlags) {
    _featureFlags = getFeatureFlagClient();
  }
  return _featureFlags;
}

/**
 * Get or initialize circuit breaker registry
 */
export function getCircuitRegistry(): CircuitBreakerRegistry {
  if (!_circuitRegistry) {
    _circuitRegistry = new CircuitBreakerRegistry();
  }
  return _circuitRegistry;
}

/**
 * Initialize all services (call at app startup)
 */
export async function initializeServices(): Promise<void> {
  // Initialize cache
  await getCache().healthCheck?.().catch(() => console.warn("[Services] Cache not available"));

  // Initialize NATS - always connect (defaults to localhost:4222)
  const natsUrl = process.env.NATS_URL || "nats://localhost:4222";
  const natsUser = process.env.NATS_USER;
  const natsPassword = process.env.NATS_PASSWORD;
  
  try {
    await getNats().connect({
      servers: natsUrl,
      name: "shonen-service",
      // Support both URL-embedded credentials and separate env vars
      user: natsUser,
      pass: natsPassword,
      reconnect: true,
      maxReconnectAttempts: 10,
      reconnectTimeWait: 2000,
      timeout: 5000, // 5 second timeout for faster failure detection
    });
    console.log("[Services] NATS connected to", natsUrl);
  } catch (error) {
    console.warn("[Services] NATS connection failed:", error instanceof Error ? error.message : error);
    console.warn("[Services] Events will be disabled until NATS is available");
  }
}

/**
 * Gracefully shutdown all services
 */
export async function shutdownServices(): Promise<void> {
  const shutdowns: Promise<void>[] = [];

  if (_natsClient) {
    shutdowns.push(_natsClient.disconnect().catch(console.error));
  }

  if (_circuitRegistry) {
    _circuitRegistry.destroyAll();
  }

  await Promise.all(shutdowns);

  _cacheService = null;
  _natsClient = null;
  _eventPublisher = null;
  _featureFlags = null;
  _circuitRegistry = null;
}

// Re-export useful constants
export { SUBJECTS, FLAGS };

/**
 * Base service class that all services should extend
 */
export abstract class BaseService {
  protected readonly db = db;

  // Lazy-loaded infrastructure
  protected get cache(): CacheService {
    return getCache();
  }

  protected get nats(): NatsClient {
    return getNats();
  }

  protected get publisher(): EventPublisher {
    return getPublisher();
  }

  protected get flags(): FeatureFlagClient {
    return getFlags();
  }

  protected get circuits(): CircuitBreakerRegistry {
    return getCircuitRegistry();
  }

  /**
   * Execute operations within a transaction
   * @param fn - Function to execute within transaction
   * @returns Result of the transaction
   */
  protected async withTransaction<T>(
    fn: (tx: Parameters<typeof db.transaction>[0] extends (tx: infer TX) => unknown ? TX : never) => Promise<T>
  ): Promise<T> {
    return this.db.transaction(fn);
  }

  /**
   * Execute operation and wrap result
   * @param fn - Async function to execute
   * @returns ServiceResult with success or error
   */
  protected async execute<T>(
    fn: () => Promise<T>
  ): Promise<ServiceResult<T, ServiceError>> {
    try {
      const data = await fn();
      return { success: true, data };
    } catch (error) {
      if (error instanceof ServiceError) {
        return { success: false, error };
      }
      const err = error instanceof Error ? error : new Error(String(error));
      return {
        success: false,
        error: new ServiceError(err.message, "INTERNAL_ERROR", 500),
      };
    }
  }

  /**
   * Create a success result
   */
  protected success<T>(data: T): ServiceResult<T, ServiceError> {
    return { success: true, data };
  }

  /**
   * Create a failure result
   */
  protected failure<T>(error: ServiceError): ServiceResult<T, ServiceError> {
    return { success: false, error };
  }

  /**
   * Assert a condition or throw ServiceError
   */
  protected assert(
    condition: boolean,
    error: ServiceError
  ): asserts condition {
    if (!condition) {
      throw error;
    }
  }

  /**
   * Assert entity exists or throw not found error
   */
  protected assertExists<T>(
    entity: T | null | undefined,
    resourceName: string,
    id?: string
  ): asserts entity is T {
    if (!entity) {
      throw ServiceError.notFound(resourceName, id);
    }
  }

  /**
   * Check if a feature flag is enabled
   */
  protected async isFeatureEnabled(flagKey: string, context?: { userId?: string; email?: string }): Promise<boolean> {
    return this.flags.isEnabled(flagKey, context);
  }

  /**
   * Create or get a circuit breaker for external calls
   */
  protected getCircuitBreaker<T>(
    name: string,
    fn: () => Promise<T>,
    config: CircuitBreakerConfig = apiCircuitConfig
  ): CircuitBreaker<T> {
    let breaker = this.circuits.get<T>(name);
    if (!breaker) {
      breaker = this.circuits.register(name, fn, config);
    }
    return breaker;
  }

  /**
   * Execute a function with circuit breaker protection
   */
  protected async withCircuitBreaker<T>(
    name: string,
    fn: () => Promise<T>,
    config: CircuitBreakerConfig = apiCircuitConfig
  ): Promise<T> {
    const breaker = this.getCircuitBreaker(name, fn, config);
    return breaker.execute();
  }
}

/**
 * Service with event publishing capabilities
 * Connected to NATS for distributed messaging
 */
export abstract class EventAwareService extends BaseService {
  /**
   * Emit a typed event via NATS
   * @param subject - NATS subject (use SUBJECTS constant)
   * @param payload - Event payload
   * @param options - Publish options
   */
  protected async emit(
    subject: string,
    payload: unknown,
    options?: { correlationId?: string; userId?: string }
  ): Promise<void> {
    try {
      await this.nats.publish(subject, JSON.stringify({
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        source: "shonen-service",
        correlationId: options?.correlationId,
        userId: options?.userId,
        payload,
      }));
    } catch (error) {
      console.error(`[Event] Failed to emit ${subject}:`, error);
      // Don't throw - events should not break business logic
    }
  }

  /**
   * Emit using the typed publisher (preferred)
   */
  protected get events(): EventPublisher {
    return this.publisher;
  }
}

/**
 * Service with caching capabilities
 * Connected to Redis for distributed caching
 */
export abstract class CachedService extends BaseService {
  /**
   * Get from cache or execute function (cache-aside pattern)
   * @param key - Cache key
   * @param fn - Function to execute if not cached
   * @param ttl - Time to live in seconds (default: 300)
   */
  protected async cached<T>(
    key: string,
    fn: () => Promise<T>,
    ttl = 300
  ): Promise<T> {
    try {
      return await this.cache.getOrSet(key, {
        fetcher: fn,
        ttl,
        staleWhileRevalidate: true,
      });
    } catch (error) {
      // Fallback to direct execution if cache fails
      console.warn(`[Cache] Cache operation failed for ${key}, executing directly:`, error);
      return fn();
    }
  }

  /**
   * Get value from cache only
   */
  protected async getFromCache<T>(key: string): Promise<T | null> {
    try {
      return await this.cache.get<T>(key);
    } catch {
      return null;
    }
  }

  /**
   * Set value in cache
   */
  protected async setCache<T>(key: string, value: T, ttl = 300): Promise<void> {
    try {
      await this.cache.set(key, value, { ttl });
    } catch (error) {
      console.warn(`[Cache] Failed to set ${key}:`, error);
    }
  }

  /**
   * Invalidate cache keys
   */
  protected async invalidate(...keys: string[]): Promise<void> {
    try {
      await this.cache.mdel(keys);
    } catch (error) {
      console.warn(`[Cache] Failed to invalidate keys:`, error);
    }
  }

  /**
   * Invalidate cache by pattern
   */
  protected async invalidatePattern(pattern: string): Promise<void> {
    try {
      await this.cache.deletePattern(pattern);
    } catch (error) {
      console.warn(`[Cache] Failed to invalidate pattern ${pattern}:`, error);
    }
  }
}

/**
 * Full-featured service base with events, caching, and circuit breakers
 * Use this for services that need all infrastructure capabilities
 */
export abstract class FullService extends BaseService {
  // ============ Event Methods ============

  /**
   * Emit a typed event via NATS
   */
  protected async emit(
    subject: string,
    payload: unknown,
    options?: { correlationId?: string; userId?: string }
  ): Promise<void> {
    try {
      await this.nats.publish(subject, JSON.stringify({
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        source: "shonen-service",
        correlationId: options?.correlationId,
        userId: options?.userId,
        payload,
      }));
    } catch (error) {
      console.error(`[Event] Failed to emit ${subject}:`, error);
    }
  }

  /**
   * Get typed event publisher
   */
  protected get events(): EventPublisher {
    return this.publisher;
  }

  // ============ Cache Methods ============

  /**
   * Get from cache or execute function
   */
  protected async cached<T>(
    key: string,
    fn: () => Promise<T>,
    ttl = 300
  ): Promise<T> {
    try {
      return await this.cache.getOrSet(key, {
        fetcher: fn,
        ttl,
        staleWhileRevalidate: true,
      });
    } catch {
      return fn();
    }
  }

  /**
   * Get value from cache only
   */
  protected async getFromCache<T>(key: string): Promise<T | null> {
    try {
      return await this.cache.get<T>(key);
    } catch {
      return null;
    }
  }

  /**
   * Set value in cache
   */
  protected async setCache<T>(key: string, value: T, ttl = 300): Promise<void> {
    try {
      await this.cache.set(key, value, { ttl });
    } catch (error) {
      console.warn(`[Cache] Failed to set ${key}:`, error);
    }
  }

  /**
   * Invalidate cache keys
   */
  protected async invalidate(...keys: string[]): Promise<void> {
    try {
      await this.cache.mdel(keys);
    } catch (error) {
      console.warn(`[Cache] Failed to invalidate keys:`, error);
    }
  }

  /**
   * Invalidate cache by pattern
   */
  protected async invalidatePattern(pattern: string): Promise<void> {
    try {
      await this.cache.deletePattern(pattern);
    } catch (error) {
      console.warn(`[Cache] Failed to invalidate pattern ${pattern}:`, error);
    }
  }

  // ============ External Call Protection ============

  /**
   * Execute an external API call with circuit breaker protection
   */
  protected async callExternal<T>(
    serviceName: string,
    fn: () => Promise<T>
  ): Promise<T> {
    return this.withCircuitBreaker(`external:${serviceName}`, fn, thirdPartyCircuitConfig);
  }
}
