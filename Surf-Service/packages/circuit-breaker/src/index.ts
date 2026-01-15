/**
 * Circuit Breaker Pattern
 * Prevents cascading failures by stopping requests to failing services
 */

/**
 * Circuit breaker states
 */
export enum CircuitState {
  /** Circuit is closed, requests flow normally */
  CLOSED = "CLOSED",
  /** Circuit is open, requests are blocked */
  OPEN = "OPEN",
  /** Circuit is testing if service has recovered */
  HALF_OPEN = "HALF_OPEN",
}

/**
 * Circuit breaker configuration
 */
export interface CircuitBreakerConfig {
  /** Number of failures before opening circuit */
  failureThreshold: number;
  /** Number of successes needed to close from half-open */
  successThreshold: number;
  /** Time in ms before attempting half-open */
  timeout: number;
  /** Optional interval in ms for health monitoring */
  monitorInterval?: number;
  /** Optional callback when state changes */
  onStateChange?: (from: CircuitState, to: CircuitState) => void;
  /** Optional callback on failure */
  onFailure?: (error: Error) => void;
  /** Optional callback on success */
  onSuccess?: () => void;
  /** Optional function to determine if error should trip circuit */
  isFailure?: (error: Error) => boolean;
}

/**
 * Circuit breaker statistics
 */
export interface CircuitBreakerStats {
  state: CircuitState;
  failures: number;
  successes: number;
  totalRequests: number;
  totalFailures: number;
  totalSuccesses: number;
  lastFailure: Date | null;
  lastSuccess: Date | null;
  lastStateChange: Date | null;
}

/**
 * Error thrown when circuit is open
 */
export class CircuitOpenError extends Error {
  constructor(
    public readonly name_: string,
    public readonly state: CircuitState,
    public readonly nextRetry: Date
  ) {
    super(`Circuit breaker '${name_}' is ${state}. Next retry at ${nextRetry.toISOString()}`);
    this.name = "CircuitOpenError";
  }
}

/**
 * Circuit Breaker implementation
 */
export class CircuitBreaker<T> {
  private state: CircuitState = CircuitState.CLOSED;
  private failures = 0;
  private successes = 0;
  private lastFailure: Date | null = null;
  private lastSuccess: Date | null = null;
  private lastStateChange: Date | null = null;
  private nextRetry: Date | null = null;

  // Stats
  private totalRequests = 0;
  private totalFailures = 0;
  private totalSuccesses = 0;

  // Monitor
  private monitorTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly name: string,
    private readonly fn: () => Promise<T>,
    private readonly config: CircuitBreakerConfig
  ) {
    if (config.monitorInterval) {
      this.startMonitoring();
    }
  }

  /**
   * Execute the protected function
   */
  async execute(): Promise<T> {
    this.totalRequests++;

    // Check if circuit should transition from OPEN to HALF_OPEN
    if (this.state === CircuitState.OPEN) {
      if (this.nextRetry && Date.now() >= this.nextRetry.getTime()) {
        this.transition(CircuitState.HALF_OPEN);
      } else {
        throw new CircuitOpenError(
          this.name,
          this.state,
          this.nextRetry || new Date()
        );
      }
    }

    try {
      const result = await this.fn();
      this.onSuccessInternal();
      return result;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.onFailureInternal(err);
      throw err;
    }
  }

  /**
   * Handle successful execution
   */
  private onSuccessInternal(): void {
    this.lastSuccess = new Date();
    this.totalSuccesses++;
    this.config.onSuccess?.();

    if (this.state === CircuitState.HALF_OPEN) {
      this.successes++;
      if (this.successes >= this.config.successThreshold) {
        this.transition(CircuitState.CLOSED);
      }
    } else if (this.state === CircuitState.CLOSED) {
      // Reset failure count on success
      this.failures = 0;
    }
  }

  /**
   * Handle failed execution
   */
  private onFailureInternal(error: Error): void {
    // Check if this error should trip the circuit
    if (this.config.isFailure && !this.config.isFailure(error)) {
      return;
    }

    this.lastFailure = new Date();
    this.totalFailures++;
    this.config.onFailure?.(error);

    if (this.state === CircuitState.HALF_OPEN) {
      // Any failure in half-open immediately opens
      this.transition(CircuitState.OPEN);
    } else if (this.state === CircuitState.CLOSED) {
      this.failures++;
      if (this.failures >= this.config.failureThreshold) {
        this.transition(CircuitState.OPEN);
      }
    }
  }

  /**
   * Transition to a new state
   */
  private transition(newState: CircuitState): void {
    const oldState = this.state;
    this.state = newState;
    this.lastStateChange = new Date();

    // Reset counters on state change
    this.failures = 0;
    this.successes = 0;

    if (newState === CircuitState.OPEN) {
      this.nextRetry = new Date(Date.now() + this.config.timeout);
    } else {
      this.nextRetry = null;
    }

    this.config.onStateChange?.(oldState, newState);
  }

  /**
   * Get current state
   */
  getState(): CircuitState {
    return this.state;
  }

  /**
   * Get statistics
   */
  getStats(): CircuitBreakerStats {
    return {
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      totalRequests: this.totalRequests,
      totalFailures: this.totalFailures,
      totalSuccesses: this.totalSuccesses,
      lastFailure: this.lastFailure,
      lastSuccess: this.lastSuccess,
      lastStateChange: this.lastStateChange,
    };
  }

  /**
   * Manually reset the circuit breaker
   */
  reset(): void {
    this.transition(CircuitState.CLOSED);
    this.totalRequests = 0;
    this.totalFailures = 0;
    this.totalSuccesses = 0;
  }

  /**
   * Force circuit to open state
   */
  open(): void {
    if (this.state !== CircuitState.OPEN) {
      this.transition(CircuitState.OPEN);
    }
  }

  /**
   * Force circuit to closed state
   */
  close(): void {
    if (this.state !== CircuitState.CLOSED) {
      this.transition(CircuitState.CLOSED);
    }
  }

  /**
   * Start health monitoring
   */
  private startMonitoring(): void {
    if (this.monitorTimer) return;

    this.monitorTimer = setInterval(() => {
      // Auto-transition from OPEN to HALF_OPEN after timeout
      if (
        this.state === CircuitState.OPEN &&
        this.nextRetry &&
        Date.now() >= this.nextRetry.getTime()
      ) {
        this.transition(CircuitState.HALF_OPEN);
      }
    }, this.config.monitorInterval);
  }

  /**
   * Stop health monitoring and cleanup
   */
  destroy(): void {
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
  }
}

/**
 * Circuit breaker registry for managing multiple breakers
 */
export class CircuitBreakerRegistry {
  private breakers = new Map<string, CircuitBreaker<unknown>>();

  /**
   * Register a new circuit breaker
   */
  register<T>(
    name: string,
    fn: () => Promise<T>,
    config: CircuitBreakerConfig
  ): CircuitBreaker<T> {
    if (this.breakers.has(name)) {
      throw new Error(`Circuit breaker '${name}' already registered`);
    }

    const breaker = new CircuitBreaker(name, fn, config);
    this.breakers.set(name, breaker as CircuitBreaker<unknown>);
    return breaker;
  }

  /**
   * Get an existing circuit breaker
   */
  get<T>(name: string): CircuitBreaker<T> | undefined {
    return this.breakers.get(name) as CircuitBreaker<T> | undefined;
  }

  /**
   * Remove a circuit breaker
   */
  unregister(name: string): boolean {
    const breaker = this.breakers.get(name);
    if (breaker) {
      breaker.destroy();
      return this.breakers.delete(name);
    }
    return false;
  }

  /**
   * Get all circuit breaker stats
   */
  getAllStats(): Record<string, CircuitBreakerStats> {
    const stats: Record<string, CircuitBreakerStats> = {};
    for (const [name, breaker] of this.breakers) {
      stats[name] = breaker.getStats();
    }
    return stats;
  }

  /**
   * Reset all circuit breakers
   */
  resetAll(): void {
    for (const breaker of this.breakers.values()) {
      breaker.reset();
    }
  }

  /**
   * Destroy all circuit breakers
   */
  destroyAll(): void {
    for (const breaker of this.breakers.values()) {
      breaker.destroy();
    }
    this.breakers.clear();
  }
}

// ============ Pre-configured Circuit Breakers ============

/**
 * Default configuration for external API calls
 */
export const apiCircuitConfig: CircuitBreakerConfig = {
  failureThreshold: 5,
  successThreshold: 3,
  timeout: 30000, // 30 seconds
  monitorInterval: 5000,
};

/**
 * Default configuration for database operations
 */
export const dbCircuitConfig: CircuitBreakerConfig = {
  failureThreshold: 3,
  successThreshold: 2,
  timeout: 10000, // 10 seconds
  monitorInterval: 2000,
};

/**
 * Default configuration for cache operations
 */
export const cacheCircuitConfig: CircuitBreakerConfig = {
  failureThreshold: 5,
  successThreshold: 2,
  timeout: 5000, // 5 seconds
  monitorInterval: 1000,
};

/**
 * Default configuration for third-party services
 */
export const thirdPartyCircuitConfig: CircuitBreakerConfig = {
  failureThreshold: 3,
  successThreshold: 2,
  timeout: 60000, // 1 minute
  monitorInterval: 10000,
};

/**
 * Create a circuit breaker with common defaults
 */
export function createCircuitBreaker<T>(
  name: string,
  fn: () => Promise<T>,
  overrides?: Partial<CircuitBreakerConfig>
): CircuitBreaker<T> {
  return new CircuitBreaker(name, fn, {
    failureThreshold: 5,
    successThreshold: 3,
    timeout: 30000,
    ...overrides,
  });
}

/**
 * Wrap a function with circuit breaker protection
 */
export function withCircuitBreaker<T extends (...args: unknown[]) => Promise<unknown>>(
  name: string,
  fn: T,
  config: CircuitBreakerConfig
): T {
  const breaker = new CircuitBreaker(name, async () => null, config);

  return (async (...args: Parameters<T>): Promise<ReturnType<T>> => {
    // Manually check state before execution
    const stats = breaker.getStats();
    if (stats.state === CircuitState.OPEN) {
      throw new CircuitOpenError(name, stats.state, new Date(Date.now() + config.timeout));
    }

    try {
      const result = await fn(...args);
      // Simulate success
      breaker.close();
      return result as ReturnType<T>;
    } catch (error) {
      breaker.open();
      throw error;
    }
  }) as T;
}

// Global registry instance
export const circuitBreakerRegistry = new CircuitBreakerRegistry();
