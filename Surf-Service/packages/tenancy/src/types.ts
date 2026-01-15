/**
 * Multi-tenancy Types
 * Type definitions for multi-tenant architecture
 */

/**
 * Tenant status
 */
export type TenantStatus = "active" | "suspended" | "pending" | "cancelled";

/**
 * Tenant plan/tier
 */
export type TenantPlan = "free" | "starter" | "professional" | "enterprise" | "custom";

/**
 * Tenant isolation strategy
 */
export type IsolationStrategy =
  | "shared_database" // All tenants share tables with tenant_id column
  | "shared_schema" // Each tenant has their own schema in shared database
  | "dedicated_database"; // Each tenant has their own database

/**
 * Tenant identification method
 */
export type IdentificationMethod =
  | "subdomain" // tenant.example.com
  | "path" // example.com/tenant
  | "header" // X-Tenant-ID header
  | "jwt_claim"; // Extract from JWT token

/**
 * Tenant information
 */
export interface Tenant {
  /** Unique tenant ID */
  id: string;
  /** Tenant slug (used in URLs) */
  slug: string;
  /** Display name */
  name: string;
  /** Tenant status */
  status: TenantStatus;
  /** Subscription plan */
  plan: TenantPlan;
  /** Custom domain (optional) */
  customDomain?: string;
  /** Database connection info (for dedicated strategy) */
  databaseUrl?: string;
  /** Schema name (for shared_schema strategy) */
  schemaName?: string;
  /** Feature flags */
  features: Record<string, boolean>;
  /** Usage limits */
  limits: TenantLimits;
  /** Metadata */
  metadata: Record<string, unknown>;
  /** Created timestamp */
  createdAt: Date;
  /** Updated timestamp */
  updatedAt: Date;
}

/**
 * Tenant usage limits
 */
export interface TenantLimits {
  /** Max users */
  maxUsers: number;
  /** Max storage in bytes */
  maxStorage: number;
  /** Max API requests per month */
  maxApiRequests: number;
  /** Max concurrent connections */
  maxConnections: number;
  /** Max recording minutes per month */
  maxRecordingMinutes: number;
  /** Max call duration in minutes */
  maxCallDuration: number;
  /** Custom limits */
  custom: Record<string, number>;
}

/**
 * Tenant usage statistics
 */
export interface TenantUsage {
  /** Current user count */
  users: number;
  /** Current storage used in bytes */
  storage: number;
  /** API requests this period */
  apiRequests: number;
  /** Recording minutes this period */
  recordingMinutes: number;
  /** Last updated */
  updatedAt: Date;
}

/**
 * Tenant context for request handling
 */
export interface TenantContext {
  /** Current tenant */
  tenant: Tenant;
  /** Current usage */
  usage?: TenantUsage;
  /** Database schema/prefix to use */
  dbPrefix: string;
  /** Is tenant allowed for this operation */
  isAllowed: (feature: string) => boolean;
  /** Check if limit is reached */
  isLimitReached: (limit: keyof TenantLimits) => boolean;
  /** Get remaining quota */
  getRemainingQuota: (limit: keyof TenantLimits) => number;
}

/**
 * Tenant resolver function
 */
export type TenantResolver = (
  identifier: string
) => Promise<Tenant | null>;

/**
 * Tenant configuration
 */
export interface TenancyConfig {
  /** Isolation strategy */
  isolation: IsolationStrategy;
  /** Identification method */
  identification: IdentificationMethod;
  /** Header name for header-based identification */
  headerName?: string;
  /** JWT claim for jwt_claim identification */
  jwtClaim?: string;
  /** Default tenant for fallback */
  defaultTenant?: string;
  /** Tenant resolver function */
  resolver: TenantResolver;
  /** Enable tenant caching */
  cacheEnabled?: boolean;
  /** Cache TTL in seconds */
  cacheTtl?: number;
  /** Logger */
  logger?: (message: string, data?: unknown) => void;
}

/**
 * Default plan limits
 */
export const DEFAULT_PLAN_LIMITS: Record<TenantPlan, TenantLimits> = {
  free: {
    maxUsers: 5,
    maxStorage: 1024 * 1024 * 100, // 100MB
    maxApiRequests: 1000,
    maxConnections: 5,
    maxRecordingMinutes: 60,
    maxCallDuration: 30,
    custom: {},
  },
  starter: {
    maxUsers: 25,
    maxStorage: 1024 * 1024 * 1024, // 1GB
    maxApiRequests: 10000,
    maxConnections: 25,
    maxRecordingMinutes: 600,
    maxCallDuration: 60,
    custom: {},
  },
  professional: {
    maxUsers: 100,
    maxStorage: 1024 * 1024 * 1024 * 10, // 10GB
    maxApiRequests: 100000,
    maxConnections: 100,
    maxRecordingMinutes: 6000,
    maxCallDuration: 180,
    custom: {},
  },
  enterprise: {
    maxUsers: -1, // Unlimited
    maxStorage: 1024 * 1024 * 1024 * 100, // 100GB
    maxApiRequests: -1, // Unlimited
    maxConnections: -1, // Unlimited
    maxRecordingMinutes: -1, // Unlimited
    maxCallDuration: -1, // Unlimited
    custom: {},
  },
  custom: {
    maxUsers: 0,
    maxStorage: 0,
    maxApiRequests: 0,
    maxConnections: 0,
    maxRecordingMinutes: 0,
    maxCallDuration: 0,
    custom: {},
  },
};
