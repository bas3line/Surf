/**
 * NATS Subject Naming Conventions
 * All event subjects follow the pattern: surf.<domain>.<action>
 */

export const SUBJECTS = {
  // Call Events
  CALL_CREATED: "surf.call.created",
  CALL_ENDED: "surf.call.ended",
  CALL_PARTICIPANT_JOINED: "surf.call.participant.joined",
  CALL_PARTICIPANT_LEFT: "surf.call.participant.left",
  CALL_LOCKED: "surf.call.locked",
  CALL_UNLOCKED: "surf.call.unlocked",
  CALL_SETTINGS_UPDATED: "surf.call.settings.updated",

  // User Events
  USER_CREATED: "surf.user.created",
  USER_UPDATED: "surf.user.updated",
  USER_DELETED: "surf.user.deleted",
  USER_SESSION_CREATED: "surf.user.session.created",
  USER_SESSION_EXPIRED: "surf.user.session.expired",

  // Contact Events
  CONTACT_REQUEST_SENT: "surf.contact.request.sent",
  CONTACT_REQUEST_ACCEPTED: "surf.contact.request.accepted",
  CONTACT_REQUEST_REJECTED: "surf.contact.request.rejected",
  CONTACT_REMOVED: "surf.contact.removed",

  // Notification Events
  NOTIFICATION_CREATED: "surf.notification.created",
  NOTIFICATION_READ: "surf.notification.read",
  NOTIFICATION_DELETED: "surf.notification.deleted",

  // Recording Events
  RECORDING_STARTED: "surf.recording.started",
  RECORDING_STOPPED: "surf.recording.stopped",
  RECORDING_PROCESSING: "surf.recording.processing",
  RECORDING_COMPLETED: "surf.recording.completed",
  RECORDING_FAILED: "surf.recording.failed",
  RECORDING_DELETED: "surf.recording.deleted",

  // AI Events
  TRANSCRIPT_REQUESTED: "surf.ai.transcript.requested",
  TRANSCRIPT_READY: "surf.ai.transcript.ready",
  NOTES_REQUESTED: "surf.ai.notes.requested",
  NOTES_GENERATED: "surf.ai.notes.generated",
  AI_PROCESSING_FAILED: "surf.ai.processing.failed",

  // Schedule Events
  MEETING_SCHEDULED: "surf.schedule.meeting.created",
  MEETING_UPDATED: "surf.schedule.meeting.updated",
  MEETING_CANCELLED: "surf.schedule.meeting.cancelled",
  MEETING_REMINDER: "surf.schedule.meeting.reminder",
  MEETING_STARTED: "surf.schedule.meeting.started",

  // Chat Events
  CHAT_MESSAGE_SENT: "surf.chat.message.sent",
  CHAT_MESSAGE_DELETED: "surf.chat.message.deleted",

  // Poll Events
  POLL_CREATED: "surf.poll.created",
  POLL_VOTED: "surf.poll.voted",
  POLL_CLOSED: "surf.poll.closed",

  // Whiteboard Events
  WHITEBOARD_CREATED: "surf.whiteboard.created",
  WHITEBOARD_UPDATED: "surf.whiteboard.updated",
  WHITEBOARD_ELEMENT_ADDED: "surf.whiteboard.element.added",
  WHITEBOARD_ELEMENT_REMOVED: "surf.whiteboard.element.removed",

  // Cache Invalidation
  CACHE_INVALIDATE: "surf.cache.invalidate",
  CACHE_INVALIDATE_USER: "surf.cache.invalidate.user",
  CACHE_INVALIDATE_CALL: "surf.cache.invalidate.call",
  CACHE_INVALIDATE_PATTERN: "surf.cache.invalidate.pattern",

  // Media Service Events (from Shonen-Media)
  MEDIA_PARTICIPANT_CONNECTED: "surf.media.participant.connected",
  MEDIA_PARTICIPANT_DISCONNECTED: "surf.media.participant.disconnected",
  MEDIA_RECORDING_CHUNK: "surf.media.recording.chunk",
  MEDIA_QUALITY_CHANGED: "surf.media.quality.changed",

  // WebSocket Broadcast Events
  WS_BROADCAST_USER: "surf.ws.broadcast.user",
  WS_BROADCAST_ROOM: "surf.ws.broadcast.room",
  WS_BROADCAST_ALL: "surf.ws.broadcast.all",
} as const;

/**
 * Subject type for type safety
 */
export type Subject = (typeof SUBJECTS)[keyof typeof SUBJECTS];

/**
 * Subject patterns for subscriptions
 */
export const SUBJECT_PATTERNS = {
  /** All call events */
  ALL_CALL_EVENTS: "surf.call.>",
  /** All user events */
  ALL_USER_EVENTS: "surf.user.>",
  /** All contact events */
  ALL_CONTACT_EVENTS: "surf.contact.>",
  /** All notification events */
  ALL_NOTIFICATION_EVENTS: "surf.notification.>",
  /** All recording events */
  ALL_RECORDING_EVENTS: "surf.recording.>",
  /** All AI events */
  ALL_AI_EVENTS: "surf.ai.>",
  /** All schedule events */
  ALL_SCHEDULE_EVENTS: "surf.schedule.>",
  /** All cache invalidation events */
  ALL_CACHE_EVENTS: "surf.cache.>",
  /** All media service events */
  ALL_MEDIA_EVENTS: "surf.media.>",
  /** All WebSocket broadcast events */
  ALL_WS_EVENTS: "surf.ws.>",
  /** All events */
  ALL_EVENTS: "surf.>",
} as const;
