import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  bigint,
  pgEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// User Role Enum
export const userRoleEnum = pgEnum("user_role", [
  "user",
  "admin",
  "moderator",
]);

// Auth schema
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified")
    .$defaultFn(() => false)
    .notNull(),
  image: text("image"),
  role: userRoleEnum("role").notNull().default("user"),
  createdAt: timestamp("created_at")
    .$defaultFn(() => /* @__PURE__ */ new Date())
    .notNull(),
  updatedAt: timestamp("updated_at")
    .$defaultFn(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").$defaultFn(
    () => /* @__PURE__ */ new Date()
  ),
  updatedAt: timestamp("updated_at").$defaultFn(
    () => /* @__PURE__ */ new Date()
  ),
});



// Rate Limiting Schema
export const rateLimitAttempts = pgTable("rate_limit_attempts", {
  identifier: text("identifier").primaryKey(), // e.g., IP address
  count: integer("count").notNull().default(1),
  expiresAt: timestamp("expires_at", {
    mode: "date",
    withTimezone: true,
  }).notNull(),
});

// Room Schema
export const room = pgTable("room", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at")
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: timestamp("updated_at")
    .$defaultFn(() => new Date())
    .notNull(),
  joinCode: text("join_code").notNull(),
  requireAccessBeforeJoining: boolean("require_access_before_joining")
    .notNull()
    .default(false),
});

// Contact Request Status Enum
export const contactRequestStatusEnum = pgEnum("contact_request_status", [
  "pending",
  "accepted",
  "rejected",
]);

export const contactRequests = pgTable("contact_requests", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  senderId: text("sender_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  receiverEmail: text("receiver_email").notNull(),
  receiverId: text("receiver_id")
    .references(() => user.id, { onDelete: "cascade" }),
  status: contactRequestStatusEnum("status").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at")
    .$defaultFn(() => new Date())
    .notNull(),
}, (table) => ({
  senderIdx: index("contact_requests_sender_id_idx").on(table.senderId),
  receiverEmailIdx: index("contact_requests_receiver_email_idx").on(table.receiverEmail),
  receiverIdIdx: index("contact_requests_receiver_id_idx").on(table.receiverId),
}));

export const contacts = pgTable(
  "contacts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index("contacts_user_id_idx").on(table.userId),
    index("contacts_contact_id_idx").on(table.contactId),
    // Unique constraint to prevent duplicate contacts
    uniqueIndex("contacts_user_contact_unique_idx").on(table.userId, table.contactId),
  ]
);

// Call Invitation Status Enum
export const callInvitationStatusEnum = pgEnum("call_invitation_status", [
  "pending",
  "accepted",
  "rejected",
]);

// Meeting Access Type Enum
export const meetingAccessTypeEnum = pgEnum("meeting_access_type", [
  "open",      // Anyone with the link can join directly
  "request",   // Users must request to join and be approved by creator
]);

// Calls Table
export const calls = pgTable(
  "calls",
  {
    id: text("id").primaryKey(), // 6-char code generado manualmente
    name: text("name").notNull(),
    creatorId: text("creator_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Meeting access type - "open" for anyone to join, "request" requires approval
    accessType: meetingAccessTypeEnum("access_type").notNull().default("open"),
    // Waiting room settings
    waitingRoomEnabled: boolean("waiting_room_enabled").notNull().default(false),
    // Recording settings
    recordingEnabled: boolean("recording_enabled").notNull().default(false),
    isRecording: boolean("is_recording").notNull().default(false),
    // Meeting lock settings - prevents new participants from joining
    isLocked: boolean("is_locked").notNull().default(false),
    // AI Transcription - meeting-level structured transcript with speaker labels
    // Format: JSON array of {speaker: string, text: string, timestamp: number}
    aiTranscript: text("ai_transcript"),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
    endedAt: timestamp("ended_at"),
  },
  (table) => [
    index("calls_creator_id_idx").on(table.creatorId),
  ]
);

// Call Participants Table - tracks actual participation in calls
export const callParticipants = pgTable(
  "call_participants",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at")
      .$defaultFn(() => new Date())
      .notNull(),
    leftAt: timestamp("left_at"),
  },
  (table) => [
    index("call_participants_call_id_idx").on(table.callId),
    index("call_participants_user_id_idx").on(table.userId),
    // Unique constraint to prevent duplicate participants in same call
    uniqueIndex("call_participants_call_user_unique_idx").on(table.callId, table.userId),
  ]
);

// Call Invitations Table
export const callInvitations = pgTable(
  "call_invitations",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    inviteeId: text("invitee_id")
      .references(() => user.id, { onDelete: "set null" }),
    inviteeEmail: text("invitee_email").notNull(),
    status: callInvitationStatusEnum("status").notNull(),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index("call_invitations_call_id_idx").on(table.callId),
    index("call_invitations_invitee_id_idx").on(table.inviteeId),
    // Unique constraint to prevent duplicate invitations for same user/call
    uniqueIndex("call_invitations_call_invitee_unique_idx").on(table.callId, table.inviteeEmail),
  ]
);

// Notifications Table
export const notifications = pgTable("notifications", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  message: text("message").notNull(),
  type: text("type", { enum: ["call", "contact_request", "schedule"] }).notNull(),
  callId: text("call_id")
    .references(() => calls.id, { onDelete: "set null" }),
  contactRequestId: text("contact_request_id")
    .references(() => contactRequests.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at")
    .$defaultFn(() => new Date())
    .notNull(),
}, (table) => ({
  userIdx: index("notifications_user_id_idx").on(table.userId),
}));

// Call Join Request Status Enum
export const callJoinRequestStatusEnum = pgEnum("call_join_request_status", [
  "pending",
  "approved",
  "rejected",
]);

// Call Join Requests Table
export const callJoinRequests = pgTable(
  "call_join_requests",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    requesterId: text("requester_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: callJoinRequestStatusEnum("status")
      .notNull()
      .$default(() => "pending"),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index("call_join_requests_call_id_idx").on(table.callId),
    index("call_join_requests_requester_id_idx").on(table.requesterId),
  ]
);

// Hidden Calls Table
export const hiddenCalls = pgTable(
  "hidden_calls",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    hiddenAt: timestamp("hidden_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    callIdIdx: index("hidden_calls_call_id_idx").on(table.callId),
    userIdIdx: index("hidden_calls_user_id_idx").on(table.userId),
    // Ensure a call can only be hidden once per user
    uniqueIdx: uniqueIndex("hidden_calls_call_user_unique_idx").on(table.callId, table.userId),
  })
);

// User Settings Table
export const userSettings = pgTable("user_settings", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  // Notification preferences
  emailNotifications: boolean("email_notifications").notNull().default(true),
  callInviteNotifications: boolean("call_invite_notifications").notNull().default(true),
  contactRequestNotifications: boolean("contact_request_notifications").notNull().default(true),
  meetingReminderNotifications: boolean("meeting_reminder_notifications").notNull().default(true),
  // Call preferences
  muteOnJoin: boolean("mute_on_join").notNull().default(false),
  videoOffOnJoin: boolean("video_off_on_join").notNull().default(false),
  // Timestamps
  createdAt: timestamp("created_at")
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: timestamp("updated_at")
    .$defaultFn(() => new Date())
    .notNull(),
});

// Recurrence Pattern Enum
export const recurrencePatternEnum = pgEnum("recurrence_pattern", [
  "none",
  "daily",
  "weekly",
  "biweekly",
  "monthly",
]);

// Scheduled Meetings Table
export const scheduledMeetings = pgTable(
  "scheduled_meetings",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    title: text("title").notNull(),
    description: text("description"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    duration: integer("duration").notNull().default(30), // duration in minutes
    creatorId: text("creator_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    inviteeEmail: text("invitee_email").notNull(),
    inviteeId: text("invitee_id")
      .references(() => user.id, { onDelete: "set null" }),
    callId: text("call_id")
      .references(() => calls.id, { onDelete: "set null" }),
    emailSent: boolean("email_sent").notNull().default(false),
    // Recurring meeting fields
    recurrencePattern: recurrencePatternEnum("recurrence_pattern").notNull().default("none"),
    recurrenceEndDate: timestamp("recurrence_end_date", { withTimezone: true }),
    parentMeetingId: text("parent_meeting_id")
      .references((): any => scheduledMeetings.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    creatorIdx: index("scheduled_meetings_creator_id_idx").on(table.creatorId),
    inviteeIdx: index("scheduled_meetings_invitee_id_idx").on(table.inviteeId),
    scheduledAtIdx: index("scheduled_meetings_scheduled_at_idx").on(table.scheduledAt),
    parentMeetingIdx: index("scheduled_meetings_parent_meeting_id_idx").on(table.parentMeetingId),
  })
);

// Recording Status Enum
export const recordingStatusEnum = pgEnum("recording_status", [
  "recording",
  "processing",
  "completed",
  "failed",
]);

// Call Recordings Table
export const callRecordings = pgTable(
  "call_recordings",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    recorderId: text("recorder_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: recordingStatusEnum("status").notNull().default("recording"),
    fileName: text("file_name"),
    fileSize: bigint("file_size", { mode: "number" }), // in bytes - supports files >2GB
    duration: integer("duration"), // in seconds
    storageUrl: text("storage_url"),
    storageKey: text("storage_key"), // R2 object key
    thumbnailUrl: text("thumbnail_url"), // R2 thumbnail URL
    thumbnailKey: text("thumbnail_key"), // R2 thumbnail object key
    expiresAt: timestamp("expires_at"), // Auto-delete after 7 days
    startedAt: timestamp("started_at")
      .$defaultFn(() => new Date())
      .notNull(),
    endedAt: timestamp("ended_at"),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    callIdIdx: index("call_recordings_call_id_idx").on(table.callId),
    recorderIdIdx: index("call_recordings_recorder_id_idx").on(table.recorderId),
    statusIdx: index("call_recordings_status_idx").on(table.status),
    expiresAtIdx: index("call_recordings_expires_at_idx").on(table.expiresAt),
  })
);

// Chat Messages Table (for persistence)
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    senderId: text("sender_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    message: text("message").notNull(),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    callIdIdx: index("chat_messages_call_id_idx").on(table.callId),
    senderIdIdx: index("chat_messages_sender_id_idx").on(table.senderId),
    createdAtIdx: index("chat_messages_created_at_idx").on(table.createdAt),
  })
);

// Whiteboard Tables
export const whiteboards = pgTable(
  "whiteboards",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    name: text("name").notNull().default("Untitled Whiteboard"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: timestamp("updated_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    callIdIdx: index("whiteboards_call_id_idx").on(table.callId),
    createdByIdx: index("whiteboards_created_by_idx").on(table.createdBy),
  })
);

export const whiteboardElements = pgTable(
  "whiteboard_elements",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    whiteboardId: text("whiteboard_id")
      .notNull()
      .references(() => whiteboards.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["path", "rectangle", "ellipse", "text", "line", "arrow", "image"] }).notNull(),
    data: text("data").notNull(), // JSON stringified element data (points, dimensions, color, etc.)
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: timestamp("updated_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    whiteboardIdIdx: index("whiteboard_elements_whiteboard_id_idx").on(table.whiteboardId),
  })
);

// Meeting Notes Tables
export const meetingNotes = pgTable(
  "meeting_notes",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Meeting Notes"),
    content: text("content").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    lastEditedBy: text("last_edited_by")
      .references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: timestamp("updated_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    callIdIdx: index("meeting_notes_call_id_idx").on(table.callId),
    createdByIdx: index("meeting_notes_created_by_idx").on(table.createdBy),
  })
);

// Poll Status Enum
export const pollStatusEnum = pgEnum("poll_status", ["active", "closed"]);

// Polls Tables
export const polls = pgTable(
  "polls",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    allowMultipleAnswers: boolean("allow_multiple_answers").notNull().default(false),
    isAnonymous: boolean("is_anonymous").notNull().default(false),
    status: pollStatusEnum("status").notNull().default("active"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    closedAt: timestamp("closed_at"),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    callIdIdx: index("polls_call_id_idx").on(table.callId),
    createdByIdx: index("polls_created_by_idx").on(table.createdBy),
    statusIdx: index("polls_status_idx").on(table.status),
  })
);

export const pollOptions = pgTable(
  "poll_options",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    pollId: text("poll_id")
      .notNull()
      .references(() => polls.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    orderIndex: integer("order_index").notNull().default(0),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    pollIdIdx: index("poll_options_poll_id_idx").on(table.pollId),
  })
);

export const pollVotes = pgTable(
  "poll_votes",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    pollId: text("poll_id")
      .notNull()
      .references(() => polls.id, { onDelete: "cascade" }),
    optionId: text("option_id")
      .notNull()
      .references(() => pollOptions.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    pollIdIdx: index("poll_votes_poll_id_idx").on(table.pollId),
    optionIdIdx: index("poll_votes_option_id_idx").on(table.optionId),
    userIdIdx: index("poll_votes_user_id_idx").on(table.userId),
    uniqueVoteIdx: uniqueIndex("poll_votes_unique_idx").on(table.pollId, table.optionId, table.userId),
  })
);

// Note Sentiment Enum
export const noteSentimentEnum = pgEnum("note_sentiment", [
  "positive",
  "neutral",
  "negative",
]);

// AI Generated Notes Table - stores AI-generated meeting notes
export const aiGeneratedNotes = pgTable(
  "ai_generated_notes",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Source reference - either a meeting (call) or a recording
    callId: text("call_id")
      .references(() => calls.id, { onDelete: "set null" }),
    recordingId: text("recording_id")
      .references(() => callRecordings.id, { onDelete: "set null" }),
    // Note content
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    keyPoints: text("key_points").notNull(), // JSON array of strings
    actionItems: text("action_items").notNull(), // JSON array of action item objects
    decisions: text("decisions").notNull(), // JSON array of strings
    nextSteps: text("next_steps").notNull(), // JSON array of strings
    topics: text("topics"), // JSON array of topic objects
    highlights: text("highlights"), // JSON array of highlight objects
    sentiment: noteSentimentEnum("sentiment").notNull().default("neutral"),
    // Metadata
    participants: text("participants"), // JSON array of participant names
    meetingDate: timestamp("meeting_date", { withTimezone: true }),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: timestamp("updated_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    userIdIdx: index("ai_generated_notes_user_id_idx").on(table.userId),
    callIdIdx: index("ai_generated_notes_call_id_idx").on(table.callId),
    recordingIdIdx: index("ai_generated_notes_recording_id_idx").on(table.recordingId),
    createdAtIdx: index("ai_generated_notes_created_at_idx").on(table.createdAt),
  })
);

// AI Note Shares Table - tracks sharing of AI notes between users
export const aiNoteShares = pgTable(
  "ai_note_shares",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    noteId: text("note_id")
      .notNull()
      .references(() => aiGeneratedNotes.id, { onDelete: "cascade" }),
    sharedWithUserId: text("shared_with_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sharedByUserId: text("shared_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    noteIdIdx: index("ai_note_shares_note_id_idx").on(table.noteId),
    sharedWithUserIdIdx: index("ai_note_shares_shared_with_user_id_idx").on(table.sharedWithUserId),
    uniqueShareIdx: uniqueIndex("ai_note_shares_unique_idx").on(table.noteId, table.sharedWithUserId),
  })
);

// Call Feedback Rating Enum
export const callFeedbackRatingEnum = pgEnum("call_feedback_rating", [
  "bad",
  "not_bad",
  "good",
]);

// Call Feedback Table - stores user feedback after calls
export const callFeedback = pgTable(
  "call_feedback",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    userEmail: text("user_email").notNull(),
    rating: callFeedbackRatingEnum("rating").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    callIdIdx: index("call_feedback_call_id_idx").on(table.callId),
    userIdIdx: index("call_feedback_user_id_idx").on(table.userId),
    uniqueFeedbackIdx: uniqueIndex("call_feedback_unique_idx").on(table.callId, table.userId),
  })
);

// Reaction Type Enum
export const reactionTypeEnum = pgEnum("reaction_type", [
  "thumbs_up",
  "thumbs_down",
  "heart",
  "clap",
  "laugh",
  "surprised",
  "thinking",
  "celebrate",
  "raise_hand",
]);

// Calendar Provider Enum
export const calendarProviderEnum = pgEnum("calendar_provider", [
  "google",
  "outlook",
]);

// Calendar Sync Status Enum
export const calendarSyncStatusEnum = pgEnum("calendar_sync_status", [
  "active",
  "paused",
  "error",
  "disconnected",
]);

// Calendar Connections Table - stores user's connected calendar accounts
export const calendarConnections = pgTable(
  "calendar_connections",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: calendarProviderEnum("provider").notNull(),
    accessToken: text("access_token").notNull(),
    refreshToken: text("refresh_token"),
    tokenExpiresAt: timestamp("token_expires_at"),
    calendarId: text("calendar_id"), // Primary calendar ID for this connection
    email: text("email"), // Email associated with calendar account
    syncStatus: calendarSyncStatusEnum("sync_status").notNull().default("active"),
    lastSyncAt: timestamp("last_sync_at"),
    syncError: text("sync_error"),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: timestamp("updated_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    userIdIdx: index("calendar_connections_user_id_idx").on(table.userId),
    providerIdx: index("calendar_connections_provider_idx").on(table.provider),
    uniqueUserProviderIdx: uniqueIndex("calendar_connections_user_provider_unique_idx").on(table.userId, table.provider),
  })
);

// Synced Calendar Events Table - stores events synced from external calendars
export const syncedCalendarEvents = pgTable(
  "synced_calendar_events",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    connectionId: text("connection_id")
      .notNull()
      .references(() => calendarConnections.id, { onDelete: "cascade" }),
    externalEventId: text("external_event_id").notNull(), // ID from Google/Outlook
    title: text("title").notNull(),
    description: text("description"),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    allDay: boolean("all_day").notNull().default(false),
    location: text("location"),
    meetingUrl: text("meeting_url"), // External meeting URL if any
    attendees: text("attendees"), // JSON array of attendee emails
    // Link to our meeting if created from this event
    scheduledMeetingId: text("scheduled_meeting_id")
      .references(() => scheduledMeetings.id, { onDelete: "set null" }),
    callId: text("call_id")
      .references(() => calls.id, { onDelete: "set null" }),
    syncedAt: timestamp("synced_at")
      .$defaultFn(() => new Date())
      .notNull(),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: timestamp("updated_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    connectionIdIdx: index("synced_calendar_events_connection_id_idx").on(table.connectionId),
    externalEventIdIdx: index("synced_calendar_events_external_event_id_idx").on(table.externalEventId),
    startTimeIdx: index("synced_calendar_events_start_time_idx").on(table.startTime),
    uniqueExternalEventIdx: uniqueIndex("synced_calendar_events_unique_idx").on(table.connectionId, table.externalEventId),
  })
);

// Meeting Analytics Snapshots Table - stores aggregated analytics data
export const meetingAnalyticsSnapshots = pgTable(
  "meeting_analytics_snapshots",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    date: timestamp("date", { mode: "date" }).notNull(), // Date for this snapshot
    // Meeting counts
    totalMeetings: integer("total_meetings").notNull().default(0),
    hostedMeetings: integer("hosted_meetings").notNull().default(0),
    attendedMeetings: integer("attended_meetings").notNull().default(0),
    scheduledMeetings: integer("scheduled_meetings").notNull().default(0),
    // Duration stats (in minutes)
    totalDuration: integer("total_duration").notNull().default(0),
    averageDuration: integer("average_duration").notNull().default(0),
    // Participant stats
    totalParticipants: integer("total_participants").notNull().default(0),
    averageParticipants: integer("average_participants").notNull().default(0),
    uniqueParticipants: integer("unique_participants").notNull().default(0),
    // Engagement stats
    meetingsWithRecording: integer("meetings_with_recording").notNull().default(0),
    meetingsWithChat: integer("meetings_with_chat").notNull().default(0),
    meetingsWithPolls: integer("meetings_with_polls").notNull().default(0),
    meetingsWithWhiteboard: integer("meetings_with_whiteboard").notNull().default(0),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    userIdIdx: index("meeting_analytics_snapshots_user_id_idx").on(table.userId),
    dateIdx: index("meeting_analytics_snapshots_date_idx").on(table.date),
    uniqueUserDateIdx: uniqueIndex("meeting_analytics_snapshots_unique_idx").on(table.userId, table.date),
  })
);

// Reactions Table (for live reactions during calls)
export const callReactions = pgTable(
  "call_reactions",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: reactionTypeEnum("type").notNull(),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => ({
    callIdIdx: index("call_reactions_call_id_idx").on(table.callId),
    userIdIdx: index("call_reactions_user_id_idx").on(table.userId),
    createdAtIdx: index("call_reactions_created_at_idx").on(table.createdAt),
  })
);

const schema = {
  user,
  session,
  account,
  verification,
  rateLimitAttempts,
  room,
  contactRequests,
  contacts,
  calls,
  callParticipants,
  callInvitations,
  notifications,
  callJoinRequests,
  hiddenCalls,
  userSettings,
  scheduledMeetings,
  callRecordings,
  chatMessages,
  whiteboards,
  whiteboardElements,
  meetingNotes,
  polls,
  pollOptions,
  pollVotes,
  aiGeneratedNotes,
  aiNoteShares,
  callFeedback,
  callReactions,
  calendarConnections,
  syncedCalendarEvents,
  meetingAnalyticsSnapshots,
};

export default schema;
