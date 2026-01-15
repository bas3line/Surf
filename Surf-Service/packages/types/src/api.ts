/**
 * API Types
 * Shared types for API requests and responses
 */

// ============ Response Types ============

/**
 * Standard API response wrapper
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: ApiMeta;
}

/**
 * API error details
 */
export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
  stack?: string;
}

/**
 * API response metadata
 */
export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
  hasMore?: boolean;
  cursor?: string;
  nextCursor?: string;
}

// ============ Pagination Types ============

/**
 * Pagination request options
 */
export interface PaginationRequest {
  page?: number;
  limit?: number;
  cursor?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

/**
 * Paginated response
 */
export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
    nextCursor?: string;
  };
}

// ============ Auth Types ============

/**
 * Login request
 */
export interface LoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

/**
 * Login response
 */
export interface LoginResponse {
  user: UserResponse;
  sessionId: string;
  expiresAt: string;
}

/**
 * Register request
 */
export interface RegisterRequest {
  email: string;
  password: string;
  name: string;
}

/**
 * Register response
 */
export interface RegisterResponse {
  user: UserResponse;
  sessionId: string;
}

/**
 * Session info
 */
export interface SessionInfo {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  lastActivityAt: string;
  userAgent?: string;
  ipAddress?: string;
}

// ============ User Types ============

/**
 * User response
 */
export interface UserResponse {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Update user profile request
 */
export interface UpdateProfileRequest {
  name?: string;
  avatarUrl?: string;
}

/**
 * User settings
 */
export interface UserSettings {
  notifications: {
    email: boolean;
    push: boolean;
    sms: boolean;
  };
  privacy: {
    showOnlineStatus: boolean;
    allowContactRequests: boolean;
  };
  preferences: {
    theme: "light" | "dark" | "system";
    language: string;
    timezone: string;
  };
}

// ============ Call Types ============

/**
 * Create call request
 */
export interface CreateCallRequest {
  name?: string;
  members?: string[];
  accessType?: "open" | "request";
  scheduled?: {
    startTime: string;
    endTime?: string;
  };
}

/**
 * Create call response
 */
export interface CreateCallResponse {
  callId: string;
  shareLink: string;
}

/**
 * Call response
 */
export interface CallResponse {
  id: string;
  name: string;
  creatorId: string;
  creator?: UserResponse;
  accessType: "open" | "request";
  isLocked: boolean;
  startedAt?: string;
  endedAt?: string;
  recordingEnabled: boolean;
  participants: ParticipantResponse[];
  createdAt: string;
}

/**
 * Participant response
 */
export interface ParticipantResponse {
  userId: string;
  user?: UserResponse;
  joinedAt: string;
  leftAt?: string;
  isMuted?: boolean;
  isVideoOff?: boolean;
  role: "host" | "participant" | "viewer";
}

/**
 * Call history response
 */
export interface CallHistoryResponse {
  id: string;
  name: string;
  startedAt: string;
  endedAt?: string;
  duration?: number;
  participantCount: number;
  hasRecording: boolean;
}

// ============ Contact Types ============

/**
 * Contact response
 */
export interface ContactResponse {
  id: string;
  userId: string;
  user: UserResponse;
  addedAt: string;
}

/**
 * Contact request response
 */
export interface ContactRequestResponse {
  id: string;
  senderId: string;
  sender: UserResponse;
  receiverId?: string;
  receiver?: UserResponse;
  receiverEmail?: string;
  status: "pending" | "accepted" | "rejected";
  message?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Send contact request
 */
export interface SendContactRequest {
  email: string;
  message?: string;
}

// ============ Notification Types ============

/**
 * Notification response
 */
export interface NotificationResponse {
  id: string;
  userId: string;
  type: "call" | "contact_request" | "schedule" | "system";
  title: string;
  message: string;
  read: boolean;
  data?: Record<string, unknown>;
  createdAt: string;
}

/**
 * Notification settings
 */
export interface NotificationSettings {
  calls: boolean;
  contactRequests: boolean;
  scheduleReminders: boolean;
  systemNotifications: boolean;
  emailNotifications: boolean;
  pushNotifications: boolean;
}

// ============ Recording Types ============

/**
 * Recording response
 */
export interface RecordingResponse {
  id: string;
  callId: string;
  recorderId: string;
  status: "recording" | "processing" | "completed" | "failed";
  format: "mp4" | "webm" | "mp3";
  size?: number;
  duration?: number;
  url?: string;
  thumbnailUrl?: string;
  createdAt: string;
  completedAt?: string;
}

/**
 * Start recording request
 */
export interface StartRecordingRequest {
  callId: string;
  format?: "mp4" | "webm" | "mp3";
}

// ============ Schedule Types ============

/**
 * Scheduled meeting response
 */
export interface ScheduledMeetingResponse {
  id: string;
  title: string;
  description?: string;
  creatorId: string;
  creator?: UserResponse;
  startTime: string;
  endTime?: string;
  timezone: string;
  recurrence?: RecurrencePattern;
  invitees: InviteeResponse[];
  callId?: string;
  status: "scheduled" | "in_progress" | "completed" | "cancelled";
  createdAt: string;
}

/**
 * Invitee response
 */
export interface InviteeResponse {
  userId?: string;
  user?: UserResponse;
  email: string;
  status: "pending" | "accepted" | "declined" | "tentative";
  respondedAt?: string;
}

/**
 * Recurrence pattern
 */
export interface RecurrencePattern {
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  daysOfWeek?: number[];
  dayOfMonth?: number;
  endDate?: string;
  count?: number;
}

/**
 * Create scheduled meeting request
 */
export interface CreateScheduledMeetingRequest {
  title: string;
  description?: string;
  startTime: string;
  endTime?: string;
  timezone?: string;
  invitees: string[];
  recurrence?: RecurrencePattern;
  sendReminders?: boolean;
}

// ============ Chat Types ============

/**
 * Chat message response
 */
export interface ChatMessageResponse {
  id: string;
  callId: string;
  userId: string;
  user?: UserResponse;
  content: string;
  type: "text" | "system" | "file";
  fileUrl?: string;
  fileName?: string;
  replyToId?: string;
  reactions?: Record<string, string[]>;
  createdAt: string;
  editedAt?: string;
  deletedAt?: string;
}

/**
 * Send chat message request
 */
export interface SendChatMessageRequest {
  content: string;
  type?: "text" | "file";
  fileUrl?: string;
  fileName?: string;
  replyToId?: string;
}

// ============ Poll Types ============

/**
 * Poll response
 */
export interface PollResponse {
  id: string;
  callId: string;
  creatorId: string;
  creator?: UserResponse;
  question: string;
  options: PollOptionResponse[];
  allowMultiple: boolean;
  anonymous: boolean;
  status: "active" | "closed";
  createdAt: string;
  closedAt?: string;
}

/**
 * Poll option response
 */
export interface PollOptionResponse {
  id: string;
  text: string;
  voteCount: number;
  voters?: UserResponse[];
}

/**
 * Create poll request
 */
export interface CreatePollRequest {
  callId: string;
  question: string;
  options: string[];
  allowMultiple?: boolean;
  anonymous?: boolean;
}

// ============ AI Types ============

/**
 * Transcript response
 */
export interface TranscriptResponse {
  id: string;
  callId: string;
  recordingId?: string;
  status: "pending" | "processing" | "completed" | "failed";
  language: string;
  segments: TranscriptSegment[];
  fullText?: string;
  createdAt: string;
  completedAt?: string;
}

/**
 * Transcript segment
 */
export interface TranscriptSegment {
  id: string;
  speakerId?: string;
  speakerName?: string;
  text: string;
  startTime: number;
  endTime: number;
  confidence?: number;
}

/**
 * AI notes response
 */
export interface AiNotesResponse {
  id: string;
  callId: string;
  transcriptId?: string;
  summary: string;
  keyPoints: string[];
  actionItems: ActionItem[];
  topics: string[];
  sentiment?: "positive" | "neutral" | "negative";
  createdAt: string;
}

/**
 * Action item
 */
export interface ActionItem {
  id: string;
  description: string;
  assignee?: string;
  dueDate?: string;
  priority?: "low" | "medium" | "high";
  completed: boolean;
}

// ============ WebSocket Types ============

/**
 * WebSocket message
 */
export interface WsMessage<T = unknown> {
  type: string;
  payload: T;
  correlationId?: string;
  timestamp: number;
}

/**
 * WebSocket notification
 */
export interface WsNotification {
  type: "notification";
  payload: NotificationResponse;
}

/**
 * WebSocket call event
 */
export interface WsCallEvent {
  type: "call.participant_joined" | "call.participant_left" | "call.ended" | "call.locked";
  payload: {
    callId: string;
    userId?: string;
    user?: UserResponse;
    timestamp: string;
  };
}

/**
 * WebSocket presence event
 */
export interface WsPresenceEvent {
  type: "presence.online" | "presence.offline" | "presence.typing";
  payload: {
    userId: string;
    user?: UserResponse;
    callId?: string;
  };
}
