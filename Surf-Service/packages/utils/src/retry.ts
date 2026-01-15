/**
 * Retry Utilities
 * Exponential backoff with jitter for resilient operations
 */

/**
 * Configuration for retry behavior
 */
export interface RetryConfig {
  /** Maximum number of retry attempts */
  maxAttempts: number;
  /** Initial delay between retries in milliseconds */
  initialDelay: number;
  /** Maximum delay between retries in milliseconds */
  maxDelay: number;
  /** Multiplier for exponential backoff */
  backoffMultiplier: number;
  /** Function to determine if an error is retryable */
  retryableErrors?: (error: Error) => boolean;
  /** Callback invoked before each retry */
  onRetry?: (attempt: number, error: Error, delay: number) => void;
  /** Optional abort signal to cancel retries */
  signal?: AbortSignal;
}

/**
 * Result of a retry operation
 */
export interface RetryResult<T> {
  /** Whether the operation succeeded */
  success: boolean;
  /** The result if successful */
  data?: T;
  /** The last error if failed */
  error?: Error;
  /** Number of attempts made */
  attempts: number;
  /** Total time spent in milliseconds */
  totalTime: number;
}

/**
 * Error thrown when all retry attempts are exhausted
 */
export class RetryExhaustedError extends Error {
  constructor(
    message: string,
    public readonly lastError: Error,
    public readonly attempts: number
  ) {
    super(message);
    this.name = "RetryExhaustedError";
  }
}

/**
 * Error thrown when retry is aborted
 */
export class RetryAbortedError extends Error {
  constructor(message = "Retry operation was aborted") {
    super(message);
    this.name = "RetryAbortedError";
  }
}

/**
 * Calculate delay with exponential backoff and jitter
 * @param attempt - Current attempt number (1-based)
 * @param initialDelay - Initial delay in milliseconds
 * @param maxDelay - Maximum delay in milliseconds
 * @param multiplier - Backoff multiplier
 * @returns Delay in milliseconds with jitter
 */
export function calculateDelay(
  attempt: number,
  initialDelay: number,
  maxDelay: number,
  multiplier: number
): number {
  // Calculate base delay with exponential backoff
  const baseDelay = Math.min(
    initialDelay * Math.pow(multiplier, attempt - 1),
    maxDelay
  );
  // Add jitter (±25%) to prevent thundering herd
  const jitter = 0.75 + Math.random() * 0.5;
  return Math.floor(baseDelay * jitter);
}

/**
 * Sleep for a specified duration
 * @param ms - Duration in milliseconds
 * @param signal - Optional abort signal
 */
async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new RetryAbortedError());
      return;
    }

    const timeout = setTimeout(resolve, ms);

    signal?.addEventListener("abort", () => {
      clearTimeout(timeout);
      reject(new RetryAbortedError());
    });
  });
}

/**
 * Execute a function with retry logic
 * @param fn - The async function to execute
 * @param config - Retry configuration
 * @returns The result of the function
 * @throws RetryExhaustedError if all attempts fail
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  config: RetryConfig
): Promise<T> {
  const {
    maxAttempts,
    initialDelay,
    maxDelay,
    backoffMultiplier,
    retryableErrors,
    onRetry,
    signal,
  } = config;

  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // Check if aborted
    if (signal?.aborted) {
      throw new RetryAbortedError();
    }

    try {
      return await fn();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      // Check if this is the last attempt
      if (attempt >= maxAttempts) {
        break;
      }

      // Check if error is retryable
      if (retryableErrors && !retryableErrors(lastError)) {
        throw lastError;
      }

      // Calculate delay for next attempt
      const delay = calculateDelay(attempt, initialDelay, maxDelay, backoffMultiplier);

      // Invoke callback before retry
      onRetry?.(attempt, lastError, delay);

      // Wait before retrying
      await sleep(delay, signal);
    }
  }

  throw new RetryExhaustedError(
    `All ${maxAttempts} retry attempts failed`,
    lastError!,
    maxAttempts
  );
}

/**
 * Execute a function with retry logic and return detailed result
 * @param fn - The async function to execute
 * @param config - Retry configuration
 * @returns Detailed result including success status and metadata
 */
export async function withRetryResult<T>(
  fn: () => Promise<T>,
  config: RetryConfig
): Promise<RetryResult<T>> {
  const startTime = Date.now();
  let attempts = 0;

  try {
    const data = await withRetry(async () => {
      attempts++;
      return fn();
    }, config);

    return {
      success: true,
      data,
      attempts,
      totalTime: Date.now() - startTime,
    };
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    return {
      success: false,
      error,
      attempts,
      totalTime: Date.now() - startTime,
    };
  }
}

/**
 * Create a retryable version of a function
 * @param fn - The async function to make retryable
 * @param config - Retry configuration
 * @returns A new function that wraps the original with retry logic
 */
export function retryable<T extends (...args: unknown[]) => Promise<unknown>>(
  fn: T,
  config: RetryConfig
): T {
  return (async (...args: Parameters<T>): Promise<ReturnType<T>> => {
    return withRetry(() => fn(...args), config) as Promise<ReturnType<T>>;
  }) as T;
}

// ============ Pre-configured Retry Configs ============

/**
 * Check if error has a specific code
 */
function hasErrorCode(error: Error, codes: string[]): boolean {
  const errorWithCode = error as Error & { code?: string };
  return errorWithCode.code !== undefined && codes.includes(errorWithCode.code);
}

/**
 * Check if error has a specific HTTP status
 */
function hasHttpStatus(error: Error, statuses: number[]): boolean {
  const errorWithStatus = error as Error & { status?: number; statusCode?: number };
  const status = errorWithStatus.status ?? errorWithStatus.statusCode;
  return status !== undefined && statuses.includes(status);
}

/**
 * Retry configuration for database operations
 * - 3 attempts with exponential backoff
 * - Retries on connection reset and serialization failures
 */
export const dbRetryConfig: RetryConfig = {
  maxAttempts: 3,
  initialDelay: 100,
  maxDelay: 2000,
  backoffMultiplier: 2,
  retryableErrors: (error) =>
    hasErrorCode(error, [
      "ECONNRESET",
      "ECONNREFUSED",
      "ETIMEDOUT",
      "40001", // PostgreSQL serialization failure
      "40P01", // PostgreSQL deadlock
      "57P01", // PostgreSQL admin shutdown
      "57P02", // PostgreSQL crash shutdown
      "57P03", // PostgreSQL cannot connect now
    ]),
};

/**
 * Retry configuration for external API calls
 * - 5 attempts with longer delays
 * - Retries on server errors (5xx) and timeouts
 */
export const apiRetryConfig: RetryConfig = {
  maxAttempts: 5,
  initialDelay: 500,
  maxDelay: 10000,
  backoffMultiplier: 2,
  retryableErrors: (error) =>
    hasErrorCode(error, ["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND"]) ||
    hasHttpStatus(error, [500, 502, 503, 504, 429]),
};

/**
 * Retry configuration for Redis operations
 * - 3 attempts with short delays
 * - Retries on connection issues
 */
export const redisRetryConfig: RetryConfig = {
  maxAttempts: 3,
  initialDelay: 50,
  maxDelay: 500,
  backoffMultiplier: 2,
  retryableErrors: (error) =>
    hasErrorCode(error, ["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND"]) ||
    error.message.includes("READONLY") ||
    error.message.includes("LOADING"),
};

/**
 * Retry configuration for NATS operations
 * - 5 attempts with moderate delays
 * - Retries on connection issues
 */
export const natsRetryConfig: RetryConfig = {
  maxAttempts: 5,
  initialDelay: 200,
  maxDelay: 5000,
  backoffMultiplier: 2,
  retryableErrors: (error) =>
    hasErrorCode(error, ["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT"]) ||
    error.message.includes("CONNECTION_REFUSED") ||
    error.message.includes("TIMEOUT"),
};

/**
 * Retry configuration for file system operations
 * - 3 attempts with short delays
 * - Retries on busy/locked files
 */
export const fsRetryConfig: RetryConfig = {
  maxAttempts: 3,
  initialDelay: 100,
  maxDelay: 1000,
  backoffMultiplier: 2,
  retryableErrors: (error) =>
    hasErrorCode(error, ["EBUSY", "ENOTEMPTY", "EMFILE", "ENFILE"]),
};

/**
 * Retry configuration for quick operations that should fail fast
 * - 2 attempts with minimal delay
 */
export const quickRetryConfig: RetryConfig = {
  maxAttempts: 2,
  initialDelay: 50,
  maxDelay: 100,
  backoffMultiplier: 1.5,
};

/**
 * Create a custom retry config with defaults
 */
export function createRetryConfig(
  overrides: Partial<RetryConfig>
): RetryConfig {
  return {
    maxAttempts: 3,
    initialDelay: 100,
    maxDelay: 5000,
    backoffMultiplier: 2,
    ...overrides,
  };
}
