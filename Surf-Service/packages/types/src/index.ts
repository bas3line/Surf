/**
 * @surf/types - Shared Type Definitions
 *
 * Common types used across the Shonen-Service monorepo.
 */

// API types
export type {
  ApiResponse,
  ApiError,
  ApiMeta,
  PaginationRequest,
  PaginatedResponse,
  // Auth
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  SessionInfo,
  // User
  UserResponse,
  UpdateProfileRequest,
  UserSettings,
  // Call
  CreateCallRequest,
  CreateCallResponse,
  CallResponse,
  ParticipantResponse,
  CallHistoryResponse,
  // Contact
  ContactResponse,
  ContactRequestResponse,
  SendContactRequest,
  // Notification
  NotificationResponse,
  NotificationSettings,
  // Recording
  RecordingResponse,
  StartRecordingRequest,
  // Schedule
  ScheduledMeetingResponse,
  InviteeResponse,
  RecurrencePattern,
  CreateScheduledMeetingRequest,
  // Chat
  ChatMessageResponse,
  SendChatMessageRequest,
  // Poll
  PollResponse,
  PollOptionResponse,
  CreatePollRequest,
  // AI
  TranscriptResponse,
  TranscriptSegment,
  AiNotesResponse,
  ActionItem,
  // WebSocket
  WsMessage,
  WsNotification,
  WsCallEvent,
  WsPresenceEvent,
} from "./api";

// Common types
export type {
  // Result types
  Result,
  AsyncResult,
  Option,
  // ID types
  UserId,
  CallId,
  RecordingId,
  SessionId,
  NotificationId,
  // Time types
  ISODateString,
  UnixTimestamp,
  DurationMs,
  // Utility types
  RequireKeys,
  OptionalKeys,
  Mutable,
  DeepPartial,
  DeepReadonly,
  NonNullableProps,
  KeysOfType,
  OmitByType,
  // Function types
  AsyncFn,
  AsyncFnWithArgs,
  Callback,
  EventHandler,
  // Branded types
  Brand,
  Email,
  Url,
  UUID,
  // JSON types
  JsonPrimitive,
  JsonArray,
  JsonObject,
  JsonValue,
  // HTTP types
  HttpMethod,
  HttpStatusCode,
  // Environment types
  Environment,
  LogLevel,
  // Service types
  ServiceErrorCode,
  ServiceError,
  // Database types
  SortOrder,
  SortOptions,
  FilterOperator,
  FilterCondition,
  // Validation types
  ValidationError,
  ValidationResult,
} from "./common";
