/**
 * Connection Pooling
 * Generic connection pool implementation
 */

/**
 * Pool configuration
 */
export interface PoolConfig {
  /** Minimum connections to maintain */
  min?: number;
  /** Maximum connections allowed */
  max?: number;
  /** Acquire timeout in ms */
  acquireTimeout?: number;
  /** Idle timeout in ms */
  idleTimeout?: number;
  /** Create timeout in ms */
  createTimeout?: number;
  /** Health check interval in ms */
  healthCheckInterval?: number;
  /** Retry attempts on create failure */
  createRetries?: number;
  /** Retry delay in ms */
  createRetryDelay?: number;
  /** Logger */
  logger?: (message: string, data?: unknown) => void;
}

/**
 * Pool statistics
 */
export interface PoolStats {
  /** Total connections created */
  totalCreated: number;
  /** Total connections destroyed */
  totalDestroyed: number;
  /** Current pool size */
  size: number;
  /** Available connections */
  available: number;
  /** Connections in use */
  inUse: number;
  /** Waiting requests */
  waiting: number;
  /** Average acquire time in ms */
  avgAcquireTime: number;
  /** Total acquires */
  totalAcquires: number;
  /** Total releases */
  totalReleases: number;
  /** Health check failures */
  healthCheckFailures: number;
}

/**
 * Pooled resource interface
 */
export interface PooledResource<T> {
  /** The resource */
  resource: T;
  /** When created */
  createdAt: number;
  /** Last used time */
  lastUsedAt: number;
  /** Times used */
  useCount: number;
  /** Is healthy */
  healthy: boolean;
}

/**
 * Resource factory interface
 */
export interface ResourceFactory<T> {
  /** Create a new resource */
  create: () => Promise<T>;
  /** Destroy a resource */
  destroy: (resource: T) => Promise<void>;
  /** Validate a resource is healthy */
  validate?: (resource: T) => Promise<boolean>;
  /** Reset a resource before returning to pool */
  reset?: (resource: T) => Promise<void>;
}

/**
 * Generic connection pool
 */
export class Pool<T> {
  private config: Required<PoolConfig>;
  private factory: ResourceFactory<T>;
  private pool: PooledResource<T>[] = [];
  private inUse = new Set<PooledResource<T>>();
  private waitQueue: Array<{
    resolve: (resource: T) => void;
    reject: (error: Error) => void;
    startTime: number;
  }> = [];
  private stats: PoolStats = {
    totalCreated: 0,
    totalDestroyed: 0,
    size: 0,
    available: 0,
    inUse: 0,
    waiting: 0,
    avgAcquireTime: 0,
    totalAcquires: 0,
    totalReleases: 0,
    healthCheckFailures: 0,
  };
  private acquireTimes: number[] = [];
  private healthCheckTimer: NodeJS.Timeout | null = null;
  private closed = false;

  constructor(factory: ResourceFactory<T>, config: PoolConfig = {}) {
    this.factory = factory;
    this.config = {
      min: config.min ?? 0,
      max: config.max ?? 10,
      acquireTimeout: config.acquireTimeout ?? 30000,
      idleTimeout: config.idleTimeout ?? 60000,
      createTimeout: config.createTimeout ?? 10000,
      healthCheckInterval: config.healthCheckInterval ?? 30000,
      createRetries: config.createRetries ?? 3,
      createRetryDelay: config.createRetryDelay ?? 1000,
      logger: config.logger ?? (() => {}),
    };

    // Start health check
    if (this.config.healthCheckInterval > 0) {
      this.healthCheckTimer = setInterval(
        () => this.runHealthCheck(),
        this.config.healthCheckInterval
      );
    }

    // Initialize minimum connections
    this.ensureMinimum();
  }

  /**
   * Acquire a resource from the pool
   */
  async acquire(): Promise<T> {
    if (this.closed) {
      throw new Error("Pool is closed");
    }

    const startTime = Date.now();

    // Try to get an available resource
    const resource = await this.tryAcquire();
    if (resource) {
      this.recordAcquireTime(startTime);
      return resource;
    }

    // Try to create a new resource
    if (this.getTotalSize() < this.config.max) {
      try {
        const newResource = await this.createResource();
        this.recordAcquireTime(startTime);
        return newResource;
      } catch (error) {
        this.config.logger("Failed to create resource", error);
      }
    }

    // Wait for a resource
    return this.waitForResource(startTime);
  }

  /**
   * Release a resource back to the pool
   */
  async release(resource: T): Promise<void> {
    const pooled = this.findPooledResource(resource);
    if (!pooled) {
      this.config.logger("Unknown resource released");
      return;
    }

    this.inUse.delete(pooled);
    pooled.lastUsedAt = Date.now();
    pooled.useCount++;

    // Reset if factory provides reset
    if (this.factory.reset) {
      try {
        await this.factory.reset(resource);
      } catch (error) {
        this.config.logger("Failed to reset resource", error);
        await this.destroyResource(pooled);
        return;
      }
    }

    // Check if there are waiting requests
    if (this.waitQueue.length > 0) {
      const waiter = this.waitQueue.shift();
      if (waiter) {
        this.inUse.add(pooled);
        waiter.resolve(resource);
        return;
      }
    }

    // Return to pool
    this.pool.push(pooled);
    this.stats.totalReleases++;
    this.updateStats();
  }

  /**
   * Destroy a resource (don't return to pool)
   */
  async destroy(resource: T): Promise<void> {
    const pooled = this.findPooledResource(resource);
    if (pooled) {
      this.inUse.delete(pooled);
      await this.destroyResource(pooled);
    }
  }

  /**
   * Get pool statistics
   */
  getStats(): PoolStats {
    return { ...this.stats };
  }

  /**
   * Close the pool
   */
  async close(): Promise<void> {
    this.closed = true;

    // Stop health check
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }

    // Reject all waiting requests
    for (const waiter of this.waitQueue) {
      waiter.reject(new Error("Pool is closing"));
    }
    this.waitQueue = [];

    // Destroy all resources
    const allResources = [...this.pool, ...this.inUse];
    this.pool = [];
    this.inUse.clear();

    await Promise.all(allResources.map((r) => this.destroyResource(r)));

    this.config.logger("Pool closed");
  }

  /**
   * Try to acquire an available resource
   */
  private async tryAcquire(): Promise<T | null> {
    while (this.pool.length > 0) {
      const pooled = this.pool.pop();
      if (!pooled) continue;

      // Check if expired
      if (Date.now() - pooled.lastUsedAt > this.config.idleTimeout) {
        await this.destroyResource(pooled);
        continue;
      }

      // Validate if factory provides validation
      if (this.factory.validate) {
        try {
          const valid = await this.factory.validate(pooled.resource);
          if (!valid) {
            await this.destroyResource(pooled);
            continue;
          }
        } catch {
          await this.destroyResource(pooled);
          continue;
        }
      }

      this.inUse.add(pooled);
      this.stats.totalAcquires++;
      this.updateStats();
      return pooled.resource;
    }

    return null;
  }

  /**
   * Create a new resource
   */
  private async createResource(): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt < this.config.createRetries; attempt++) {
      try {
        const resource = await Promise.race([
          this.factory.create(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("Create timeout")), this.config.createTimeout)
          ),
        ]);

        const pooled: PooledResource<T> = {
          resource,
          createdAt: Date.now(),
          lastUsedAt: Date.now(),
          useCount: 0,
          healthy: true,
        };

        this.inUse.add(pooled);
        this.stats.totalCreated++;
        this.stats.totalAcquires++;
        this.updateStats();

        return resource;
      } catch (error) {
        lastError = error as Error;
        if (attempt < this.config.createRetries - 1) {
          await new Promise((resolve) => setTimeout(resolve, this.config.createRetryDelay));
        }
      }
    }

    throw lastError ?? new Error("Failed to create resource");
  }

  /**
   * Destroy a pooled resource
   */
  private async destroyResource(pooled: PooledResource<T>): Promise<void> {
    try {
      await this.factory.destroy(pooled.resource);
    } catch (error) {
      this.config.logger("Failed to destroy resource", error);
    }

    this.stats.totalDestroyed++;
    this.updateStats();
  }

  /**
   * Wait for a resource to become available
   */
  private waitForResource(startTime: number): Promise<T> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        const index = this.waitQueue.findIndex((w) => w.resolve === resolve);
        if (index > -1) {
          this.waitQueue.splice(index, 1);
          this.updateStats();
        }
        reject(new Error("Acquire timeout"));
      }, this.config.acquireTimeout);

      this.waitQueue.push({
        resolve: (resource: T) => {
          clearTimeout(timeout);
          this.recordAcquireTime(startTime);
          resolve(resource);
        },
        reject: (error: Error) => {
          clearTimeout(timeout);
          reject(error);
        },
        startTime,
      });

      this.updateStats();
    });
  }

  /**
   * Find pooled resource by actual resource
   */
  private findPooledResource(resource: T): PooledResource<T> | undefined {
    for (const pooled of this.inUse) {
      if (pooled.resource === resource) {
        return pooled;
      }
    }
    return undefined;
  }

  /**
   * Get total pool size
   */
  private getTotalSize(): number {
    return this.pool.length + this.inUse.size;
  }

  /**
   * Ensure minimum connections
   */
  private async ensureMinimum(): Promise<void> {
    const current = this.getTotalSize();
    const needed = this.config.min - current;

    for (let i = 0; i < needed; i++) {
      try {
        const resource = await this.factory.create();
        const pooled: PooledResource<T> = {
          resource,
          createdAt: Date.now(),
          lastUsedAt: Date.now(),
          useCount: 0,
          healthy: true,
        };
        this.pool.push(pooled);
        this.stats.totalCreated++;
      } catch (error) {
        this.config.logger("Failed to create minimum resource", error);
      }
    }

    this.updateStats();
  }

  /**
   * Run health check on idle resources
   */
  private async runHealthCheck(): Promise<void> {
    if (!this.factory.validate) return;

    const toCheck = [...this.pool];

    for (const pooled of toCheck) {
      try {
        const healthy = await this.factory.validate(pooled.resource);
        if (!healthy) {
          const index = this.pool.indexOf(pooled);
          if (index > -1) {
            this.pool.splice(index, 1);
            await this.destroyResource(pooled);
            this.stats.healthCheckFailures++;
          }
        }
      } catch {
        const index = this.pool.indexOf(pooled);
        if (index > -1) {
          this.pool.splice(index, 1);
          await this.destroyResource(pooled);
          this.stats.healthCheckFailures++;
        }
      }
    }

    // Ensure minimum
    await this.ensureMinimum();
  }

  /**
   * Record acquire time for stats
   */
  private recordAcquireTime(startTime: number): void {
    const duration = Date.now() - startTime;
    this.acquireTimes.push(duration);

    // Keep only last 100 samples
    if (this.acquireTimes.length > 100) {
      this.acquireTimes.shift();
    }

    this.stats.avgAcquireTime =
      this.acquireTimes.reduce((a, b) => a + b, 0) / this.acquireTimes.length;
  }

  /**
   * Update statistics
   */
  private updateStats(): void {
    this.stats.size = this.getTotalSize();
    this.stats.available = this.pool.length;
    this.stats.inUse = this.inUse.size;
    this.stats.waiting = this.waitQueue.length;
  }
}

/**
 * Create a connection pool
 */
export function createPool<T>(factory: ResourceFactory<T>, config?: PoolConfig): Pool<T> {
  return new Pool(factory, config);
}

/**
 * Use resource with automatic release
 */
export async function withResource<T, R>(
  pool: Pool<T>,
  fn: (resource: T) => Promise<R>
): Promise<R> {
  const resource = await pool.acquire();
  try {
    return await fn(resource);
  } finally {
    await pool.release(resource);
  }
}
