/**
 * Cache Configuration
 * Centralized cache key patterns and TTLs
 */

// ============ Cache TTLs (in seconds) ============

/**
 * Cache TTL configuration by entity type
 */
export const CACHE_TTLS = {
  // User data
  user: 600, // 10 minutes
  userProfile: 600,
  userSettings: 1800, // 30 minutes
  userContacts: 600,

  // Call data
  call: 120, // 2 minutes (calls change frequently)
  callParticipants: 60, // 1 minute
  activeCall: 30, // 30 seconds
  callHistory: 300, // 5 minutes

  // Notifications
  notifications: 60, // 1 minute
  notificationCount: 30,

  // Contacts
  contacts: 600,
  contactRequests: 120,

  // Recordings
  recording: 3600, // 1 hour (recordings are immutable)
  recordingList: 300,

  // Sessions
  session: 86400, // 24 hours
  sessionData: 3600,

  // Schedule
  schedule: 300,
  scheduledMeetings: 120,

  // AI/Transcripts
  transcript: 3600,
  aiNotes: 3600,

  // Settings/Config (long TTL)
  systemConfig: 3600,
  featureFlags: 300,

  // Short-lived
  rateLimitInfo: 60,
  healthCheck: 30,

  // Search results
  searchResults: 120,
} as const;

export type CacheTTLKey = keyof typeof CACHE_TTLS;

// ============ Cache Key Prefixes ============

/**
 * Consistent cache key prefixes
 */
export const CACHE_PREFIXES = {
  // User keys
  user: "user",
  userProfile: "user:profile",
  userSettings: "user:settings",
  userContacts: "user:contacts",
  userNotifications: "user:notifications",
  userSessions: "user:sessions",

  // Call keys
  call: "call",
  callParticipants: "call:participants",
  callActive: "call:active",
  callHistory: "call:history",
  callChat: "call:chat",

  // Contact keys
  contacts: "contacts",
  contactRequests: "contacts:requests",
  contactsPending: "contacts:pending",

  // Notification keys
  notifications: "notifications",
  notificationCount: "notifications:count",

  // Recording keys
  recording: "recording",
  recordingList: "recordings:list",
  recordingStatus: "recording:status",

  // Schedule keys
  schedule: "schedule",
  scheduledMeetings: "schedule:meetings",
  scheduleReminders: "schedule:reminders",

  // AI keys
  transcript: "transcript",
  aiNotes: "ai:notes",
  aiSummary: "ai:summary",

  // Rate limiting
  rateLimit: "ratelimit",
  rateLimitUser: "ratelimit:user",
  rateLimitIp: "ratelimit:ip",

  // Session keys
  session: "session",
  sessionData: "session:data",

  // Feature flags
  featureFlag: "feature",
  featureFlagUser: "feature:user",

  // System
  health: "health",
  config: "config",
} as const;

export type CachePrefixKey = keyof typeof CACHE_PREFIXES;

// ============ Cache Key Generators ============

/**
 * Generate consistent cache keys
 */
export const CACHE_KEYS = {
  // User keys
  user: (userId: string) => `${CACHE_PREFIXES.user}:${userId}`,
  userProfile: (userId: string) => `${CACHE_PREFIXES.userProfile}:${userId}`,
  userSettings: (userId: string) => `${CACHE_PREFIXES.userSettings}:${userId}`,
  userContacts: (userId: string) => `${CACHE_PREFIXES.userContacts}:${userId}`,
  userNotifications: (userId: string) => `${CACHE_PREFIXES.userNotifications}:${userId}`,
  userSessions: (userId: string) => `${CACHE_PREFIXES.userSessions}:${userId}`,

  // Call keys
  call: (callId: string) => `${CACHE_PREFIXES.call}:${callId}`,
  callParticipants: (callId: string) => `${CACHE_PREFIXES.callParticipants}:${callId}`,
  callActive: (userId: string) => `${CACHE_PREFIXES.callActive}:${userId}`,
  callHistory: (userId: string) => `${CACHE_PREFIXES.callHistory}:${userId}`,
  callChat: (callId: string) => `${CACHE_PREFIXES.callChat}:${callId}`,

  // Contact keys
  contacts: (userId: string) => `${CACHE_PREFIXES.contacts}:${userId}`,
  contactRequests: (userId: string) => `${CACHE_PREFIXES.contactRequests}:${userId}`,
  contactsPending: (userId: string) => `${CACHE_PREFIXES.contactsPending}:${userId}`,

  // Notification keys
  notifications: (userId: string) => `${CACHE_PREFIXES.notifications}:${userId}`,
  notificationCount: (userId: string) => `${CACHE_PREFIXES.notificationCount}:${userId}`,

  // Recording keys
  recording: (recordingId: string) => `${CACHE_PREFIXES.recording}:${recordingId}`,
  recordingList: (userId: string) => `${CACHE_PREFIXES.recordingList}:${userId}`,
  recordingStatus: (recordingId: string) => `${CACHE_PREFIXES.recordingStatus}:${recordingId}`,

  // Schedule keys
  schedule: (userId: string) => `${CACHE_PREFIXES.schedule}:${userId}`,
  scheduledMeetings: (userId: string) => `${CACHE_PREFIXES.scheduledMeetings}:${userId}`,
  scheduleReminders: (userId: string) => `${CACHE_PREFIXES.scheduleReminders}:${userId}`,

  // AI keys
  transcript: (callId: string) => `${CACHE_PREFIXES.transcript}:${callId}`,
  aiNotes: (callId: string) => `${CACHE_PREFIXES.aiNotes}:${callId}`,
  aiSummary: (callId: string) => `${CACHE_PREFIXES.aiSummary}:${callId}`,

  // Rate limiting
  rateLimit: (endpoint: string, identifier: string) =>
    `${CACHE_PREFIXES.rateLimit}:${endpoint}:${identifier}`,
  rateLimitUser: (userId: string, endpoint?: string) =>
    endpoint
      ? `${CACHE_PREFIXES.rateLimitUser}:${userId}:${endpoint}`
      : `${CACHE_PREFIXES.rateLimitUser}:${userId}`,
  rateLimitIp: (ip: string, endpoint?: string) =>
    endpoint
      ? `${CACHE_PREFIXES.rateLimitIp}:${ip}:${endpoint}`
      : `${CACHE_PREFIXES.rateLimitIp}:${ip}`,

  // Session keys
  session: (sessionId: string) => `${CACHE_PREFIXES.session}:${sessionId}`,
  sessionData: (sessionId: string) => `${CACHE_PREFIXES.sessionData}:${sessionId}`,

  // Feature flags
  featureFlag: (flagKey: string) => `${CACHE_PREFIXES.featureFlag}:${flagKey}`,
  featureFlagUser: (userId: string, flagKey: string) =>
    `${CACHE_PREFIXES.featureFlagUser}:${userId}:${flagKey}`,

  // System
  health: () => `${CACHE_PREFIXES.health}:status`,
  config: (key: string) => `${CACHE_PREFIXES.config}:${key}`,
} as const;

// ============ Cache Invalidation Patterns ============

/**
 * Cache invalidation patterns for batch operations
 */
export const CACHE_PATTERNS = {
  /** All data for a specific user */
  allUserData: (userId: string) => [
    CACHE_KEYS.user(userId),
    CACHE_KEYS.userProfile(userId),
    CACHE_KEYS.userSettings(userId),
    CACHE_KEYS.userContacts(userId),
    CACHE_KEYS.userNotifications(userId),
    CACHE_KEYS.userSessions(userId),
    CACHE_KEYS.contacts(userId),
    CACHE_KEYS.notifications(userId),
    CACHE_KEYS.notificationCount(userId),
    CACHE_KEYS.callHistory(userId),
    CACHE_KEYS.recordingList(userId),
    CACHE_KEYS.schedule(userId),
  ],

  /** All data for a specific call */
  allCallData: (callId: string) => [
    CACHE_KEYS.call(callId),
    CACHE_KEYS.callParticipants(callId),
    CACHE_KEYS.callChat(callId),
    CACHE_KEYS.transcript(callId),
    CACHE_KEYS.aiNotes(callId),
    CACHE_KEYS.aiSummary(callId),
  ],

  /** User's contact-related data */
  userContactData: (userId: string) => [
    CACHE_KEYS.userContacts(userId),
    CACHE_KEYS.contacts(userId),
    CACHE_KEYS.contactRequests(userId),
    CACHE_KEYS.contactsPending(userId),
  ],

  /** User's notification-related data */
  userNotificationData: (userId: string) => [
    CACHE_KEYS.userNotifications(userId),
    CACHE_KEYS.notifications(userId),
    CACHE_KEYS.notificationCount(userId),
  ],
};

// ============ Cache Warming Configuration ============

/**
 * Cache warming configuration for hot data
 */
export const CACHE_WARMING_CONFIG = {
  /** Enable cache warming on startup */
  enabled: true,

  /** Warm cache every N seconds (0 = only on startup) */
  intervalSeconds: 0,

  /** Data to warm */
  warmers: [
    {
      name: "active-calls",
      description: "Currently active calls",
      ttl: CACHE_TTLS.activeCall,
    },
    {
      name: "feature-flags",
      description: "Feature flag configurations",
      ttl: CACHE_TTLS.featureFlags,
    },
    {
      name: "system-config",
      description: "System configuration",
      ttl: CACHE_TTLS.systemConfig,
    },
  ],
} as const;

// ============ Type Exports ============

export type CacheKey = ReturnType<(typeof CACHE_KEYS)[keyof typeof CACHE_KEYS]>;
