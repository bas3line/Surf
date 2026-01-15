/**
 * Graceful Shutdown Manager
 * Handles coordinated shutdown of all services and connections
 */

import { logger } from "./lib/logger.js";

type ShutdownHook = () => Promise<void>;

interface RegisteredHook {
  name: string;
  hook: ShutdownHook;
  priority: number;
}

/**
 * Socket-like interface for tracking connections
 */
interface SocketLike {
  on(event: "close", listener: () => void): void;
  destroy?(): void;
}

/**
 * Generic server interface that works with both Node and Bun servers
 */
interface ServerLike {
  close(callback?: (err?: Error) => void): void;
  on(event: "connection", listener: (socket: SocketLike) => void): void;
}

/**
 * Sleep utility for timeouts
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Shutdown Manager
 * Coordinates graceful shutdown of all services
 */
export class ShutdownManager {
  private hooks: RegisteredHook[] = [];
  private isShuttingDown = false;
  private server: ServerLike | null = null;
  private activeConnections = new Set<SocketLike>();
  private shutdownTimeout = 30000; // 30 seconds default

  /**
   * Set the HTTP server to manage
   */
  setServer(server: ServerLike): void {
    this.server = server;

    // Track active connections
    server.on("connection", (conn) => {
      this.activeConnections.add(conn);
      conn.on("close", () => {
        this.activeConnections.delete(conn);
      });
    });
  }

  /**
   * Set the maximum time to wait for shutdown
   */
  setShutdownTimeout(ms: number): void {
    this.shutdownTimeout = ms;
  }

  /**
   * Register a shutdown hook
   * @param name - Name for logging
   * @param hook - Async function to run during shutdown
   * @param priority - Higher priority hooks run first (default: 0)
   */
  register(name: string, hook: ShutdownHook, priority = 0): void {
    this.hooks.push({ name, hook, priority });
    // Sort by priority descending (higher priority first)
    this.hooks.sort((a, b) => b.priority - a.priority);
    logger.debug({ name, priority }, "Registered shutdown hook");
  }

  /**
   * Unregister a shutdown hook by name
   */
  unregister(name: string): boolean {
    const index = this.hooks.findIndex((h) => h.name === name);
    if (index !== -1) {
      this.hooks.splice(index, 1);
      return true;
    }
    return false;
  }

  /**
   * Check if shutdown is in progress
   */
  isShutdownInProgress(): boolean {
    return this.isShuttingDown;
  }

  /**
   * Wait for in-flight requests to complete
   */
  private async waitForRequests(timeoutMs: number): Promise<void> {
    const startTime = Date.now();

    while (this.activeConnections.size > 0) {
      const elapsed = Date.now() - startTime;

      if (elapsed >= timeoutMs) {
        logger.warn(
          { remaining: this.activeConnections.size },
          "Timeout waiting for connections to close, forcing shutdown"
        );
        // Force close remaining connections
        for (const conn of this.activeConnections) {
          try {
            conn.destroy?.();
          } catch {
            // Ignore errors during forced close
          }
        }
        break;
      }

      logger.debug(
        { remaining: this.activeConnections.size, elapsed },
        "Waiting for connections to close"
      );

      await sleep(100);
    }
  }

  /**
   * Run a hook with timeout
   */
  private async runHookWithTimeout(
    name: string,
    hook: ShutdownHook,
    timeoutMs: number
  ): Promise<void> {
    return Promise.race([
      hook(),
      sleep(timeoutMs).then(() => {
        throw new Error(`Shutdown hook '${name}' timed out after ${timeoutMs}ms`);
      }),
    ]);
  }

  /**
   * Initiate graceful shutdown
   * @param signal - The signal that triggered shutdown
   */
  async shutdown(signal: string): Promise<void> {
    // Prevent multiple shutdowns
    if (this.isShuttingDown) {
      logger.warn({ signal }, "Shutdown already in progress, ignoring signal");
      return;
    }

    this.isShuttingDown = true;
    const startTime = Date.now();

    logger.info({ signal }, "Graceful shutdown initiated");

    // Stop accepting new connections
    if (this.server) {
      logger.info("Closing HTTP server to new connections");
      this.server.close((err) => {
        if (err) {
          logger.error({ error: err.message }, "Error closing server");
        }
      });
    }

    // Wait for in-flight requests
    logger.info("Waiting for in-flight requests to complete");
    await this.waitForRequests(this.shutdownTimeout / 2);

    // Run shutdown hooks in priority order
    logger.info({ hookCount: this.hooks.length }, "Running shutdown hooks");

    for (const { name, hook, priority } of this.hooks) {
      try {
        logger.info({ hook: name, priority }, "Running shutdown hook");
        const hookStart = Date.now();

        await this.runHookWithTimeout(name, hook, 10000);

        const hookDuration = Date.now() - hookStart;
        logger.info({ hook: name, duration: hookDuration }, "Shutdown hook completed");
      } catch (error) {
        logger.error(
          {
            hook: name,
            error: error instanceof Error ? error.message : String(error),
          },
          "Shutdown hook failed"
        );
        // Continue with other hooks even if one fails
      }
    }

    const totalDuration = Date.now() - startTime;
    logger.info({ duration: totalDuration, signal }, "Graceful shutdown complete");

    // Exit process
    process.exit(0);
  }

  /**
   * Setup signal handlers for graceful shutdown
   */
  setupSignalHandlers(): void {
    // Handle SIGTERM (Docker, Kubernetes, process managers)
    process.on("SIGTERM", () => {
      logger.info("Received SIGTERM");
      this.shutdown("SIGTERM");
    });

    // Handle SIGINT (Ctrl+C)
    process.on("SIGINT", () => {
      logger.info("Received SIGINT");
      this.shutdown("SIGINT");
    });

    // Handle uncaught exceptions
    process.on("uncaughtException", (error) => {
      logger.fatal(
        { error: error.message, stack: error.stack },
        "Uncaught exception, initiating shutdown"
      );
      this.shutdown("uncaughtException");
    });

    // Handle unhandled promise rejections
    process.on("unhandledRejection", (reason) => {
      logger.fatal(
        { reason: String(reason) },
        "Unhandled rejection, initiating shutdown"
      );
      this.shutdown("unhandledRejection");
    });

    logger.debug("Signal handlers registered");
  }
}

// Singleton instance
let shutdownManagerInstance: ShutdownManager | null = null;

/**
 * Get the shutdown manager singleton
 */
export function getShutdownManager(): ShutdownManager {
  if (!shutdownManagerInstance) {
    shutdownManagerInstance = new ShutdownManager();
  }
  return shutdownManagerInstance;
}

/**
 * Create a new shutdown manager (for testing)
 */
export function createShutdownManager(): ShutdownManager {
  return new ShutdownManager();
}

/**
 * Convenience function to register a shutdown hook
 */
export function onShutdown(
  name: string,
  hook: ShutdownHook,
  priority = 0
): void {
  getShutdownManager().register(name, hook, priority);
}

/**
 * Default shutdown hook priorities
 */
export const SHUTDOWN_PRIORITIES = {
  // Stop accepting new work
  STOP_ACCEPTING: 100,

  // Drain queues and finish processing
  DRAIN_QUEUES: 90,

  // Close external connections (NATS, etc.)
  EXTERNAL_CONNECTIONS: 50,

  // Close cache connections
  CACHE: 40,

  // Close database connections
  DATABASE: 30,

  // Final cleanup
  CLEANUP: 10,
} as const;
