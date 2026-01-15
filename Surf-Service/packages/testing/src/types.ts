/**
 * Testing Types
 * Type definitions for the testing infrastructure
 */

import type { Context } from "hono";

// ============ Mock Types ============

/**
 * Mock function type with tracking
 */
export interface MockFn<T extends (...args: unknown[]) => unknown> {
  (...args: Parameters<T>): ReturnType<T>;
  /** Number of times called */
  calls: number;
  /** Arguments from each call */
  callArgs: Parameters<T>[];
  /** Return values from each call */
  returnValues: ReturnType<T>[];
  /** Reset the mock */
  reset: () => void;
  /** Set return value */
  mockReturnValue: (value: ReturnType<T>) => MockFn<T>;
  /** Set return value once */
  mockReturnValueOnce: (value: ReturnType<T>) => MockFn<T>;
  /** Set implementation */
  mockImplementation: (fn: T) => MockFn<T>;
  /** Set implementation once */
  mockImplementationOnce: (fn: T) => MockFn<T>;
  /** Resolve with value (for async) */
  mockResolvedValue: <V>(value: V) => MockFn<T>;
  /** Reject with error (for async) */
  mockRejectedValue: (error: unknown) => MockFn<T>;
}

/**
 * Mock user for authentication testing
 */
export interface MockUser {
  id: string;
  email: string;
  name: string;
  role?: string;
  emailVerified?: boolean;
  image?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Mock session for authentication testing
 */
export interface MockSession {
  id: string;
  userId: string;
  token: string;
  expiresAt: Date;
  createdAt: Date;
  userAgent?: string;
  ipAddress?: string;
}

/**
 * Mock request options
 */
export interface MockRequestOptions {
  method?: string;
  path?: string;
  headers?: Record<string, string>;
  body?: unknown;
  query?: Record<string, string>;
  user?: MockUser | null;
  session?: MockSession | null;
}

/**
 * Mock response
 */
export interface MockResponse<T = unknown> {
  status: number;
  headers: Record<string, string>;
  body: T;
  json: () => Promise<T>;
  text: () => Promise<string>;
}

// ============ Test Context Types ============

/**
 * Test context with helpers
 */
export interface TestContext {
  /** Mock database */
  db: MockDatabase;
  /** Mock cache */
  cache: MockCache;
  /** Mock user */
  user: MockUser | null;
  /** Mock session */
  session: MockSession | null;
  /** Set authenticated user */
  setUser: (user: MockUser | null) => void;
  /** Clear all mocks */
  clearMocks: () => void;
}

/**
 * Mock database interface
 */
export interface MockDatabase {
  /** Execute a query */
  query: <T>(sql: string, params?: unknown[]) => Promise<T[]>;
  /** Insert a record */
  insert: <T>(table: string, data: Partial<T>) => Promise<T>;
  /** Update a record */
  update: <T>(table: string, id: string, data: Partial<T>) => Promise<T>;
  /** Delete a record */
  delete: (table: string, id: string) => Promise<boolean>;
  /** Find by ID */
  findById: <T>(table: string, id: string) => Promise<T | null>;
  /** Find many */
  findMany: <T>(table: string, where?: Record<string, unknown>) => Promise<T[]>;
  /** Reset mock data */
  reset: () => void;
  /** Seed with data */
  seed: <T>(table: string, data: T[]) => void;
}

/**
 * Mock cache interface
 */
export interface MockCache {
  /** Get a value */
  get: <T>(key: string) => Promise<T | null>;
  /** Set a value */
  set: <T>(key: string, value: T, ttl?: number) => Promise<boolean>;
  /** Delete a key */
  delete: (key: string) => Promise<boolean>;
  /** Check if key exists */
  exists: (key: string) => Promise<boolean>;
  /** Clear all cache */
  clear: () => void;
  /** Get all keys */
  keys: () => string[];
  /** Reset mock */
  reset: () => void;
}

// ============ Assertion Types ============

/**
 * Custom assertion result
 */
export interface AssertionResult {
  pass: boolean;
  message: string;
}

/**
 * HTTP assertion options
 */
export interface HttpAssertionOptions {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  contentType?: string;
}

// ============ Fixture Types ============

/**
 * Fixture factory options
 */
export interface FixtureOptions<T> {
  /** Override default values */
  overrides?: Partial<T>;
  /** Number of items to create */
  count?: number;
  /** Sequence number for unique values */
  sequence?: number;
}

/**
 * Fixture factory
 */
export interface FixtureFactory<T> {
  /** Create a single fixture */
  create: (options?: FixtureOptions<T>) => T;
  /** Create multiple fixtures */
  createMany: (count: number, options?: Omit<FixtureOptions<T>, "count">) => T[];
  /** Build without persisting */
  build: (options?: FixtureOptions<T>) => T;
}

// ============ Test Runner Types ============

/**
 * Test suite options
 */
export interface TestSuiteOptions {
  /** Setup before all tests */
  beforeAll?: () => Promise<void> | void;
  /** Cleanup after all tests */
  afterAll?: () => Promise<void> | void;
  /** Setup before each test */
  beforeEach?: () => Promise<void> | void;
  /** Cleanup after each test */
  afterEach?: () => Promise<void> | void;
  /** Skip all tests in suite */
  skip?: boolean;
  /** Only run tests in this suite */
  only?: boolean;
  /** Timeout in milliseconds */
  timeout?: number;
}

/**
 * Test case options
 */
export interface TestCaseOptions {
  /** Skip this test */
  skip?: boolean;
  /** Only run this test */
  only?: boolean;
  /** Timeout in milliseconds */
  timeout?: number;
  /** Number of retries on failure */
  retries?: number;
}
