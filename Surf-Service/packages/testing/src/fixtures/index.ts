/**
 * Fixtures Exports
 */

export {
  createUserFixture,
  createUserFixtures,
  createAdminFixture,
  createUnverifiedUserFixture,
  createSessionFixture,
  createExpiredSessionFixture,
  resetUserSequences,
  userFactory,
} from "./user.js";

export {
  createCallFixture,
  createActiveCallFixture,
  createContactFixture,
  createNotificationFixture,
  createRecordingFixture,
  createScheduledMeetingFixture,
  resetCommonSequences,
  type MockCall,
  type MockContact,
  type MockNotification,
  type MockRecording,
  type MockScheduledMeeting,
} from "./common.js";

/**
 * Reset all fixture sequences
 */
export function resetAllSequences(): void {
  const { resetUserSequences } = require("./user.js");
  const { resetCommonSequences } = require("./common.js");
  resetUserSequences();
  resetCommonSequences();
}
