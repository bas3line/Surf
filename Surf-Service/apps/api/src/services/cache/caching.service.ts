/**
 * Caching Service
 * Application-level caching service using @surf/cache
 *
 * Provides domain-specific caching operations for the Surf API
 */

import {
  getCacheService,
  createCacheService,
  type CacheConfig,
  type CacheStats,
  type RateLimitResult,
  type LockResult,
} from "@surf/cache";
import { env } from "@/config/env";

// Build Redis URL from environment variables
function buildRedisUrl(): string {
  const { REDIS_HOST, REDIS_PORT, REDIS_USERNAME, REDIS_PASSWORD } = env;

  if (REDIS_USERNAME && REDIS_PASSWORD) {
    return `redis://${REDIS_USERNAME}:${REDIS_PASSWORD}@${REDIS_HOST}:${REDIS_PORT}`;
  }
  if (REDIS_PASSWORD) {
    return `redis://:${REDIS_PASSWORD}@${REDIS_HOST}:${REDIS_PORT}`;
  }
  return `redis://${REDIS_HOST}:${REDIS_PORT}`;
}

// Cache configuration
const cacheConfig: CacheConfig = {
  url: buildRedisUrl(),
  defaultTtl: 300, // 5 minutes
  keyPrefix: "surf:",
  enableAutoPipelining: true,
  connectionTimeout: 10000,
  idleTimeout: 30000,
  maxRetries: 10,
  enableOfflineQueue: true,
  enableStats: true,
  enablePubSub: false,
  compressionThreshold: 1024,
};

/**
 * Application-specific caching service
 * Extends the base cache service with domain-specific methods
 */
export class CachingService {
  private static instance: CachingService;
  private cache = getCacheService(cacheConfig);

  private constructor() {
    // Initialize connection
    this.cache.connect().catch((err: Error) => {
      console.error("[CachingService] Failed to connect:", err);
    });
  }

  static getInstance(): CachingService {
    if (!CachingService.instance) {
      CachingService.instance = new CachingService();
    }
    return CachingService.instance;
  }

  // ============================================
  // Core Cache Operations
  // ============================================

  /**
   * Get a value from cache
   */
  async get<T>(key: string): Promise<T | null> {
    return this.cache.get<T>(key);
  }

  /**
   * Set a value in cache
   */
  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<boolean> {
    return this.cache.set(key, value, { ttl: ttlSeconds });
  }

  /**
   * Delete a key from cache
   */
  async del(key: string): Promise<boolean> {
    return this.cache.delete(key);
  }

  /**
   * Delete keys matching a pattern
   */
  async delPattern(pattern: string): Promise<number> {
    return this.cache.deletePattern(pattern);
  }

  /**
   * Check if a key exists
   */
  async exists(key: string): Promise<boolean> {
    return this.cache.exists(key);
  }

  /**
   * Get or set a value (cache-aside pattern)
   */
  async getOrSet<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlSeconds?: number
  ): Promise<T> {
    return this.cache.getOrSet(key, {
      fetcher,
      ttl: ttlSeconds,
      staleWhileRevalidate: true,
      staleGracePeriod: 60,
    });
  }

  // ============================================
  // User Cache Operations
  // ============================================

  getUserProfileKey(userId: string): string {
    return this.cache.getUserProfileKey(userId);
  }

  getUserCallsKey(userId: string): string {
    return this.cache.getUserCallsKey(userId);
  }

  getUserContactsKey(userId: string): string {
    return this.cache.getUserContactsKey(userId);
  }

  getUserNotificationsKey(userId: string): string {
    return this.cache.getUserNotificationsKey(userId);
  }

  getUserSettingsKey(userId: string): string {
    return this.cache.getUserSettingsKey(userId);
  }

  /**
   * Get user profile from cache or fetch
   */
  async getUserProfile<T>(
    userId: string,
    fetcher: () => Promise<T>
  ): Promise<T> {
    return this.getOrSet(this.getUserProfileKey(userId), fetcher, 600);
  }

  /**
   * Get user calls from cache or fetch
   */
  async getUserCalls<T>(
    userId: string,
    fetcher: () => Promise<T>
  ): Promise<T> {
    return this.getOrSet(this.getUserCallsKey(userId), fetcher, 120);
  }

  /**
   * Get user contacts from cache or fetch
   */
  async getUserContacts<T>(
    userId: string,
    fetcher: () => Promise<T>
  ): Promise<T> {
    return this.getOrSet(this.getUserContactsKey(userId), fetcher, 600);
  }

  /**
   * Get user notifications from cache or fetch
   */
  async getUserNotifications<T>(
    userId: string,
    fetcher: () => Promise<T>
  ): Promise<T> {
    return this.getOrSet(this.getUserNotificationsKey(userId), fetcher, 60);
  }

  /**
   * Invalidate all cache for a user
   */
  async invalidateUserCache(userId: string): Promise<void> {
    await this.cache.invalidateUserCache(userId);
  }

  // ============================================
  // Call/Room Cache Operations
  // ============================================

  getCallKey(callId: string): string {
    return this.cache.getCallKey(callId);
  }

  getRoomKey(roomId: string): string {
    return this.cache.getRoomKey(roomId);
  }

  /**
   * Get call data from cache or fetch
   */
  async getCall<T>(callId: string, fetcher: () => Promise<T>): Promise<T> {
    return this.getOrSet(this.getCallKey(callId), fetcher, 300);
  }

  /**
   * Get room data from cache or fetch
   */
  async getRoom<T>(roomId: string, fetcher: () => Promise<T>): Promise<T> {
    return this.getOrSet(this.getRoomKey(roomId), fetcher, 300);
  }

  /**
   * Invalidate call cache
   */
  async invalidateCall(callId: string): Promise<void> {
    await this.del(this.getCallKey(callId));
  }

  /**
   * Invalidate room cache
   */
  async invalidateRoom(roomId: string): Promise<void> {
    await this.del(this.getRoomKey(roomId));
  }

  // ============================================
  // Team Cache Operations
  // ============================================

  getTeamKey(teamId: string): string {
    return `team:${teamId}`;
  }

  getTeamMembersKey(teamId: string): string {
    return `team:members:${teamId}`;
  }

  /**
   * Get team data from cache or fetch
   */
  async getTeam<T>(teamId: string, fetcher: () => Promise<T>): Promise<T> {
    return this.getOrSet(this.getTeamKey(teamId), fetcher, 600);
  }

  /**
   * Get team members from cache or fetch
   */
  async getTeamMembers<T>(
    teamId: string,
    fetcher: () => Promise<T>
  ): Promise<T> {
    return this.getOrSet(this.getTeamMembersKey(teamId), fetcher, 300);
  }

  /**
   * Invalidate team cache
   */
  async invalidateTeam(teamId: string): Promise<void> {
    await Promise.all([
      this.del(this.getTeamKey(teamId)),
      this.del(this.getTeamMembersKey(teamId)),
    ]);
  }

  // ============================================
  // Recording Cache Operations
  // ============================================

  getRecordingKey(recordingId: string): string {
    return `recording:${recordingId}`;
  }

  getRecordingsListKey(callId: string): string {
    return `recordings:call:${callId}`;
  }

  /**
   * Get recording data from cache or fetch
   */
  async getRecording<T>(
    recordingId: string,
    fetcher: () => Promise<T>
  ): Promise<T> {
    return this.getOrSet(this.getRecordingKey(recordingId), fetcher, 600);
  }

  /**
   * Invalidate recording cache
   */
  async invalidateRecording(recordingId: string, callId?: string): Promise<void> {
    await this.del(this.getRecordingKey(recordingId));
    if (callId) {
      await this.del(this.getRecordingsListKey(callId));
    }
  }

  // ============================================
  // Rate Limiting
  // ============================================

  /**
   * Rate limit an operation
   */
  async rateLimit(
    key: string,
    limit: number,
    windowSeconds: number
  ): Promise<RateLimitResult> {
    return this.cache.rateLimit(key, limit, windowSeconds);
  }

  /**
   * Rate limit by IP address
   */
  async rateLimitByIp(
    ip: string,
    limit: number,
    windowSeconds: number
  ): Promise<RateLimitResult> {
    return this.rateLimit(`ip:${ip}`, limit, windowSeconds);
  }

  /**
   * Rate limit by user ID
   */
  async rateLimitByUser(
    userId: string,
    operation: string,
    limit: number,
    windowSeconds: number
  ): Promise<RateLimitResult> {
    return this.rateLimit(`user:${userId}:${operation}`, limit, windowSeconds);
  }

  /**
   * Rate limit API endpoint
   */
  async rateLimitEndpoint(
    endpoint: string,
    identifier: string,
    limit: number,
    windowSeconds: number
  ): Promise<RateLimitResult> {
    return this.rateLimit(`endpoint:${endpoint}:${identifier}`, limit, windowSeconds);
  }

  // ============================================
  // Session Management
  // ============================================

  /**
   * Create a new session
   */
  async createSession(
    userId: string,
    data: Record<string, unknown> = {},
    ttlSeconds = 86400
  ): Promise<string> {
    return this.cache.createSession(userId, data, ttlSeconds);
  }

  /**
   * Get session data
   */
  async getSession(sessionId: string) {
    return this.cache.getSession(sessionId);
  }

  /**
   * Update session data
   */
  async updateSession(
    sessionId: string,
    data: Record<string, unknown>
  ): Promise<boolean> {
    return this.cache.updateSession(sessionId, data);
  }

  /**
   * Delete a session
   */
  async deleteSession(sessionId: string): Promise<boolean> {
    return this.cache.deleteSession(sessionId);
  }

  /**
   * Delete all sessions for a user
   */
  async deleteUserSessions(userId: string): Promise<number> {
    return this.cache.deleteUserSessions(userId);
  }

  // ============================================
  // Distributed Locking
  // ============================================

  /**
   * Acquire a distributed lock
   */
  async acquireLock(resource: string, ttlSeconds = 30): Promise<LockResult> {
    return this.cache.acquireLock(resource, ttlSeconds);
  }

  /**
   * Execute with distributed lock
   */
  async withLock<T>(
    resource: string,
    fn: () => Promise<T>,
    options?: { ttlSeconds?: number; retryCount?: number; retryDelay?: number }
  ): Promise<T | null> {
    return this.cache.withLock(resource, fn, options);
  }

  // ============================================
  // Counters & Analytics
  // ============================================

  /**
   * Increment a counter
   */
  async increment(key: string, amount = 1): Promise<number> {
    return this.cache.increment(key, amount);
  }

  /**
   * Decrement a counter
   */
  async decrement(key: string, amount = 1): Promise<number> {
    return this.cache.decrement(key, amount);
  }

  /**
   * Track page view
   */
  async trackPageView(page: string, userId?: string): Promise<void> {
    const today = new Date().toISOString().split("T")[0];
    await this.increment(`analytics:pageviews:${page}:${today}`);
    if (userId) {
      await this.increment(`analytics:pageviews:user:${userId}:${today}`);
    }
  }

  /**
   * Track API call
   */
  async trackApiCall(endpoint: string, method: string): Promise<void> {
    const today = new Date().toISOString().split("T")[0];
    await this.increment(`analytics:api:${method}:${endpoint}:${today}`);
  }

  // ============================================
  // Statistics & Health
  // ============================================

  /**
   * Get cache statistics
   */
  async getStats(): Promise<CacheStats> {
    return this.cache.getStats();
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<{ healthy: boolean; latency: number }> {
    return this.cache.healthCheck();
  }

  /**
   * Check connection status
   */
  isConnected(): boolean {
    return this.cache.isConnected();
  }

  /**
   * Close connection
   */
  close(): void {
    this.cache.close();
  }

  /**
   * Flush all cache (use with caution!)
   */
  async flushAll(): Promise<void> {
    await this.cache.flushAll();
  }
}

// Export singleton instance
export const cachingService = CachingService.getInstance();

// Export for backwards compatibility with existing code
export { cachingService as cache };
