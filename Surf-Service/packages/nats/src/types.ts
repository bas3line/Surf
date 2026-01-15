/**
 * NATS Event Types
 * Type definitions for all events in the system
 */

/**
 * Base event interface - all events extend this
 */
export interface BaseEvent {
  /** Unique event ID */
  id: string;
  /** Event timestamp (Unix ms) */
  timestamp: number;
  /** Source service that published the event */
  source: string;
  /** Optional correlation ID for tracing */
  correlationId?: string;
  /** Optional user ID who triggered the event */
  userId?: string;
}

// ============ Call Events ============

export interface CallCreatedEvent extends BaseEvent {
  type: "CALL_CREATED";
  payload: {
    callId: string;
    creatorId: string;
    name: string;
    accessType: "open" | "request";
    waitingRoomEnabled: boolean;
    recordingEnabled: boolean;
  };
}

export interface CallEndedEvent extends BaseEvent {
  type: "CALL_ENDED";
  payload: {
    callId: string;
    endedBy?: string;
    duration?: number;
    participantCount?: number;
  };
}

export interface CallParticipantJoinedEvent extends BaseEvent {
  type: "CALL_PARTICIPANT_JOINED";
  payload: {
    callId: string;
    participantId: string;
    userId: string;
    userName: string;
  };
}

export interface CallParticipantLeftEvent extends BaseEvent {
  type: "CALL_PARTICIPANT_LEFT";
  payload: {
    callId: string;
    participantId: string;
    userId: string;
  };
}

export interface CallLockedEvent extends BaseEvent {
  type: "CALL_LOCKED";
  payload: {
    callId: string;
    lockedBy: string;
  };
}

export interface CallUnlockedEvent extends BaseEvent {
  type: "CALL_UNLOCKED";
  payload: {
    callId: string;
    unlockedBy: string;
  };
}

// ============ User Events ============

export interface UserCreatedEvent extends BaseEvent {
  type: "USER_CREATED";
  payload: {
    userId: string;
    email: string;
    name: string;
  };
}

export interface UserUpdatedEvent extends BaseEvent {
  type: "USER_UPDATED";
  payload: {
    userId: string;
    changes: {
      name?: string;
      image?: string;
      emailVerified?: boolean;
    };
  };
}

export interface UserDeletedEvent extends BaseEvent {
  type: "USER_DELETED";
  payload: {
    userId: string;
    email: string;
  };
}

// ============ Contact Events ============

export interface ContactRequestSentEvent extends BaseEvent {
  type: "CONTACT_REQUEST_SENT";
  payload: {
    requestId: string;
    senderId: string;
    senderName: string;
    receiverEmail: string;
    receiverId?: string;
    note?: string;
  };
}

export interface ContactRequestAcceptedEvent extends BaseEvent {
  type: "CONTACT_REQUEST_ACCEPTED";
  payload: {
    requestId: string;
    senderId: string;
    receiverId: string;
  };
}

export interface ContactRequestRejectedEvent extends BaseEvent {
  type: "CONTACT_REQUEST_REJECTED";
  payload: {
    requestId: string;
    senderId: string;
    receiverId: string;
  };
}

export interface ContactRemovedEvent extends BaseEvent {
  type: "CONTACT_REMOVED";
  payload: {
    userId: string;
    contactId: string;
  };
}

// ============ Notification Events ============

export interface NotificationCreatedEvent extends BaseEvent {
  type: "NOTIFICATION_CREATED";
  payload: {
    notificationId: string;
    userId: string;
    type: "call" | "contact_request" | "schedule";
    message: string;
    callId?: string;
    contactRequestId?: string;
  };
}

export interface NotificationReadEvent extends BaseEvent {
  type: "NOTIFICATION_READ";
  payload: {
    notificationId: string;
    userId: string;
  };
}

// ============ Recording Events ============

export interface RecordingStartedEvent extends BaseEvent {
  type: "RECORDING_STARTED";
  payload: {
    recordingId: string;
    callId: string;
    recorderId: string;
  };
}

export interface RecordingStoppedEvent extends BaseEvent {
  type: "RECORDING_STOPPED";
  payload: {
    recordingId: string;
    callId: string;
    duration?: number;
  };
}

export interface RecordingCompletedEvent extends BaseEvent {
  type: "RECORDING_COMPLETED";
  payload: {
    recordingId: string;
    callId: string;
    storageUrl: string;
    fileSize: number;
    duration: number;
  };
}

export interface RecordingFailedEvent extends BaseEvent {
  type: "RECORDING_FAILED";
  payload: {
    recordingId: string;
    callId: string;
    error: string;
  };
}

// ============ AI Events ============

export interface TranscriptRequestedEvent extends BaseEvent {
  type: "TRANSCRIPT_REQUESTED";
  payload: {
    callId: string;
    recordingId?: string;
    recordingUrl: string;
    language?: string;
  };
}

export interface TranscriptReadyEvent extends BaseEvent {
  type: "TRANSCRIPT_READY";
  payload: {
    callId: string;
    recordingId?: string;
    transcript: string;
  };
}

export interface NotesRequestedEvent extends BaseEvent {
  type: "NOTES_REQUESTED";
  payload: {
    callId: string;
    userId: string;
    transcript: string;
  };
}

export interface NotesGeneratedEvent extends BaseEvent {
  type: "NOTES_GENERATED";
  payload: {
    callId: string;
    noteId: string;
    userId: string;
  };
}

// ============ Schedule Events ============

export interface MeetingScheduledEvent extends BaseEvent {
  type: "MEETING_SCHEDULED";
  payload: {
    meetingId: string;
    creatorId: string;
    title: string;
    scheduledAt: string;
    duration: number;
    inviteeEmail: string;
    inviteeId?: string;
  };
}

export interface MeetingReminderEvent extends BaseEvent {
  type: "MEETING_REMINDER";
  payload: {
    meetingId: string;
    userId: string;
    title: string;
    scheduledAt: string;
    minutesUntilStart: number;
  };
}

// ============ Cache Events ============

export interface CacheInvalidateEvent extends BaseEvent {
  type: "CACHE_INVALIDATE";
  payload: {
    pattern?: string;
    keys?: string[];
    userId?: string;
    callId?: string;
  };
}

// ============ WebSocket Broadcast Events ============

export interface WsBroadcastEvent extends BaseEvent {
  type: "WS_BROADCAST";
  payload: {
    target: {
      type: "user" | "room" | "all";
      id?: string;
    };
    message: {
      type: string;
      data: unknown;
    };
  };
}

// ============ Union Types ============

/**
 * All call-related events
 */
export type CallEvent =
  | CallCreatedEvent
  | CallEndedEvent
  | CallParticipantJoinedEvent
  | CallParticipantLeftEvent
  | CallLockedEvent
  | CallUnlockedEvent;

/**
 * All user-related events
 */
export type UserEvent = UserCreatedEvent | UserUpdatedEvent | UserDeletedEvent;

/**
 * All contact-related events
 */
export type ContactEvent =
  | ContactRequestSentEvent
  | ContactRequestAcceptedEvent
  | ContactRequestRejectedEvent
  | ContactRemovedEvent;

/**
 * All notification events
 */
export type NotificationEvent = NotificationCreatedEvent | NotificationReadEvent;

/**
 * All recording events
 */
export type RecordingEvent =
  | RecordingStartedEvent
  | RecordingStoppedEvent
  | RecordingCompletedEvent
  | RecordingFailedEvent;

/**
 * All AI events
 */
export type AIEvent =
  | TranscriptRequestedEvent
  | TranscriptReadyEvent
  | NotesRequestedEvent
  | NotesGeneratedEvent;

/**
 * All schedule events
 */
export type ScheduleEvent = MeetingScheduledEvent | MeetingReminderEvent;

/**
 * Union of all event types
 */
export type SurfEvent =
  | CallEvent
  | UserEvent
  | ContactEvent
  | NotificationEvent
  | RecordingEvent
  | AIEvent
  | ScheduleEvent
  | CacheInvalidateEvent
  | WsBroadcastEvent;

/**
 * Event handler function type
 */
export type EventHandler<T extends BaseEvent = BaseEvent> = (
  event: T
) => Promise<void>;

/**
 * Subscription options
 */
export interface SubscriptionOptions {
  /** Queue group name for load balancing */
  queue?: string;
  /** Durable consumer name for JetStream */
  durable?: string;
  /** Maximum number of messages to process concurrently */
  maxConcurrent?: number;
}
