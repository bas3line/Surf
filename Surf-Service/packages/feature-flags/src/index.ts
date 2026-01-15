/**
 * Feature Flags Package
 * A flexible feature flag system for gradual rollouts and A/B testing
 */

// Core types
export type {
  FlagStatus,
  TargetingRule,
  FeatureFlag,
  EvaluationContext,
  EvaluationResult,
  FlagStorage,
  FlagEventType,
  FlagEvent,
  FlagEventListener,
  FeatureFlagConfig,
} from "./types.js";

// Storage implementations
export {
  InMemoryStorage,
  RedisStorage,
  CachedStorage,
  EnvStorage,
  type RedisClient,
} from "./storage.js";

// Client
export {
  FeatureFlagClient,
  initFeatureFlags,
  getFeatureFlagClient,
  isFeatureEnabled,
  evaluateFeature,
} from "./client.js";

// Middleware
export {
  featureFlagsMiddleware,
  featureGate,
  featureCheck,
  getFeatures,
  isEnabled,
  type FeatureFlagMiddlewareConfig,
  type FeatureGateConfig,
  type FeaturesHelper,
} from "./middleware.js";

// ============ Common Feature Flags ============

/**
 * Common feature flag keys
 * Use these as constants to avoid typos
 */
export const FLAGS = {
  // Core features
  DARK_MODE: "dark-mode",
  NEW_UI: "new-ui",
  BETA_FEATURES: "beta-features",

  // Call features
  CALL_RECORDING: "call-recording",
  SCREEN_SHARING: "screen-sharing",
  VIRTUAL_BACKGROUND: "virtual-background",
  NOISE_CANCELLATION: "noise-cancellation",
  HD_VIDEO: "hd-video",
  CALL_TRANSCRIPTION: "call-transcription",

  // Chat features
  CHAT_REACTIONS: "chat-reactions",
  FILE_SHARING: "file-sharing",
  THREADED_REPLIES: "threaded-replies",
  MESSAGE_EDITING: "message-editing",

  // AI features
  AI_ASSISTANT: "ai-assistant",
  AI_SUMMARIZATION: "ai-summarization",
  AI_TRANSLATIONS: "ai-translations",
  SMART_SCHEDULING: "smart-scheduling",

  // Platform features
  MOBILE_APP: "mobile-app",
  DESKTOP_APP: "desktop-app",
  PWA: "pwa",

  // Admin features
  ADMIN_DASHBOARD: "admin-dashboard",
  ANALYTICS: "analytics",
  AUDIT_LOG: "audit-log",

  // Performance
  CDN_ASSETS: "cdn-assets",
  COMPRESSION: "compression",
  LAZY_LOADING: "lazy-loading",

  // Security
  TWO_FACTOR_AUTH: "two-factor-auth",
  SSO: "sso",
  IP_WHITELIST: "ip-whitelist",
} as const;

export type FlagKey = (typeof FLAGS)[keyof typeof FLAGS];

// ============ Flag Presets ============

/**
 * Create a simple on/off flag
 */
export function createSimpleFlag(
  key: string,
  name: string,
  enabled = false
): import("./types.js").FeatureFlag {
  return {
    key,
    name,
    status: enabled ? "enabled" : "disabled",
    defaultValue: enabled,
  };
}

/**
 * Create a percentage rollout flag
 */
export function createRolloutFlag(
  key: string,
  name: string,
  percentage: number
): import("./types.js").FeatureFlag {
  return {
    key,
    name,
    status: "percentage",
    percentage: Math.min(100, Math.max(0, percentage)),
    defaultValue: false,
  };
}

/**
 * Create a targeted flag
 */
export function createTargetedFlag(
  key: string,
  name: string,
  rules: import("./types.js").TargetingRule[]
): import("./types.js").FeatureFlag {
  return {
    key,
    name,
    status: "targeted",
    rules,
    defaultValue: false,
  };
}

/**
 * Create a beta flag (enabled for specific users)
 */
export function createBetaFlag(
  key: string,
  name: string,
  betaUserIds: string[]
): import("./types.js").FeatureFlag {
  return {
    key,
    name,
    status: "targeted",
    rules: [
      {
        id: "beta-users",
        attribute: "userId",
        operator: "in",
        value: betaUserIds,
        enabled: true,
      },
    ],
    defaultValue: false,
    tags: ["beta"],
  };
}

/**
 * Create an internal-only flag
 */
export function createInternalFlag(
  key: string,
  name: string,
  internalDomains: string[] = ["@company.com"]
): import("./types.js").FeatureFlag {
  return {
    key,
    name,
    status: "targeted",
    rules: internalDomains.map((domain, i) => ({
      id: `internal-${i}`,
      attribute: "email",
      operator: "contains" as const,
      value: domain,
      enabled: true,
    })),
    defaultValue: false,
    tags: ["internal"],
  };
}
