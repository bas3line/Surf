export const CACHE_TTL = {
  USER_PROFILE: 600,
  USER_CALLS: 120,
  USER_CONTACTS: 600,
  USER_NOTIFICATIONS: 60,
  USER_SETTINGS: 600,
  CALL: 300,
  ROOM: 300,
  TEAM: 600,
  TEAM_MEMBERS: 300,
  RECORDING: 600,
  SESSION: 86400,
} as const;

export const RATE_LIMITS = {
  AUTH: { limit: 10, window: 60 },
  API_GENERAL: { limit: 100, window: 60 },
  CALLS_CREATE: { limit: 20, window: 60 },
  INVITATIONS: { limit: 50, window: 60 },
  CONTACTS: { limit: 30, window: 60 },
  NOTIFICATIONS: { limit: 100, window: 60 },
  UPLOADS: { limit: 10, window: 60 },
} as const;

export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

export const FILE_LIMITS = {
  MAX_IMAGE_SIZE: 5 * 1024 * 1024,
  MAX_RECORDING_SIZE: 500 * 1024 * 1024,
  ALLOWED_IMAGE_TYPES: ["image/jpeg", "image/png", "image/gif", "image/webp"],
  ALLOWED_AUDIO_TYPES: ["audio/webm", "audio/mp4", "audio/mpeg"],
  ALLOWED_VIDEO_TYPES: ["video/webm", "video/mp4"],
} as const;

export const CALL_CODE_LENGTH = 6;
export const CALL_CODE_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

export const ALLOWED_ORIGINS = [
  "https://surf.live",
  "https://staging.surf.live",
  "https://surf-web.vercel.app",
] as const;

export const DEV_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
] as const;
