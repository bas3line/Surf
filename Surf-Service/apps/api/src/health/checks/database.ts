/**
 * Database Health Check
 */

import { db } from "@surf/db";
import { sql } from "drizzle-orm";
import type { HealthCheck, HealthCheckResult } from "../index";

/**
 * Create a database health check
 */
export function createDatabaseHealthCheck(): HealthCheck {
  return {
    name: "database",
    critical: true,
    async check(): Promise<HealthCheckResult> {
      const start = Date.now();

      try {
        // Execute a simple query to verify connection
        await db.execute(sql`SELECT 1`);

        const latency = Date.now() - start;

        // Consider degraded if latency is high
        if (latency > 1000) {
          return {
            status: "degraded",
            latency,
            message: "Database responding slowly",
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
 * Database connection pool health check
 */
export function createDatabasePoolHealthCheck(
  getPoolStats: () => { total: number; idle: number; waiting: number }
): HealthCheck {
  return {
    name: "database-pool",
    critical: false,
    async check(): Promise<HealthCheckResult> {
      try {
        const stats = getPoolStats();

        // Consider degraded if too many waiting
        if (stats.waiting > stats.total * 0.5) {
          return {
            status: "degraded",
            message: "High connection pool contention",
            details: stats,
          };
        }

        // Consider degraded if no idle connections
        if (stats.idle === 0 && stats.waiting > 0) {
          return {
            status: "degraded",
            message: "Connection pool exhausted",
            details: stats,
          };
        }

        return {
          status: "healthy",
          details: stats,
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
