/**
 * Data Deletion
 * GDPR-compliant data erasure (Right to be forgotten)
 */

import type { DataCategory, DataDeletionResult } from "./types.js";

/**
 * Deletion handler configuration
 */
export interface DeletionHandler {
  /** Handler name */
  name: string;
  /** Data category */
  category: DataCategory;
  /** Delete function - returns number of records deleted */
  delete: (userId: string) => Promise<number>;
  /** Dependencies - handlers that must run first */
  dependsOn?: string[];
  /** Can be skipped for legal retention */
  canRetain?: boolean;
  /** Retention reason if skipped */
  retentionReason?: string;
  /** Retention period if retained */
  retentionPeriod?: string;
}

/**
 * Deletion options
 */
export interface DeletionOptions {
  /** Categories to delete (empty = all) */
  categories?: DataCategory[];
  /** Dry run (don't actually delete) */
  dryRun?: boolean;
  /** Notify third parties */
  notifyThirdParties?: boolean;
  /** Third party notification handler */
  onNotifyThirdParty?: (thirdParty: string, userId: string) => Promise<void>;
  /** Logger */
  logger?: (message: string, data?: unknown) => void;
}

/**
 * Data deletion manager
 */
export class DataDeletionManager {
  private handlers: DeletionHandler[] = [];
  private thirdParties: string[] = [];

  /**
   * Register a deletion handler
   */
  registerHandler(handler: DeletionHandler): this {
    this.handlers.push(handler);
    return this;
  }

  /**
   * Register multiple deletion handlers
   */
  registerHandlers(handlers: DeletionHandler[]): this {
    this.handlers.push(...handlers);
    return this;
  }

  /**
   * Register third party that needs notification
   */
  registerThirdParty(name: string): this {
    this.thirdParties.push(name);
    return this;
  }

  /**
   * Delete user data
   */
  async delete(userId: string, options: DeletionOptions = {}): Promise<DataDeletionResult> {
    const logger = options.logger ?? console.log;
    const recordsDeleted: Record<DataCategory, number> = {} as Record<DataCategory, number>;
    const categoriesDeleted: DataCategory[] = [];
    const categoriesRetained: DataDeletionResult["categoriesRetained"] = [];
    const thirdPartiesNotified: string[] = [];

    // Filter handlers by category if specified
    let activeHandlers = this.handlers;
    if (options.categories && options.categories.length > 0) {
      activeHandlers = this.handlers.filter((h) => options.categories?.includes(h.category));
    }

    // Sort handlers by dependencies
    const sortedHandlers = this.topologicalSort(activeHandlers);

    // Execute handlers
    for (const handler of sortedHandlers) {
      try {
        // Check if handler should be retained
        if (handler.canRetain) {
          const shouldRetain = await this.checkRetention(userId, handler);
          if (shouldRetain) {
            logger(`Retaining ${handler.name} for user ${userId}: ${handler.retentionReason}`);
            categoriesRetained.push({
              category: handler.category,
              reason: handler.retentionReason ?? "Legal requirement",
              retentionPeriod: handler.retentionPeriod,
            });
            continue;
          }
        }

        if (options.dryRun) {
          logger(`[DRY RUN] Would delete ${handler.name} for user ${userId}`);
          continue;
        }

        logger(`Deleting ${handler.name} for user ${userId}`);
        const count = await handler.delete(userId);

        recordsDeleted[handler.category] = (recordsDeleted[handler.category] ?? 0) + count;

        if (!categoriesDeleted.includes(handler.category)) {
          categoriesDeleted.push(handler.category);
        }

        logger(`Deleted ${count} records from ${handler.name}`);
      } catch (error) {
        logger(`Error deleting ${handler.name}: ${error}`);
        throw error;
      }
    }

    // Notify third parties
    if (options.notifyThirdParties && options.onNotifyThirdParty) {
      for (const thirdParty of this.thirdParties) {
        try {
          if (!options.dryRun) {
            await options.onNotifyThirdParty(thirdParty, userId);
          }
          thirdPartiesNotified.push(thirdParty);
          logger(`Notified ${thirdParty} about deletion for user ${userId}`);
        } catch (error) {
          logger(`Error notifying ${thirdParty}: ${error}`);
        }
      }
    }

    return {
      categoriesDeleted,
      recordsDeleted,
      categoriesRetained: categoriesRetained.length > 0 ? categoriesRetained : undefined,
      deletedAt: new Date(),
      thirdPartiesNotified: thirdPartiesNotified.length > 0 ? thirdPartiesNotified : undefined,
    };
  }

  /**
   * Check if data should be retained (legal hold, etc.)
   */
  private async checkRetention(_userId: string, _handler: DeletionHandler): Promise<boolean> {
    // Override this method with actual retention logic
    // e.g., check for active legal holds, audit requirements, etc.
    return false;
  }

  /**
   * Topological sort of handlers by dependencies
   */
  private topologicalSort(handlers: DeletionHandler[]): DeletionHandler[] {
    const result: DeletionHandler[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();
    const handlerMap = new Map(handlers.map((h) => [h.name, h]));

    const visit = (handler: DeletionHandler) => {
      if (visited.has(handler.name)) return;
      if (visiting.has(handler.name)) {
        throw new Error(`Circular dependency detected: ${handler.name}`);
      }

      visiting.add(handler.name);

      // Visit dependencies first
      if (handler.dependsOn) {
        for (const dep of handler.dependsOn) {
          const depHandler = handlerMap.get(dep);
          if (depHandler) {
            visit(depHandler);
          }
        }
      }

      visiting.delete(handler.name);
      visited.add(handler.name);
      result.push(handler);
    };

    for (const handler of handlers) {
      visit(handler);
    }

    return result;
  }
}

/**
 * Create a data deletion manager
 */
export function createDeletionManager(): DataDeletionManager {
  return new DataDeletionManager();
}

/**
 * Anonymization helpers
 */
export const anonymize = {
  /**
   * Anonymize email address
   */
  email: (email: string): string => {
    const [local, domain] = email.split("@");
    if (!local || !domain) return "anonymized@example.com";
    const anonLocal = local.charAt(0) + "***" + local.charAt(local.length - 1);
    return `${anonLocal}@${domain}`;
  },

  /**
   * Anonymize name
   */
  name: (name: string): string => {
    const parts = name.split(" ");
    return parts.map((p) => p.charAt(0) + "***").join(" ");
  },

  /**
   * Anonymize phone number
   */
  phone: (phone: string): string => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 4) return "***";
    return "***" + digits.slice(-4);
  },

  /**
   * Anonymize IP address
   */
  ip: (ip: string): string => {
    if (ip.includes(":")) {
      // IPv6
      return ip.split(":").slice(0, 4).join(":") + "::";
    }
    // IPv4
    return ip.split(".").slice(0, 2).join(".") + ".x.x";
  },

  /**
   * Generate random replacement
   */
  random: (length = 8): string => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let result = "";
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  },

  /**
   * Hash value (simple, for display purposes)
   */
  hash: (value: string): string => {
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
      const char = value.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16).padStart(8, "0");
  },
};

/**
 * Common deletion handler helpers
 */
export const deletionHandlers = {
  /**
   * Create SQL-based deletion handler
   */
  sql: (
    name: string,
    category: DataCategory,
    query: string,
    execute: (query: string, params: unknown[]) => Promise<number>
  ): DeletionHandler => ({
    name,
    category,
    delete: async (userId: string) => execute(query, [userId]),
  }),

  /**
   * Create a user profile deletion handler
   */
  userProfile: (deleteUser: (userId: string) => Promise<number>): DeletionHandler => ({
    name: "user_profile",
    category: "personal_data",
    delete: deleteUser,
  }),

  /**
   * Create a contacts deletion handler
   */
  contacts: (deleteContacts: (userId: string) => Promise<number>): DeletionHandler => ({
    name: "contacts",
    category: "contact_data",
    delete: deleteContacts,
    dependsOn: ["user_profile"],
  }),

  /**
   * Create a calls deletion handler
   */
  calls: (deleteCalls: (userId: string) => Promise<number>): DeletionHandler => ({
    name: "calls",
    category: "communication_data",
    delete: deleteCalls,
    dependsOn: ["recordings"],
  }),

  /**
   * Create a recordings deletion handler
   */
  recordings: (deleteRecordings: (userId: string) => Promise<number>): DeletionHandler => ({
    name: "recordings",
    category: "communication_data",
    delete: deleteRecordings,
    canRetain: true,
    retentionReason: "May be required for legal compliance",
    retentionPeriod: "7 years",
  }),

  /**
   * Create an activity log deletion handler
   */
  activityLog: (deleteActivityLog: (userId: string) => Promise<number>): DeletionHandler => ({
    name: "activity_log",
    category: "usage_data",
    delete: deleteActivityLog,
    canRetain: true,
    retentionReason: "Security audit trail",
    retentionPeriod: "90 days",
  }),
};
