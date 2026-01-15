/**
 * Mock Functions
 * Create mock functions with call tracking
 */

import type { MockFn } from "../types.js";

/**
 * Create a mock function with tracking
 */
export function createMockFn<T extends (...args: unknown[]) => unknown>(
  implementation?: T
): MockFn<T> {
  let currentImpl: T | undefined = implementation;
  let returnValue: ReturnType<T> | undefined;
  const returnValueQueue: ReturnType<T>[] = [];
  const implQueue: T[] = [];

  const mockFn = function (...args: Parameters<T>): ReturnType<T> {
    mockFn.calls++;
    mockFn.callArgs.push(args);

    // Check for queued implementations
    if (implQueue.length > 0) {
      const impl = implQueue.shift()!;
      const result = impl(...args) as ReturnType<T>;
      mockFn.returnValues.push(result);
      return result;
    }

    // Check for queued return values
    if (returnValueQueue.length > 0) {
      const result = returnValueQueue.shift()!;
      mockFn.returnValues.push(result);
      return result;
    }

    // Use current implementation or return value
    if (currentImpl) {
      const result = currentImpl(...args) as ReturnType<T>;
      mockFn.returnValues.push(result);
      return result;
    }

    if (returnValue !== undefined) {
      mockFn.returnValues.push(returnValue);
      return returnValue;
    }

    return undefined as ReturnType<T>;
  } as MockFn<T>;

  // Initialize tracking properties
  mockFn.calls = 0;
  mockFn.callArgs = [];
  mockFn.returnValues = [];

  // Reset the mock
  mockFn.reset = () => {
    mockFn.calls = 0;
    mockFn.callArgs = [];
    mockFn.returnValues = [];
    returnValueQueue.length = 0;
    implQueue.length = 0;
  };

  // Set return value
  mockFn.mockReturnValue = (value: ReturnType<T>) => {
    returnValue = value;
    currentImpl = undefined;
    return mockFn;
  };

  // Set return value once
  mockFn.mockReturnValueOnce = (value: ReturnType<T>) => {
    returnValueQueue.push(value);
    return mockFn;
  };

  // Set implementation
  mockFn.mockImplementation = (fn: T) => {
    currentImpl = fn;
    returnValue = undefined;
    return mockFn;
  };

  // Set implementation once
  mockFn.mockImplementationOnce = (fn: T) => {
    implQueue.push(fn);
    return mockFn;
  };

  // Set resolved value (for async)
  mockFn.mockResolvedValue = <V>(value: V) => {
    currentImpl = (() => Promise.resolve(value)) as T;
    return mockFn;
  };

  // Set rejected value (for async)
  mockFn.mockRejectedValue = (error: unknown) => {
    currentImpl = (() => Promise.reject(error)) as T;
    return mockFn;
  };

  return mockFn;
}

/**
 * Create a spy that wraps an existing function
 */
export function createSpy<T extends (...args: unknown[]) => unknown>(
  fn: T
): MockFn<T> {
  const mock = createMockFn<T>();
  mock.mockImplementation(fn);
  return mock;
}

/**
 * Mock object with all methods replaced by mocks
 */
export function createMockObject<T extends object>(
  template: T
): { [K in keyof T]: T[K] extends (...args: unknown[]) => unknown ? MockFn<T[K]> : T[K] } {
  const result = {} as { [K in keyof T]: T[K] extends (...args: unknown[]) => unknown ? MockFn<T[K]> : T[K] };

  for (const key of Object.keys(template) as Array<keyof T>) {
    const value = template[key];
    if (typeof value === "function") {
      (result[key] as MockFn<typeof value>) = createMockFn(value as (...args: unknown[]) => unknown) as MockFn<typeof value>;
    } else {
      result[key] = value as T[keyof T] extends (...args: unknown[]) => unknown ? never : T[keyof T];
    }
  }

  return result;
}

/**
 * Wait for all promises to resolve (useful for async tests)
 */
export async function flushPromises(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Wait for a specific amount of time
 */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Wait until a condition is true
 */
export async function waitFor(
  condition: () => boolean | Promise<boolean>,
  options: { timeout?: number; interval?: number } = {}
): Promise<void> {
  const { timeout = 5000, interval = 50 } = options;
  const start = Date.now();

  while (Date.now() - start < timeout) {
    if (await condition()) {
      return;
    }
    await wait(interval);
  }

  throw new Error(`waitFor timed out after ${timeout}ms`);
}

/**
 * Retry a function until it succeeds or times out
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: { retries?: number; delay?: number } = {}
): Promise<T> {
  const { retries = 3, delay = 100 } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await wait(delay);
      }
    }
  }

  throw lastError;
}
