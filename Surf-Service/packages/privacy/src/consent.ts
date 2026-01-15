/**
 * Consent Management
 * GDPR-compliant consent tracking and management
 */

import type { ConsentRecord, LegalBasis } from "./types.js";

/**
 * Consent purpose definition
 */
export interface ConsentPurpose {
  /** Purpose ID */
  id: string;
  /** Display name */
  name: string;
  /** Description */
  description: string;
  /** Legal basis */
  legalBasis: LegalBasis;
  /** Is required for service */
  required: boolean;
  /** Data categories involved */
  dataCategories: string[];
  /** Current version */
  version: string;
  /** Active status */
  active: boolean;
}

/**
 * Consent storage interface
 */
export interface ConsentStorage {
  /** Get consent record */
  get: (userId: string, purposeId: string) => Promise<ConsentRecord | null>;
  /** Get all consents for user */
  getAll: (userId: string) => Promise<ConsentRecord[]>;
  /** Save consent record */
  save: (record: ConsentRecord) => Promise<void>;
  /** Delete consent record */
  delete: (userId: string, purposeId: string) => Promise<void>;
  /** Get consent history */
  getHistory: (userId: string, purposeId: string) => Promise<ConsentRecord[]>;
}

/**
 * Consent manager options
 */
export interface ConsentManagerOptions {
  /** Consent storage */
  storage: ConsentStorage;
  /** Available consent purposes */
  purposes: ConsentPurpose[];
  /** Logger */
  logger?: (message: string, data?: unknown) => void;
}

/**
 * Consent manager
 */
export class ConsentManager {
  private storage: ConsentStorage;
  private purposes: Map<string, ConsentPurpose>;
  private logger: (message: string, data?: unknown) => void;

  constructor(options: ConsentManagerOptions) {
    this.storage = options.storage;
    this.purposes = new Map(options.purposes.map((p) => [p.id, p]));
    this.logger = options.logger ?? (() => {});
  }

  /**
   * Grant consent for a purpose
   */
  async grant(
    userId: string,
    purposeId: string,
    context: {
      method?: "explicit" | "checkbox" | "double_opt_in";
      ipAddress?: string;
      userAgent?: string;
    } = {}
  ): Promise<ConsentRecord> {
    const purpose = this.purposes.get(purposeId);
    if (!purpose) {
      throw new Error(`Unknown consent purpose: ${purposeId}`);
    }

    const record: ConsentRecord = {
      id: generateId(),
      userId,
      purpose: purposeId,
      granted: true,
      method: context.method ?? "explicit",
      version: purpose.version,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      grantedAt: new Date(),
      createdAt: new Date(),
    };

    await this.storage.save(record);
    this.logger(`Consent granted`, { userId, purposeId, version: purpose.version });

    return record;
  }

  /**
   * Withdraw consent for a purpose
   */
  async withdraw(userId: string, purposeId: string): Promise<ConsentRecord | null> {
    const existing = await this.storage.get(userId, purposeId);
    if (!existing) {
      return null;
    }

    const record: ConsentRecord = {
      ...existing,
      granted: false,
      withdrawnAt: new Date(),
    };

    await this.storage.save(record);
    this.logger(`Consent withdrawn`, { userId, purposeId });

    return record;
  }

  /**
   * Check if user has active consent for a purpose
   */
  async hasConsent(userId: string, purposeId: string): Promise<boolean> {
    const record = await this.storage.get(userId, purposeId);
    if (!record) {
      return false;
    }

    // Check if consent is still valid
    if (!record.granted || record.withdrawnAt) {
      return false;
    }

    // Check if version matches current
    const purpose = this.purposes.get(purposeId);
    if (purpose && record.version !== purpose.version) {
      // Consent version outdated, need re-consent
      return false;
    }

    return true;
  }

  /**
   * Check if user has all required consents
   */
  async hasRequiredConsents(userId: string): Promise<{
    hasAll: boolean;
    missing: string[];
  }> {
    const missing: string[] = [];

    for (const [id, purpose] of this.purposes) {
      if (purpose.required && purpose.active) {
        const hasConsent = await this.hasConsent(userId, id);
        if (!hasConsent) {
          missing.push(id);
        }
      }
    }

    return {
      hasAll: missing.length === 0,
      missing,
    };
  }

  /**
   * Get all consents for user
   */
  async getConsents(userId: string): Promise<{
    purpose: ConsentPurpose;
    record: ConsentRecord | null;
    status: "granted" | "withdrawn" | "outdated" | "not_set";
  }[]> {
    const records = await this.storage.getAll(userId);
    const recordMap = new Map(records.map((r) => [r.purpose, r]));

    return Array.from(this.purposes.values())
      .filter((p) => p.active)
      .map((purpose) => {
        const record = recordMap.get(purpose.id) ?? null;
        let status: "granted" | "withdrawn" | "outdated" | "not_set";

        if (!record) {
          status = "not_set";
        } else if (record.withdrawnAt || !record.granted) {
          status = "withdrawn";
        } else if (record.version !== purpose.version) {
          status = "outdated";
        } else {
          status = "granted";
        }

        return { purpose, record, status };
      });
  }

  /**
   * Get consent history for user and purpose
   */
  async getHistory(userId: string, purposeId: string): Promise<ConsentRecord[]> {
    return this.storage.getHistory(userId, purposeId);
  }

  /**
   * Update consent for new version
   */
  async updateForNewVersion(
    userId: string,
    purposeId: string,
    context: {
      method?: "explicit" | "checkbox" | "double_opt_in";
      ipAddress?: string;
      userAgent?: string;
    } = {}
  ): Promise<ConsentRecord> {
    // Simply grant new consent with current version
    return this.grant(userId, purposeId, context);
  }

  /**
   * Get consent purposes that need user action
   */
  async getPendingConsents(userId: string): Promise<ConsentPurpose[]> {
    const consents = await this.getConsents(userId);

    return consents
      .filter(({ status }) => status === "not_set" || status === "outdated")
      .map(({ purpose }) => purpose);
  }

  /**
   * Bulk update consents
   */
  async bulkUpdate(
    userId: string,
    consents: Array<{ purposeId: string; granted: boolean }>,
    context: {
      method?: "explicit" | "checkbox" | "double_opt_in";
      ipAddress?: string;
      userAgent?: string;
    } = {}
  ): Promise<ConsentRecord[]> {
    const results: ConsentRecord[] = [];

    for (const { purposeId, granted } of consents) {
      if (granted) {
        const record = await this.grant(userId, purposeId, context);
        results.push(record);
      } else {
        const record = await this.withdraw(userId, purposeId);
        if (record) {
          results.push(record);
        }
      }
    }

    return results;
  }

  /**
   * Get available purposes
   */
  getPurposes(): ConsentPurpose[] {
    return Array.from(this.purposes.values()).filter((p) => p.active);
  }

  /**
   * Get purpose by ID
   */
  getPurpose(id: string): ConsentPurpose | undefined {
    return this.purposes.get(id);
  }
}

/**
 * Generate unique ID
 */
function generateId(): string {
  return `consent_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Create in-memory consent storage (for testing/development)
 */
export function createInMemoryConsentStorage(): ConsentStorage {
  const records = new Map<string, ConsentRecord>();
  const history = new Map<string, ConsentRecord[]>();

  const getKey = (userId: string, purposeId: string) => `${userId}:${purposeId}`;

  return {
    async get(userId, purposeId) {
      return records.get(getKey(userId, purposeId)) ?? null;
    },

    async getAll(userId) {
      return Array.from(records.values()).filter((r) => r.userId === userId);
    },

    async save(record) {
      const key = getKey(record.userId, record.purpose);

      // Save to history
      const purposeHistory = history.get(key) ?? [];
      purposeHistory.push({ ...record });
      history.set(key, purposeHistory);

      // Update current
      records.set(key, record);
    },

    async delete(userId, purposeId) {
      records.delete(getKey(userId, purposeId));
    },

    async getHistory(userId, purposeId) {
      return history.get(getKey(userId, purposeId)) ?? [];
    },
  };
}

/**
 * Create consent manager
 */
export function createConsentManager(options: ConsentManagerOptions): ConsentManager {
  return new ConsentManager(options);
}

/**
 * Common consent purposes
 */
export const commonPurposes: ConsentPurpose[] = [
  {
    id: "essential",
    name: "Essential Cookies",
    description: "Required for the service to function properly",
    legalBasis: "contract",
    required: true,
    dataCategories: ["online_identifiers"],
    version: "1.0",
    active: true,
  },
  {
    id: "analytics",
    name: "Analytics",
    description: "Help us understand how you use our service",
    legalBasis: "consent",
    required: false,
    dataCategories: ["usage_data", "online_identifiers"],
    version: "1.0",
    active: true,
  },
  {
    id: "marketing",
    name: "Marketing Communications",
    description: "Receive updates about new features and promotions",
    legalBasis: "consent",
    required: false,
    dataCategories: ["contact_data"],
    version: "1.0",
    active: true,
  },
  {
    id: "recordings",
    name: "Call Recording",
    description: "Allow recording of your calls for quality and training",
    legalBasis: "consent",
    required: false,
    dataCategories: ["communication_data"],
    version: "1.0",
    active: true,
  },
  {
    id: "transcription",
    name: "AI Transcription",
    description: "Allow AI-powered transcription of your calls",
    legalBasis: "consent",
    required: false,
    dataCategories: ["communication_data"],
    version: "1.0",
    active: true,
  },
];
