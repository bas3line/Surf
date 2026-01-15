/**
 * Test Setup Utilities
 * Helpers for setting up test environments
 */

import type { TestContext, MockUser, MockSession } from "../types.js";
import { createMockDatabase } from "../mocks/database.js";
import { createMockCache } from "../mocks/cache.js";

/**
 * Create a test context with mocks
 */
export function createTestContext(): TestContext {
  const db = createMockDatabase();
  const cache = createMockCache();
  let user: MockUser | null = null;
  let session: MockSession | null = null;

  return {
    db,
    cache,
    get user() {
      return user;
    },
    get session() {
      return session;
    },
    setUser(newUser: MockUser | null) {
      user = newUser;
    },
    clearMocks() {
      db.reset();
      cache.reset();
      user = null;
      session = null;
    },
  };
}

/**
 * Setup and teardown helpers for test suites
 */
export function setupTestSuite() {
  const context = createTestContext();

  return {
    context,
    beforeAll: async () => {
      // Setup before all tests
    },
    afterAll: async () => {
      context.clearMocks();
    },
    beforeEach: async () => {
      // Reset mocks before each test
      context.clearMocks();
    },
    afterEach: async () => {
      // Cleanup after each test
    },
  };
}

/**
 * Environment variable helpers
 */
export function withEnv(
  env: Record<string, string>,
  fn: () => Promise<void> | void
): () => Promise<void> {
  return async () => {
    const originalEnv: Record<string, string | undefined> = {};

    // Save original values and set new ones
    for (const [key, value] of Object.entries(env)) {
      originalEnv[key] = process.env[key];
      process.env[key] = value;
    }

    try {
      await fn();
    } finally {
      // Restore original values
      for (const [key, value] of Object.entries(originalEnv)) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  };
}

/**
 * Freeze time for testing
 */
export function freezeTime(date: Date | number) {
  const originalNow = Date.now;
  const frozenTime = typeof date === "number" ? date : date.getTime();

  return {
    freeze() {
      Date.now = () => frozenTime;
    },
    unfreeze() {
      Date.now = originalNow;
    },
    advance(ms: number) {
      const currentFrozen = Date.now();
      Date.now = () => currentFrozen + ms;
    },
  };
}

/**
 * Console capture for testing log output
 */
export function captureConsole() {
  const logs: string[] = [];
  const warns: string[] = [];
  const errors: string[] = [];
  const infos: string[] = [];

  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;
  const originalInfo = console.info;

  return {
    start() {
      console.log = (...args: unknown[]) => logs.push(args.map(String).join(" "));
      console.warn = (...args: unknown[]) => warns.push(args.map(String).join(" "));
      console.error = (...args: unknown[]) => errors.push(args.map(String).join(" "));
      console.info = (...args: unknown[]) => infos.push(args.map(String).join(" "));
    },
    stop() {
      console.log = originalLog;
      console.warn = originalWarn;
      console.error = originalError;
      console.info = originalInfo;
    },
    getLogs() {
      return [...logs];
    },
    getWarns() {
      return [...warns];
    },
    getErrors() {
      return [...errors];
    },
    getInfos() {
      return [...infos];
    },
    getAll() {
      return { logs: [...logs], warns: [...warns], errors: [...errors], infos: [...infos] };
    },
    clear() {
      logs.length = 0;
      warns.length = 0;
      errors.length = 0;
      infos.length = 0;
    },
    hasLog(message: string | RegExp): boolean {
      return logs.some((log) =>
        typeof message === "string" ? log.includes(message) : message.test(log)
      );
    },
    hasError(message: string | RegExp): boolean {
      return errors.some((error) =>
        typeof message === "string" ? error.includes(message) : message.test(error)
      );
    },
  };
}

/**
 * Create isolated test database
 */
export function createIsolatedDb() {
  const db = createMockDatabase();
  const transactions: Array<{ committed: boolean; rolledBack: boolean }> = [];

  return {
    db,
    async transaction<T>(fn: (tx: typeof db) => Promise<T>): Promise<T> {
      const tx = { committed: false, rolledBack: false };
      transactions.push(tx);

      try {
        const result = await fn(db);
        tx.committed = true;
        return result;
      } catch (error) {
        tx.rolledBack = true;
        throw error;
      }
    },
    getTransactions() {
      return [...transactions];
    },
  };
}

/**
 * Random data generators
 */
export const random = {
  string(length = 10): string {
    return Math.random().toString(36).substring(2, 2 + length);
  },
  email(): string {
    return `test-${this.string(8)}@example.com`;
  },
  uuid(): string {
    return crypto.randomUUID();
  },
  int(min = 0, max = 100): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  },
  float(min = 0, max = 100): number {
    return Math.random() * (max - min) + min;
  },
  boolean(): boolean {
    return Math.random() > 0.5;
  },
  date(start = new Date(2020, 0, 1), end = new Date()): Date {
    return new Date(
      start.getTime() + Math.random() * (end.getTime() - start.getTime())
    );
  },
  pick<T>(array: T[]): T {
    return array[Math.floor(Math.random() * array.length)]!;
  },
  shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j]!, result[i]!];
    }
    return result;
  },
};
