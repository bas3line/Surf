/**
 * Feature Flags Types
 * Type definitions for the feature flag system
 */

// ============ Core Types ============

/**
 * Feature flag status
 */
export type FlagStatus = "enabled" | "disabled" | "percentage" | "targeted";

/**
 * Targeting rules for feature flags
 */
export interface TargetingRule {
  /** Rule ID */
  id: string;
  /** Attribute to match (e.g., "userId", "email", "country") */
  attribute: string;
  /** Operator for comparison */
  operator: "equals" | "not_equals" | "contains" | "not_contains" | "in" | "not_in" | "matches" | "greater_than" | "less_than";
  /** Value(s) to match against */
  value: string | number | boolean | string[];
  /** Enable flag if rule matches */
  enabled: boolean;
}

/**
 * Feature flag definition
 */
export interface FeatureFlag {
  /** Flag key (unique identifier) */
  key: string;
  /** Human-readable name */
  name: string;
  /** Description of the flag */
  description?: string;
  /** Current status */
  status: FlagStatus;
  /** Percentage rollout (0-100) for percentage status */
  percentage?: number;
  /** Targeting rules for targeted status */
  rules?: TargetingRule[];
  /** Default value when no rules match */
  defaultValue: boolean;
  /** Tags for organization */
  tags?: string[];
  /** Owner/team responsible */
  owner?: string;
  /** Creation timestamp */
  createdAt?: Date;
  /** Last update timestamp */
  updatedAt?: Date;
  /** Expiration date (for temporary flags) */
  expiresAt?: Date;
}

/**
 * Evaluation context (user/request context)
 */
export interface EvaluationContext {
  /** User ID */
  userId?: string;
  /** User email */
  email?: string;
  /** User role */
  role?: string;
  /** User's organization/tenant */
  organizationId?: string;
  /** Country code */
  country?: string;
  /** Device type */
  device?: "desktop" | "mobile" | "tablet";
  /** Platform */
  platform?: "web" | "ios" | "android";
  /** App version */
  appVersion?: string;
  /** Custom attributes */
  attributes?: Record<string, string | number | boolean>;
}

/**
 * Evaluation result
 */
export interface EvaluationResult {
  /** Flag key */
  key: string;
  /** Evaluated value */
  value: boolean;
  /** Reason for the value */
  reason: "status" | "percentage" | "rule" | "default" | "not_found" | "error";
  /** Rule ID if matched */
  ruleId?: string;
  /** Percentage bucket if applicable */
  bucket?: number;
}

// ============ Storage Types ============

/**
 * Feature flag storage interface
 */
export interface FlagStorage {
  /** Get a single flag */
  get(key: string): Promise<FeatureFlag | null>;
  /** Get all flags */
  getAll(): Promise<FeatureFlag[]>;
  /** Set a flag */
  set(flag: FeatureFlag): Promise<void>;
  /** Delete a flag */
  delete(key: string): Promise<void>;
  /** Check if flag exists */
  exists(key: string): Promise<boolean>;
}

// ============ Event Types ============

/**
 * Feature flag event types
 */
export type FlagEventType =
  | "flag_evaluated"
  | "flag_created"
  | "flag_updated"
  | "flag_deleted"
  | "flag_expired";

/**
 * Feature flag event
 */
export interface FlagEvent {
  type: FlagEventType;
  key: string;
  timestamp: Date;
  context?: EvaluationContext;
  result?: EvaluationResult;
  flag?: FeatureFlag;
}

/**
 * Event listener
 */
export type FlagEventListener = (event: FlagEvent) => void | Promise<void>;

// ============ Configuration Types ============

/**
 * Feature flag client configuration
 */
export interface FeatureFlagConfig {
  /** Initial flags (can be loaded from config) */
  flags?: FeatureFlag[];
  /** Custom storage implementation */
  storage?: FlagStorage;
  /** Cache TTL in milliseconds */
  cacheTtl?: number;
  /** Enable event tracking */
  trackEvents?: boolean;
  /** Event listeners */
  listeners?: FlagEventListener[];
  /** Default value when flag not found */
  defaultValue?: boolean;
  /** Hash seed for consistent hashing */
  hashSeed?: number;
}
