/**
 * Custom Assertions
 * Extended assertions for testing
 */

import { expect } from "bun:test";
import type { MockResponse, HttpAssertionOptions } from "../types.js";

/**
 * Assert HTTP response status
 */
export function assertStatus(response: MockResponse, expected: number): void {
  if (response.status !== expected) {
    throw new Error(
      `Expected status ${expected} but got ${response.status}`
    );
  }
}

/**
 * Assert HTTP response is successful (2xx)
 */
export function assertSuccess(response: MockResponse): void {
  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `Expected successful status (2xx) but got ${response.status}`
    );
  }
}

/**
 * Assert HTTP response is a redirect (3xx)
 */
export function assertRedirect(response: MockResponse): void {
  if (response.status < 300 || response.status >= 400) {
    throw new Error(
      `Expected redirect status (3xx) but got ${response.status}`
    );
  }
}

/**
 * Assert HTTP response is a client error (4xx)
 */
export function assertClientError(response: MockResponse): void {
  if (response.status < 400 || response.status >= 500) {
    throw new Error(
      `Expected client error status (4xx) but got ${response.status}`
    );
  }
}

/**
 * Assert HTTP response is a server error (5xx)
 */
export function assertServerError(response: MockResponse): void {
  if (response.status < 500 || response.status >= 600) {
    throw new Error(
      `Expected server error status (5xx) but got ${response.status}`
    );
  }
}

/**
 * Assert response matches options
 */
export async function assertResponse(
  response: MockResponse,
  options: HttpAssertionOptions
): Promise<void> {
  if (options.status !== undefined) {
    assertStatus(response, options.status);
  }

  if (options.contentType !== undefined) {
    const contentType = response.headers["content-type"] || "";
    if (!contentType.includes(options.contentType)) {
      throw new Error(
        `Expected Content-Type to include "${options.contentType}" but got "${contentType}"`
      );
    }
  }

  if (options.headers !== undefined) {
    for (const [key, value] of Object.entries(options.headers)) {
      const actual = response.headers[key.toLowerCase()];
      if (actual !== value) {
        throw new Error(
          `Expected header "${key}" to be "${value}" but got "${actual}"`
        );
      }
    }
  }

  if (options.body !== undefined) {
    const body = await response.json();
    expect(body).toEqual(options.body);
  }
}

/**
 * Assert JSON response body contains expected properties
 */
export async function assertBodyContains<T>(
  response: MockResponse<T>,
  expected: Partial<T>
): Promise<void> {
  const body = await response.json();
  for (const [key, value] of Object.entries(expected)) {
    expect((body as Record<string, unknown>)[key]).toEqual(value);
  }
}

/**
 * Assert JSON response body has expected structure
 */
export async function assertBodyShape<T>(
  response: MockResponse<T>,
  shape: Record<string, string | ((value: unknown) => boolean)>
): Promise<void> {
  const body = await response.json() as Record<string, unknown>;

  for (const [key, validator] of Object.entries(shape)) {
    const value = body[key];

    if (typeof validator === "string") {
      const actualType = Array.isArray(value) ? "array" : typeof value;
      if (actualType !== validator) {
        throw new Error(
          `Expected "${key}" to be of type "${validator}" but got "${actualType}"`
        );
      }
    } else if (typeof validator === "function") {
      if (!validator(value)) {
        throw new Error(`Custom validator failed for "${key}"`);
      }
    }
  }
}

/**
 * Assert array length
 */
export function assertArrayLength(arr: unknown[], expected: number): void {
  if (arr.length !== expected) {
    throw new Error(
      `Expected array length ${expected} but got ${arr.length}`
    );
  }
}

/**
 * Assert array contains item
 */
export function assertArrayContains<T>(arr: T[], item: T): void {
  const found = arr.some((i) => JSON.stringify(i) === JSON.stringify(item));
  if (!found) {
    throw new Error(`Expected array to contain ${JSON.stringify(item)}`);
  }
}

/**
 * Assert object has property
 */
export function assertHasProperty(
  obj: Record<string, unknown>,
  property: string
): void {
  if (!(property in obj)) {
    throw new Error(`Expected object to have property "${property}"`);
  }
}

/**
 * Assert error was thrown
 */
export async function assertThrows(
  fn: () => Promise<unknown> | unknown,
  expectedMessage?: string | RegExp
): Promise<Error> {
  try {
    await fn();
    throw new Error("Expected function to throw but it did not");
  } catch (error) {
    if (error instanceof Error && error.message === "Expected function to throw but it did not") {
      throw error;
    }

    if (expectedMessage !== undefined && error instanceof Error) {
      if (typeof expectedMessage === "string") {
        if (!error.message.includes(expectedMessage)) {
          throw new Error(
            `Expected error message to include "${expectedMessage}" but got "${error.message}"`
          );
        }
      } else {
        if (!expectedMessage.test(error.message)) {
          throw new Error(
            `Expected error message to match ${expectedMessage} but got "${error.message}"`
          );
        }
      }
    }

    return error as Error;
  }
}

/**
 * Assert no error was thrown
 */
export async function assertNoThrows(
  fn: () => Promise<unknown> | unknown
): Promise<void> {
  try {
    await fn();
  } catch (error) {
    throw new Error(
      `Expected function not to throw but it threw: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Assert dates are close (within threshold)
 */
export function assertDatesClose(
  actual: Date,
  expected: Date,
  thresholdMs = 1000
): void {
  const diff = Math.abs(actual.getTime() - expected.getTime());
  if (diff > thresholdMs) {
    throw new Error(
      `Expected dates to be within ${thresholdMs}ms but difference was ${diff}ms`
    );
  }
}

/**
 * Assert value is defined
 */
export function assertDefined<T>(value: T | undefined | null): asserts value is T {
  if (value === undefined || value === null) {
    throw new Error("Expected value to be defined but got undefined/null");
  }
}
