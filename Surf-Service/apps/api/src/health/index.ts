/**
 * Health Check System
 * Provides liveness, readiness, and detailed health information
 */

/**
 * Health check result status
 */
export type HealthStatus = "healthy" | "degraded" | "unhealthy";

/**
 * Result of a single health check
 */
export interface HealthCheckResult {
  status: HealthStatus;
  latency?: number;
  message?: string;
  details?: Record<string, unknown>;
}

/**
 * Health check interface
 */
export interface HealthCheck {
  /** Name of the health check */
  name: string;
  /** Execute the health check */
  check(): Promise<HealthCheckResult>;
  /** Whether this check is critical for service health */
  critical: boolean;
}

/**
 * Overall health report
 */
export interface HealthReport {
  status: HealthStatus;
  timestamp: string;
  uptime: number;
  version: string;
  checks: Record<string, HealthCheckResult>;
}

/**
 * Health check registry for managing multiple checks
 */
export class HealthCheckRegistry {
  private checks: HealthCheck[] = [];
  private startTime = Date.now();
  private version: string;

  constructor(version = "1.0.0") {
    this.version = version;
  }

  /**
   * Register a health check
   */
  register(check: HealthCheck): void {
    // Remove existing check with same name
    this.checks = this.checks.filter((c) => c.name !== check.name);
    this.checks.push(check);
  }

  /**
   * Unregister a health check
   */
  unregister(name: string): void {
    this.checks = this.checks.filter((c) => c.name !== name);
  }

  /**
   * Run all health checks and return full report
   */
  async runAll(): Promise<HealthReport> {
    const results: Record<string, HealthCheckResult> = {};
    let overallStatus: HealthStatus = "healthy";

    await Promise.all(
      this.checks.map(async (check) => {
        try {
          const result = await Promise.race([
            check.check(),
            this.timeout(10000, check.name),
          ]);
          results[check.name] = result;

          // Update overall status
          if (result.status === "unhealthy" && check.critical) {
            overallStatus = "unhealthy";
          } else if (
            result.status === "degraded" &&
            overallStatus !== "unhealthy"
          ) {
            overallStatus = "degraded";
          } else if (
            result.status === "unhealthy" &&
            !check.critical &&
            overallStatus !== "unhealthy"
          ) {
            overallStatus = "degraded";
          }
        } catch (error) {
          const err = error instanceof Error ? error : new Error(String(error));
          results[check.name] = {
            status: check.critical ? "unhealthy" : "degraded",
            message: err.message,
          };
          if (check.critical) {
            overallStatus = "unhealthy";
          } else if (overallStatus !== "unhealthy") {
            overallStatus = "degraded";
          }
        }
      })
    );

    return {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      version: this.version,
      checks: results,
    };
  }

  /**
   * Run only liveness check (is the process alive?)
   */
  async runLiveness(): Promise<boolean> {
    // Liveness just checks if the process can respond
    return true;
  }

  /**
   * Run readiness check (can we accept traffic?)
   */
  async runReadiness(): Promise<boolean> {
    const criticalChecks = this.checks.filter((c) => c.critical);

    if (criticalChecks.length === 0) {
      return true;
    }

    const results = await Promise.all(
      criticalChecks.map(async (check) => {
        try {
          const result = await Promise.race([
            check.check(),
            this.timeout(5000, check.name),
          ]);
          return result.status !== "unhealthy";
        } catch {
          return false;
        }
      })
    );

    return results.every((r) => r);
  }

  /**
   * Get list of registered checks
   */
  getChecks(): Array<{ name: string; critical: boolean }> {
    return this.checks.map((c) => ({ name: c.name, critical: c.critical }));
  }

  /**
   * Timeout helper
   */
  private timeout(ms: number, name: string): Promise<HealthCheckResult> {
    return new Promise((_, reject) => {
      setTimeout(
        () => reject(new Error(`Health check '${name}' timed out after ${ms}ms`)),
        ms
      );
    });
  }
}

/**
 * Create a simple health check
 */
export function createHealthCheck(
  name: string,
  checkFn: () => Promise<HealthCheckResult>,
  critical = true
): HealthCheck {
  return {
    name,
    check: checkFn,
    critical,
  };
}

/**
 * Create a ping health check (checks if a service responds)
 */
export function createPingCheck(
  name: string,
  pingFn: () => Promise<void>,
  critical = true
): HealthCheck {
  return {
    name,
    critical,
    async check(): Promise<HealthCheckResult> {
      const start = Date.now();
      try {
        await pingFn();
        return {
          status: "healthy",
          latency: Date.now() - start,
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

// Global registry instance
export const healthRegistry = new HealthCheckRegistry();

// Re-export check implementations
export * from "./checks/database";
export * from "./checks/redis";
export * from "./checks/nats";
