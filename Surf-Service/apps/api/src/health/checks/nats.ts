/**
 * NATS Health Check
 */

import type { HealthCheck, HealthCheckResult } from "../index";

/**
 * NATS connection interface for health checks
 */
interface NatsConnection {
  isClosed(): boolean;
  isDraining(): boolean;
  getServer(): string;
  stats(): {
    inBytes: number;
    outBytes: number;
    inMsgs: number;
    outMsgs: number;
  };
}

/**
 * Create a NATS health check
 */
export function createNatsHealthCheck(
  getConnection: () => NatsConnection | null
): HealthCheck {
  return {
    name: "nats",
    critical: false,
    async check(): Promise<HealthCheckResult> {
      try {
        const connection = getConnection();

        if (!connection) {
          return {
            status: "unhealthy",
            message: "NATS connection not initialized",
          };
        }

        if (connection.isClosed()) {
          return {
            status: "unhealthy",
            message: "NATS connection is closed",
          };
        }

        if (connection.isDraining()) {
          return {
            status: "degraded",
            message: "NATS connection is draining",
          };
        }

        const stats = connection.stats();

        return {
          status: "healthy",
          details: {
            server: connection.getServer(),
            inBytes: stats.inBytes,
            outBytes: stats.outBytes,
            inMsgs: stats.inMsgs,
            outMsgs: stats.outMsgs,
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
 * NATS JetStream health check
 */
export function createJetStreamHealthCheck(
  getJetStream: () => { streams: () => AsyncIterable<unknown> } | null
): HealthCheck {
  return {
    name: "nats-jetstream",
    critical: false,
    async check(): Promise<HealthCheckResult> {
      const start = Date.now();

      try {
        const js = getJetStream();

        if (!js) {
          return {
            status: "unhealthy",
            message: "JetStream not initialized",
          };
        }

        // Try to list streams to verify JetStream is working
        let streamCount = 0;
        for await (const _ of js.streams()) {
          streamCount++;
        }

        const latency = Date.now() - start;

        return {
          status: "healthy",
          latency,
          details: {
            streamCount,
          },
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
