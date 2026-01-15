/**
 * Privacy & GDPR Types
 * Type definitions for data privacy and GDPR compliance
 */

/**
 * Data subject request types (GDPR Article 15-22)
 */
export type DataSubjectRequestType =
  | "access" // Right of access (Art. 15)
  | "rectification" // Right to rectification (Art. 16)
  | "erasure" // Right to erasure / "right to be forgotten" (Art. 17)
  | "restriction" // Right to restriction of processing (Art. 18)
  | "portability" // Right to data portability (Art. 20)
  | "objection"; // Right to object (Art. 21)

/**
 * Data subject request status
 */
export type DataSubjectRequestStatus =
  | "pending"
  | "verified"
  | "processing"
  | "completed"
  | "rejected"
  | "expired";

/**
 * Legal basis for processing (GDPR Article 6)
 */
export type LegalBasis =
  | "consent" // Data subject consent
  | "contract" // Performance of contract
  | "legal_obligation" // Compliance with legal obligation
  | "vital_interests" // Protection of vital interests
  | "public_task" // Performance of task in public interest
  | "legitimate_interests"; // Legitimate interests

/**
 * Data category
 */
export type DataCategory =
  | "personal_data" // Basic personal data
  | "contact_data" // Contact information
  | "identification_data" // ID documents, etc.
  | "financial_data" // Financial information
  | "location_data" // Location/geolocation
  | "online_identifiers" // IP addresses, cookies, etc.
  | "biometric_data" // Biometric data (special category)
  | "health_data" // Health data (special category)
  | "communication_data" // Call/message content
  | "usage_data" // App/service usage data
  | "preferences"; // User preferences

/**
 * Data subject request
 */
export interface DataSubjectRequest {
  /** Unique request ID */
  id: string;
  /** User/subject ID */
  userId: string;
  /** Request type */
  type: DataSubjectRequestType;
  /** Request status */
  status: DataSubjectRequestStatus;
  /** Request details/notes */
  details?: string;
  /** Email for response */
  email: string;
  /** Identity verification status */
  verified: boolean;
  /** Verification method used */
  verificationMethod?: string;
  /** Created timestamp */
  createdAt: Date;
  /** Updated timestamp */
  updatedAt: Date;
  /** Deadline for response (30 days from request per GDPR) */
  deadline: Date;
  /** Completed timestamp */
  completedAt?: Date;
  /** Response/result data */
  result?: DataExportResult | DataDeletionResult;
  /** Processing notes */
  processingNotes?: string[];
}

/**
 * Data export result
 */
export interface DataExportResult {
  /** Export format */
  format: "json" | "csv" | "xml";
  /** Download URL (temporary) */
  downloadUrl?: string;
  /** URL expiration */
  urlExpiresAt?: Date;
  /** Data categories included */
  categories: DataCategory[];
  /** Record counts by category */
  recordCounts: Record<DataCategory, number>;
  /** Export timestamp */
  exportedAt: Date;
  /** Export checksum/hash */
  checksum?: string;
}

/**
 * Data deletion result
 */
export interface DataDeletionResult {
  /** Categories deleted */
  categoriesDeleted: DataCategory[];
  /** Record counts deleted by category */
  recordsDeleted: Record<DataCategory, number>;
  /** Categories retained (with legal basis) */
  categoriesRetained?: Array<{
    category: DataCategory;
    reason: string;
    retentionPeriod?: string;
  }>;
  /** Deletion timestamp */
  deletedAt: Date;
  /** Third parties notified */
  thirdPartiesNotified?: string[];
}

/**
 * Consent record
 */
export interface ConsentRecord {
  /** Unique consent ID */
  id: string;
  /** User ID */
  userId: string;
  /** Purpose of processing */
  purpose: string;
  /** Consent granted */
  granted: boolean;
  /** Consent method (how consent was collected) */
  method: "explicit" | "checkbox" | "double_opt_in";
  /** Consent version (terms version) */
  version: string;
  /** IP address at time of consent */
  ipAddress?: string;
  /** User agent at time of consent */
  userAgent?: string;
  /** Consent timestamp */
  grantedAt?: Date;
  /** Withdrawal timestamp */
  withdrawnAt?: Date;
  /** Created timestamp */
  createdAt: Date;
}

/**
 * Processing activity record (for Record of Processing Activities)
 */
export interface ProcessingActivity {
  /** Activity ID */
  id: string;
  /** Activity name */
  name: string;
  /** Description */
  description: string;
  /** Purposes of processing */
  purposes: string[];
  /** Categories of data subjects */
  dataSubjectCategories: string[];
  /** Categories of personal data */
  dataCategories: DataCategory[];
  /** Legal basis */
  legalBasis: LegalBasis;
  /** Legitimate interest details (if applicable) */
  legitimateInterest?: string;
  /** Recipients/third parties */
  recipients: string[];
  /** International transfers */
  internationalTransfers?: Array<{
    country: string;
    safeguard: string;
  }>;
  /** Retention period */
  retentionPeriod: string;
  /** Technical/organizational measures */
  securityMeasures: string[];
  /** Data Protection Impact Assessment required */
  dpiaRequired: boolean;
  /** DPIA reference */
  dpiaReference?: string;
  /** Active status */
  active: boolean;
  /** Created timestamp */
  createdAt: Date;
  /** Updated timestamp */
  updatedAt: Date;
}

/**
 * Data retention policy
 */
export interface RetentionPolicy {
  /** Category of data */
  category: DataCategory;
  /** Purpose */
  purpose: string;
  /** Retention period (ISO 8601 duration) */
  period: string;
  /** Legal basis for retention */
  legalBasis: LegalBasis;
  /** Auto-delete when period expires */
  autoDelete: boolean;
  /** Action after retention (delete, anonymize, archive) */
  action: "delete" | "anonymize" | "archive";
}

/**
 * Data breach record
 */
export interface DataBreach {
  /** Breach ID */
  id: string;
  /** Breach description */
  description: string;
  /** Date discovered */
  discoveredAt: Date;
  /** Estimated date of breach */
  occurredAt?: Date;
  /** Data categories affected */
  categoriesAffected: DataCategory[];
  /** Number of records affected */
  recordsAffected: number;
  /** Number of individuals affected */
  individualsAffected: number;
  /** Risk assessment */
  riskLevel: "low" | "medium" | "high" | "critical";
  /** Supervisory authority notified */
  authorityNotified: boolean;
  /** Authority notification date */
  authorityNotifiedAt?: Date;
  /** Data subjects notified */
  subjectsNotified: boolean;
  /** Subject notification date */
  subjectsNotifiedAt?: Date;
  /** Remediation measures */
  remediationMeasures: string[];
  /** Status */
  status: "investigating" | "contained" | "resolved";
  /** Created timestamp */
  createdAt: Date;
  /** Updated timestamp */
  updatedAt: Date;
}

/**
 * Privacy configuration
 */
export interface PrivacyConfig {
  /** Organization name */
  organizationName: string;
  /** Data protection officer email */
  dpoEmail?: string;
  /** Privacy policy URL */
  privacyPolicyUrl: string;
  /** Request deadline days (default 30 per GDPR) */
  requestDeadlineDays?: number;
  /** Export URL expiration hours */
  exportUrlExpirationHours?: number;
  /** Identity verification required */
  requireVerification?: boolean;
  /** Data retention policies */
  retentionPolicies?: RetentionPolicy[];
  /** Logger */
  logger?: (message: string, data?: unknown) => void;
}
