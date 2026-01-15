/**
 * @surf/testing
 * Testing infrastructure for Surf applications
 *
 * Features:
 * - Mock database, cache, and HTTP clients
 * - Fixture factories for common entities
 * - Custom assertions for HTTP responses
 * - Test setup utilities
 *
 * @example
 * ```typescript
 * import { describe, it, expect, beforeEach } from 'bun:test';
 * import {
 *   createTestClient,
 *   createUserFixture,
 *   createMockCache,
 *   assertSuccess,
 * } from '@surf/testing';
 * import { app } from '../src/app';
 *
 * describe('User API', () => {
 *   const client = createTestClient(app);
 *   const cache = createMockCache();
 *
 *   beforeEach(() => {
 *     cache.reset();
 *   });
 *
 *   it('should get user profile', async () => {
 *     const user = createUserFixture();
 *     client.setUser(user);
 *
 *     const response = await client.get('/api/profile');
 *     assertSuccess(response);
 *
 *     const body = await response.json();
 *     expect(body.id).toBe(user.id);
 *   });
 * });
 * ```
 */

// Types
export type {
  MockFn,
  MockUser,
  MockSession,
  MockRequestOptions,
  MockResponse,
  TestContext,
  MockDatabase,
  MockCache,
  AssertionResult,
  HttpAssertionOptions,
  FixtureOptions,
  FixtureFactory,
  TestSuiteOptions,
  TestCaseOptions,
} from "./types.js";

// Mocks
export {
  createMockDatabase,
  createMockTransaction,
  createMockQueryBuilder,
  createMockCache,
  createMockCacheService,
  createMockRequest,
  createMockResponse,
  createTestClient,
  TestClient,
  testAuthMiddleware,
  createMockFn,
  createSpy,
  createMockObject,
  flushPromises,
  wait,
  waitFor,
  retry,
} from "./mocks/index.js";

// Fixtures
export {
  createUserFixture,
  createUserFixtures,
  createAdminFixture,
  createUnverifiedUserFixture,
  createSessionFixture,
  createExpiredSessionFixture,
  resetUserSequences,
  userFactory,
  createCallFixture,
  createActiveCallFixture,
  createContactFixture,
  createNotificationFixture,
  createRecordingFixture,
  createScheduledMeetingFixture,
  resetCommonSequences,
  resetAllSequences,
  type MockCall,
  type MockContact,
  type MockNotification,
  type MockRecording,
  type MockScheduledMeeting,
} from "./fixtures/index.js";

// Utils
export {
  assertStatus,
  assertSuccess,
  assertRedirect,
  assertClientError,
  assertServerError,
  assertResponse,
  assertBodyContains,
  assertBodyShape,
  assertArrayLength,
  assertArrayContains,
  assertHasProperty,
  assertThrows,
  assertNoThrows,
  assertDatesClose,
  assertDefined,
  createTestContext,
  setupTestSuite,
  withEnv,
  freezeTime,
  captureConsole,
  createIsolatedDb,
  random,
} from "./utils/index.js";
