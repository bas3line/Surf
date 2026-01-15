/**
 * @surf/nats
 * NATS messaging client for Shonen Service event-driven architecture
 */

// Client
export {
  NatsClient,
  getNatsClient,
  type NatsConfig,
  type HealthCheckResult,
  type ConnectionStatus,
} from "./client";

// Publisher
export {
  EventPublisher,
  createPublisher,
  type PublishOptions,
} from "./publisher";

// Subscriber
export {
  EventSubscriber,
  createSubscriber,
  createHandler,
  type SubscriptionHandle,
  type SubscriptionErrorHandler,
  type EventRouter,
} from "./subscriber";

// JetStream
export {
  JetStreamService,
  createJetStreamService,
  STREAMS,
  type StreamOptions,
  type ConsumerOptions,
  type PublishResult,
  type JetStreamHandler,
} from "./jetstream";

// Subjects
export { SUBJECTS, SUBJECT_PATTERNS, type Subject } from "./subjects";

// Types
export type {
  // Base
  BaseEvent,
  EventHandler,
  SubscriptionOptions,

  // Call Events
  CallCreatedEvent,
  CallEndedEvent,
  CallParticipantJoinedEvent,
  CallParticipantLeftEvent,
  CallLockedEvent,
  CallUnlockedEvent,
  CallEvent,

  // User Events
  UserCreatedEvent,
  UserUpdatedEvent,
  UserDeletedEvent,
  UserEvent,

  // Contact Events
  ContactRequestSentEvent,
  ContactRequestAcceptedEvent,
  ContactRequestRejectedEvent,
  ContactRemovedEvent,
  ContactEvent,

  // Notification Events
  NotificationCreatedEvent,
  NotificationReadEvent,
  NotificationEvent,

  // Recording Events
  RecordingStartedEvent,
  RecordingStoppedEvent,
  RecordingCompletedEvent,
  RecordingFailedEvent,
  RecordingEvent,

  // AI Events
  TranscriptRequestedEvent,
  TranscriptReadyEvent,
  NotesRequestedEvent,
  NotesGeneratedEvent,
  AIEvent,

  // Schedule Events
  MeetingScheduledEvent,
  MeetingReminderEvent,
  ScheduleEvent,

  // Cache Events
  CacheInvalidateEvent,

  // WebSocket Events
  WsBroadcastEvent,

  // Union
  SurfEvent,
} from "./types";
