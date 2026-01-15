/**
 * Redis Health Check
 */

import type { HealthCheck, HealthCheckResult } from "../index";

/**
 * Redis client interface for health checks
 */
interface RedisClient {
  ping(): Promise<string>;
  info(section?: string): Promise<string>;
}

/**
 * Create a Redis health check
 */
export function createRedisHealthCheck(
  getClient: () => RedisClient | null
): HealthCheck {
  return {
    name: "redis",
    critical: false,
    async check(): Promise<HealthCheckResult> {
      const start = Date.now();

      try {
        const client = getClient();

        if (!client) {
          return {
            status: "unhealthy",
            message: "Redis client not initialized",
          };
        }

        // Execute PING command
        const response = await client.ping();

        if (response !== "PONG") {
          return {
            status: "unhealthy",
            latency: Date.now() - start,
            message: `Unexpected ping response: ${response}`,
          };
        }

        const latency = Date.now() - start;

        // Consider degraded if latency is high
        if (latency > 100) {
          return {
            status: "degraded",
            latency,
            message: "Redis responding slowly",
          };
        }

        return {
          status: "healthy",
          latency,
        };
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        return {
          status: "unhealthy",
          latency: Date.now() - start,
          message: err.message,
        };
      }
    },
  };
}

/**
 * Redis memory health check
 */
export function createRedisMemoryHealthCheck(
  getClient: () => RedisClient | null,
  maxMemoryThreshold = 0.9
): HealthCheck {
  return {
    name: "redis-memory",
    critical: false,
    async check(): Promise<HealthCheckResult> {
      try {
        const client = getClient();

        if (!client) {
          return {
            status: "unhealthy",
            message: "Redis client not initialized",
          };
        }

        const info = await client.info("memory");
        const usedMemory = parseRedisInfo(info, "used_memory");
        const maxMemory = parseRedisInfo(info, "maxmemory");

        // If maxmemory is 0, it means no limit is set
        if (maxMemory === 0) {
          return {
            status: "healthy",
            details: {
              usedMemory,
              maxMemory: "unlimited",
            },
          };
        }

        const memoryUsage = usedMemory / maxMemory;

        if (memoryUsage > maxMemoryThreshold) {
          return {
            status: "degraded",
            message: `High memory usage: ${(memoryUsage * 100).toFixed(1)}%`,
            details: {
              usedMemory,
              maxMemory,
              usagePercent: memoryUsage * 100,
            },
          };
        }

        return {
          status: "healthy",
          details: {
            usedMemory,
            maxMemory,
            usagePercent: memoryUsage * 100,
          },
        };
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        return {
          status: "unhealthy",
          message: err.message,
        };
      }
    },
  };
}

/**
 * Parse Redis INFO response
 */
function parseRedisInfo(info: string, key: string): number {
  const match = info.match(new RegExp(`${key}:(\\d+)`));
  return match ? parseInt(match[1], 10) : 0;
}
