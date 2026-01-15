/**
 * Repository Index
 * Exports all repositories and base utilities
 */

// Base repository utilities and types
export {
  BaseRepository,
  type Database,
  type Transaction,
  type DbOrTx,
  type PaginationOptions,
  type SortOptions,
  type PaginatedResult,
  calculatePagination,
  createPaginatedResult,
  // Re-exported SQL helpers
  eq,
  and,
  or,
  desc,
  asc,
  sql,
  inArray,
  ilike,
  isNull,
  notInArray,
  type SQL,
} from "./base.repository";

// User repository
export {
  UserRepository,
  type UserInsert,
  type UserSelect,
} from "./user.repository";

// Call repository
export {
  CallRepository,
  type CallInsert,
  type CallSelect,
  type CallParticipantInsert,
  type CallParticipantSelect,
  type CallWithCreator,
  type ParticipantWithUser,
} from "./call.repository";

// Contact repository
export {
  ContactRepository,
  type ContactInsert,
  type ContactSelect,
  type ContactRequestInsert,
  type ContactRequestSelect,
  type ContactWithUser,
  type ContactRequestWithSender,
} from "./contact.repository";

// Notification repository
export {
  NotificationRepository,
  type NotificationInsert,
  type NotificationSelect,
  type NotificationType,
  type NotificationWithDetails,
} from "./notification.repository";

// Recording repository
export {
  RecordingRepository,
  type RecordingInsert,
  type RecordingSelect,
  type RecordingStatus,
  type RecordingWithRecorder,
} from "./recording.repository";
