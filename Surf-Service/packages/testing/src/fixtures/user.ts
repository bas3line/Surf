/**
 * User Fixtures
 * Factory functions for creating test users
 */

import type { MockUser, MockSession, FixtureFactory, FixtureOptions } from "../types.js";

let userSequence = 0;
let sessionSequence = 0;

/**
 * Default user values
 */
const defaultUser: MockUser = {
  id: "",
  email: "",
  name: "Test User",
  role: "user",
  emailVerified: true,
  image: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

/**
 * Create a user fixture
 */
export function createUserFixture(options: FixtureOptions<MockUser> = {}): MockUser {
  const seq = options.sequence ?? ++userSequence;
  return {
    ...defaultUser,
    id: `user-${seq}`,
    email: `user${seq}@test.com`,
    name: `Test User ${seq}`,
    ...options.overrides,
    createdAt: options.overrides?.createdAt ?? new Date(),
    updatedAt: options.overrides?.updatedAt ?? new Date(),
  };
}

/**
 * Create multiple user fixtures
 */
export function createUserFixtures(
  count: number,
  options: Omit<FixtureOptions<MockUser>, "count"> = {}
): MockUser[] {
  return Array.from({ length: count }, (_, i) =>
    createUserFixture({ ...options, sequence: i + 1 })
  );
}

/**
 * User fixture factory
 */
export const userFactory: FixtureFactory<MockUser> = {
  create: createUserFixture,
  createMany: createUserFixtures,
  build: createUserFixture,
};

/**
 * Create an admin user fixture
 */
export function createAdminFixture(options: FixtureOptions<MockUser> = {}): MockUser {
  return createUserFixture({
    ...options,
    overrides: {
      role: "admin",
      ...options.overrides,
    },
  });
}

/**
 * Create an unverified user fixture
 */
export function createUnverifiedUserFixture(options: FixtureOptions<MockUser> = {}): MockUser {
  return createUserFixture({
    ...options,
    overrides: {
      emailVerified: false,
      ...options.overrides,
    },
  });
}

/**
 * Default session values
 */
const defaultSession: MockSession = {
  id: "",
  userId: "",
  token: "",
  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
  createdAt: new Date(),
  userAgent: "Test Agent",
  ipAddress: "127.0.0.1",
};

/**
 * Create a session fixture
 */
export function createSessionFixture(
  user: MockUser,
  options: FixtureOptions<MockSession> = {}
): MockSession {
  const seq = options.sequence ?? ++sessionSequence;
  return {
    ...defaultSession,
    id: `session-${seq}`,
    userId: user.id,
    token: `token-${seq}-${crypto.randomUUID()}`,
    ...options.overrides,
    createdAt: options.overrides?.createdAt ?? new Date(),
    expiresAt: options.overrides?.expiresAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000),
  };
}

/**
 * Create an expired session fixture
 */
export function createExpiredSessionFixture(
  user: MockUser,
  options: FixtureOptions<MockSession> = {}
): MockSession {
  return createSessionFixture(user, {
    ...options,
    overrides: {
      expiresAt: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
      ...options.overrides,
    },
  });
}

/**
 * Reset fixture sequences
 */
export function resetUserSequences(): void {
  userSequence = 0;
  sessionSequence = 0;
}
