/**
 * NATS Event Publisher
 * Utilities for publishing events to NATS
 */

import { NatsClient } from "./client";
import { SUBJECTS } from "./subjects";
import type {
  BaseEvent,
  CallCreatedEvent,
  CallEndedEvent,
  CallParticipantJoinedEvent,
  CallParticipantLeftEvent,
  CallLockedEvent,
  CallUnlockedEvent,
  UserCreatedEvent,
  UserUpdatedEvent,
  UserDeletedEvent,
  ContactRequestSentEvent,
  ContactRequestAcceptedEvent,
  ContactRequestRejectedEvent,
  ContactRemovedEvent,
  NotificationCreatedEvent,
  NotificationReadEvent,
  RecordingStartedEvent,
  RecordingStoppedEvent,
  RecordingCompletedEvent,
  RecordingFailedEvent,
  TranscriptRequestedEvent,
  TranscriptReadyEvent,
  NotesRequestedEvent,
  NotesGeneratedEvent,
  MeetingScheduledEvent,
  MeetingReminderEvent,
  CacheInvalidateEvent,
  WsBroadcastEvent,
  SurfEvent,
} from "./types";

/**
 * Options for publishing events
 */
export interface PublishOptions {
  /** Correlation ID for tracing */
  correlationId?: string;
  /** User ID who triggered the event */
  userId?: string;
}

/**
 * Event publisher for NATS messaging
 */
export class EventPublisher {
  private readonly source: string;

  constructor(
    private client: NatsClient,
    source = "shonen-service"
  ) {
    this.source = source;
  }

  /**
   * Generate a unique event ID
   */
  private generateId(): string {
    return crypto.randomUUID();
  }

  /**
   * Create base event properties
   */
  private createBaseEvent(options?: PublishOptions): Omit<BaseEvent, "source"> & { source: string } {
    return {
      id: this.generateId(),
      timestamp: Date.now(),
      source: this.source,
      correlationId: options?.correlationId,
      userId: options?.userId,
    };
  }

  /**
   * Publish a generic event to a subject
   */
  async publish<T extends SurfEvent>(
    subject: string,
    event: Omit<T, "id" | "timestamp" | "source">,
    options?: PublishOptions
  ): Promise<void> {
    const fullEvent = {
      ...this.createBaseEvent(options),
      ...event,
    } as T;

    await this.client.publish(subject, JSON.stringify(fullEvent));
  }

  // ============ Call Events ============

  /**
   * Publish a call created event
   */
  async callCreated(
    payload: CallCreatedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<CallCreatedEvent>(
      SUBJECTS.CALL_CREATED,
      { type: "CALL_CREATED", payload },
      options
    );
  }

  /**
   * Publish a call ended event
   */
  async callEnded(
    payload: CallEndedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<CallEndedEvent>(
      SUBJECTS.CALL_ENDED,
      { type: "CALL_ENDED", payload },
      options
    );
  }

  /**
   * Publish a participant joined event
   */
  async participantJoined(
    payload: CallParticipantJoinedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<CallParticipantJoinedEvent>(
      SUBJECTS.CALL_PARTICIPANT_JOINED,
      { type: "CALL_PARTICIPANT_JOINED", payload },
      options
    );
  }

  /**
   * Publish a participant left event
   */
  async participantLeft(
    payload: CallParticipantLeftEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<CallParticipantLeftEvent>(
      SUBJECTS.CALL_PARTICIPANT_LEFT,
      { type: "CALL_PARTICIPANT_LEFT", payload },
      options
    );
  }

  /**
   * Publish a call locked event
   */
  async callLocked(
    payload: CallLockedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<CallLockedEvent>(
      SUBJECTS.CALL_LOCKED,
      { type: "CALL_LOCKED", payload },
      options
    );
  }

  /**
   * Publish a call unlocked event
   */
  async callUnlocked(
    payload: CallUnlockedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<CallUnlockedEvent>(
      SUBJECTS.CALL_UNLOCKED,
      { type: "CALL_UNLOCKED", payload },
      options
    );
  }

  // ============ User Events ============

  /**
   * Publish a user created event
   */
  async userCreated(
    payload: UserCreatedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<UserCreatedEvent>(
      SUBJECTS.USER_CREATED,
      { type: "USER_CREATED", payload },
      options
    );
  }

  /**
   * Publish a user updated event
   */
  async userUpdated(
    payload: UserUpdatedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<UserUpdatedEvent>(
      SUBJECTS.USER_UPDATED,
      { type: "USER_UPDATED", payload },
      options
    );
  }

  /**
   * Publish a user deleted event
   */
  async userDeleted(
    payload: UserDeletedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<UserDeletedEvent>(
      SUBJECTS.USER_DELETED,
      { type: "USER_DELETED", payload },
      options
    );
  }

  // ============ Contact Events ============

  /**
   * Publish a contact request sent event
   */
  async contactRequestSent(
    payload: ContactRequestSentEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<ContactRequestSentEvent>(
      SUBJECTS.CONTACT_REQUEST_SENT,
      { type: "CONTACT_REQUEST_SENT", payload },
      options
    );
  }

  /**
   * Publish a contact request accepted event
   */
  async contactRequestAccepted(
    payload: ContactRequestAcceptedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<ContactRequestAcceptedEvent>(
      SUBJECTS.CONTACT_REQUEST_ACCEPTED,
      { type: "CONTACT_REQUEST_ACCEPTED", payload },
      options
    );
  }

  /**
   * Publish a contact request rejected event
   */
  async contactRequestRejected(
    payload: ContactRequestRejectedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<ContactRequestRejectedEvent>(
      SUBJECTS.CONTACT_REQUEST_REJECTED,
      { type: "CONTACT_REQUEST_REJECTED", payload },
      options
    );
  }

  /**
   * Publish a contact removed event
   */
  async contactRemoved(
    payload: ContactRemovedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<ContactRemovedEvent>(
      SUBJECTS.CONTACT_REMOVED,
      { type: "CONTACT_REMOVED", payload },
      options
    );
  }

  // ============ Notification Events ============

  /**
   * Publish a notification created event
   */
  async notificationCreated(
    payload: NotificationCreatedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<NotificationCreatedEvent>(
      SUBJECTS.NOTIFICATION_CREATED,
      { type: "NOTIFICATION_CREATED", payload },
      options
    );
  }

  /**
   * Publish a notification read event
   */
  async notificationRead(
    payload: NotificationReadEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<NotificationReadEvent>(
      SUBJECTS.NOTIFICATION_READ,
      { type: "NOTIFICATION_READ", payload },
      options
    );
  }

  // ============ Recording Events ============

  /**
   * Publish a recording started event
   */
  async recordingStarted(
    payload: RecordingStartedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<RecordingStartedEvent>(
      SUBJECTS.RECORDING_STARTED,
      { type: "RECORDING_STARTED", payload },
      options
    );
  }

  /**
   * Publish a recording stopped event
   */
  async recordingStopped(
    payload: RecordingStoppedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<RecordingStoppedEvent>(
      SUBJECTS.RECORDING_STOPPED,
      { type: "RECORDING_STOPPED", payload },
      options
    );
  }

  /**
   * Publish a recording completed event
   */
  async recordingCompleted(
    payload: RecordingCompletedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<RecordingCompletedEvent>(
      SUBJECTS.RECORDING_COMPLETED,
      { type: "RECORDING_COMPLETED", payload },
      options
    );
  }

  /**
   * Publish a recording failed event
   */
  async recordingFailed(
    payload: RecordingFailedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<RecordingFailedEvent>(
      SUBJECTS.RECORDING_FAILED,
      { type: "RECORDING_FAILED", payload },
      options
    );
  }

  // ============ AI Events ============

  /**
   * Publish a transcript requested event
   */
  async transcriptRequested(
    payload: TranscriptRequestedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<TranscriptRequestedEvent>(
      SUBJECTS.TRANSCRIPT_REQUESTED,
      { type: "TRANSCRIPT_REQUESTED", payload },
      options
    );
  }

  /**
   * Publish a transcript ready event
   */
  async transcriptReady(
    payload: TranscriptReadyEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<TranscriptReadyEvent>(
      SUBJECTS.TRANSCRIPT_READY,
      { type: "TRANSCRIPT_READY", payload },
      options
    );
  }

  /**
   * Publish a notes requested event
   */
  async notesRequested(
    payload: NotesRequestedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<NotesRequestedEvent>(
      SUBJECTS.NOTES_REQUESTED,
      { type: "NOTES_REQUESTED", payload },
      options
    );
  }

  /**
   * Publish a notes generated event
   */
  async notesGenerated(
    payload: NotesGeneratedEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<NotesGeneratedEvent>(
      SUBJECTS.NOTES_GENERATED,
      { type: "NOTES_GENERATED", payload },
      options
    );
  }

  // ============ Schedule Events ============

  /**
   * Publish a meeting scheduled event
   */
  async meetingScheduled(
    payload: MeetingScheduledEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<MeetingScheduledEvent>(
      SUBJECTS.MEETING_SCHEDULED,
      { type: "MEETING_SCHEDULED", payload },
      options
    );
  }

  /**
   * Publish a meeting reminder event
   */
  async meetingReminder(
    payload: MeetingReminderEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<MeetingReminderEvent>(
      SUBJECTS.MEETING_REMINDER,
      { type: "MEETING_REMINDER", payload },
      options
    );
  }

  // ============ Cache Events ============

  /**
   * Publish a cache invalidation event
   */
  async invalidateCache(
    payload: CacheInvalidateEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    await this.publish<CacheInvalidateEvent>(
      SUBJECTS.CACHE_INVALIDATE,
      { type: "CACHE_INVALIDATE", payload },
      options
    );
  }

  /**
   * Invalidate cache for a specific user
   */
  async invalidateUserCache(userId: string, options?: PublishOptions): Promise<void> {
    await this.invalidateCache({ userId }, options);
  }

  /**
   * Invalidate cache for a specific call
   */
  async invalidateCallCache(callId: string, options?: PublishOptions): Promise<void> {
    await this.invalidateCache({ callId }, options);
  }

  /**
   * Invalidate cache by pattern
   */
  async invalidateCachePattern(pattern: string, options?: PublishOptions): Promise<void> {
    await this.invalidateCache({ pattern }, options);
  }

  /**
   * Invalidate specific cache keys
   */
  async invalidateCacheKeys(keys: string[], options?: PublishOptions): Promise<void> {
    await this.invalidateCache({ keys }, options);
  }

  // ============ WebSocket Events ============

  /**
   * Broadcast a message via WebSocket
   */
  async wsBroadcast(
    payload: WsBroadcastEvent["payload"],
    options?: PublishOptions
  ): Promise<void> {
    let subject: string;
    switch (payload.target.type) {
      case "user":
        subject = SUBJECTS.WS_BROADCAST_USER;
        break;
      case "room":
        subject = SUBJECTS.WS_BROADCAST_ROOM;
        break;
      case "all":
        subject = SUBJECTS.WS_BROADCAST_ALL;
        break;
      default:
        subject = SUBJECTS.WS_BROADCAST_ALL;
    }

    await this.publish<WsBroadcastEvent>(
      subject,
      { type: "WS_BROADCAST", payload },
      options
    );
  }

  /**
   * Send a WebSocket message to a specific user
   */
  async wsToUser(
    userId: string,
    message: { type: string; data: unknown },
    options?: PublishOptions
  ): Promise<void> {
    await this.wsBroadcast(
      {
        target: { type: "user", id: userId },
        message,
      },
      options
    );
  }

  /**
   * Send a WebSocket message to a room
   */
  async wsToRoom(
    roomId: string,
    message: { type: string; data: unknown },
    options?: PublishOptions
  ): Promise<void> {
    await this.wsBroadcast(
      {
        target: { type: "room", id: roomId },
        message,
      },
      options
    );
  }

  /**
   * Broadcast a WebSocket message to all connected clients
   */
  async wsToAll(
    message: { type: string; data: unknown },
    options?: PublishOptions
  ): Promise<void> {
    await this.wsBroadcast(
      {
        target: { type: "all" },
        message,
      },
      options
    );
  }
}

/**
 * Create an event publisher instance
 */
export function createPublisher(
  client: NatsClient,
  source = "shonen-service"
): EventPublisher {
  return new EventPublisher(client, source);
}
