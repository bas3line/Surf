/**
 * Feature Flag Client
 * Main client for evaluating feature flags
 */

import type {
  FeatureFlag,
  EvaluationContext,
  EvaluationResult,
  TargetingRule,
  FlagStorage,
  FlagEvent,
  FlagEventListener,
  FeatureFlagConfig,
} from "./types.js";
import { InMemoryStorage, CachedStorage } from "./storage.js";

// ============ Hashing ============

/**
 * Simple hash function for consistent percentage rollout
 * Uses FNV-1a algorithm
 */
function hash(str: string, seed = 0): number {
  let h = seed ^ 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100;
}

// ============ Feature Flag Client ============

/**
 * Feature flag client
 */
export class FeatureFlagClient {
  private storage: FlagStorage;
  private listeners: FlagEventListener[] = [];
  private trackEvents: boolean;
  private defaultValue: boolean;
  private hashSeed: number;

  constructor(config: FeatureFlagConfig = {}) {
    // Initialize storage
    let storage: FlagStorage = config.storage ?? new InMemoryStorage(config.flags ?? []);

    // Wrap with cache if TTL specified
    if (config.cacheTtl && config.cacheTtl > 0) {
      storage = new CachedStorage(storage, config.cacheTtl);
    }

    this.storage = storage;
    this.trackEvents = config.trackEvents ?? false;
    this.defaultValue = config.defaultValue ?? false;
    this.hashSeed = config.hashSeed ?? 0;

    // Register listeners
    if (config.listeners) {
      this.listeners.push(...config.listeners);
    }
  }

  // ============ Flag Evaluation ============

  /**
   * Check if a feature is enabled
   */
  async isEnabled(key: string, context?: EvaluationContext): Promise<boolean> {
    const result = await this.evaluate(key, context);
    return result.value;
  }

  /**
   * Evaluate a feature flag with full result
   */
  async evaluate(key: string, context?: EvaluationContext): Promise<EvaluationResult> {
    try {
      const flag = await this.storage.get(key);

      if (!flag) {
        return this.createResult(key, this.defaultValue, "not_found");
      }

      // Check expiration
      if (flag.expiresAt && new Date(flag.expiresAt) < new Date()) {
        await this.emit({
          type: "flag_expired",
          key,
          timestamp: new Date(),
          flag,
        });
        return this.createResult(key, flag.defaultValue, "default");
      }

      const result = this.evaluateFlag(flag, context);

      // Track evaluation event
      if (this.trackEvents) {
        await this.emit({
          type: "flag_evaluated",
          key,
          timestamp: new Date(),
          context,
          result,
          flag,
        });
      }

      return result;
    } catch (error) {
      return this.createResult(key, this.defaultValue, "error");
    }
  }

  /**
   * Evaluate multiple flags at once
   */
  async evaluateAll(context?: EvaluationContext): Promise<Map<string, EvaluationResult>> {
    const flags = await this.storage.getAll();
    const results = new Map<string, EvaluationResult>();

    for (const flag of flags) {
      const result = await this.evaluate(flag.key, context);
      results.set(flag.key, result);
    }

    return results;
  }

  /**
   * Get all enabled flags for a context
   */
  async getEnabledFlags(context?: EvaluationContext): Promise<string[]> {
    const results = await this.evaluateAll(context);
    const enabled: string[] = [];

    for (const [key, result] of results) {
      if (result.value) {
        enabled.push(key);
      }
    }

    return enabled;
  }

  // ============ Flag Management ============

  /**
   * Get a flag definition
   */
  async getFlag(key: string): Promise<FeatureFlag | null> {
    return this.storage.get(key);
  }

  /**
   * Get all flags
   */
  async getAllFlags(): Promise<FeatureFlag[]> {
    return this.storage.getAll();
  }

  /**
   * Create or update a flag
   */
  async setFlag(flag: FeatureFlag): Promise<void> {
    const exists = await this.storage.exists(flag.key);
    await this.storage.set(flag);

    await this.emit({
      type: exists ? "flag_updated" : "flag_created",
      key: flag.key,
      timestamp: new Date(),
      flag,
    });
  }

  /**
   * Delete a flag
   */
  async deleteFlag(key: string): Promise<void> {
    const flag = await this.storage.get(key);
    await this.storage.delete(key);

    await this.emit({
      type: "flag_deleted",
      key,
      timestamp: new Date(),
      flag: flag ?? undefined,
    });
  }

  /**
   * Enable a flag (sets status to enabled)
   */
  async enableFlag(key: string): Promise<void> {
    const flag = await this.storage.get(key);
    if (flag) {
      await this.setFlag({ ...flag, status: "enabled" });
    }
  }

  /**
   * Disable a flag (sets status to disabled)
   */
  async disableFlag(key: string): Promise<void> {
    const flag = await this.storage.get(key);
    if (flag) {
      await this.setFlag({ ...flag, status: "disabled" });
    }
  }

  /**
   * Set percentage rollout
   */
  async setPercentage(key: string, percentage: number): Promise<void> {
    const flag = await this.storage.get(key);
    if (flag) {
      await this.setFlag({
        ...flag,
        status: "percentage",
        percentage: Math.min(100, Math.max(0, percentage)),
      });
    }
  }

  // ============ Event Handling ============

  /**
   * Add event listener
   */
  on(listener: FlagEventListener): () => void {
    this.listeners.push(listener);
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  /**
   * Remove event listener
   */
  off(listener: FlagEventListener): void {
    const index = this.listeners.indexOf(listener);
    if (index > -1) {
      this.listeners.splice(index, 1);
    }
  }

  // ============ Private Methods ============

  private evaluateFlag(flag: FeatureFlag, context?: EvaluationContext): EvaluationResult {
    switch (flag.status) {
      case "enabled":
        return this.createResult(flag.key, true, "status");

      case "disabled":
        return this.createResult(flag.key, false, "status");

      case "percentage":
        return this.evaluatePercentage(flag, context);

      case "targeted":
        return this.evaluateTargeting(flag, context);

      default:
        return this.createResult(flag.key, flag.defaultValue, "default");
    }
  }

  private evaluatePercentage(
    flag: FeatureFlag,
    context?: EvaluationContext
  ): EvaluationResult {
    const percentage = flag.percentage ?? 0;

    // Get a stable identifier for consistent hashing
    const identifier = context?.userId ?? context?.email ?? crypto.randomUUID();
    const bucket = hash(`${flag.key}:${identifier}`, this.hashSeed);

    const enabled = bucket < percentage;
    return {
      key: flag.key,
      value: enabled,
      reason: "percentage",
      bucket,
    };
  }

  private evaluateTargeting(
    flag: FeatureFlag,
    context?: EvaluationContext
  ): EvaluationResult {
    const rules = flag.rules ?? [];

    for (const rule of rules) {
      if (this.evaluateRule(rule, context)) {
        return {
          key: flag.key,
          value: rule.enabled,
          reason: "rule",
          ruleId: rule.id,
        };
      }
    }

    return this.createResult(flag.key, flag.defaultValue, "default");
  }

  private evaluateRule(rule: TargetingRule, context?: EvaluationContext): boolean {
    if (!context) return false;

    // Get attribute value from context
    const value = this.getContextValue(context, rule.attribute);
    if (value === undefined) return false;

    return this.compareValues(value, rule.operator, rule.value);
  }

  private getContextValue(
    context: EvaluationContext,
    attribute: string
  ): string | number | boolean | undefined {
    // Check standard attributes first
    if (attribute in context) {
      return context[attribute as keyof EvaluationContext] as string | number | boolean | undefined;
    }

    // Check custom attributes
    return context.attributes?.[attribute];
  }

  private compareValues(
    actual: string | number | boolean,
    operator: TargetingRule["operator"],
    expected: string | number | boolean | string[]
  ): boolean {
    const actualStr = String(actual).toLowerCase();
    const expectedStr = Array.isArray(expected) ? expected : String(expected).toLowerCase();

    switch (operator) {
      case "equals":
        return actualStr === expectedStr;

      case "not_equals":
        return actualStr !== expectedStr;

      case "contains":
        return actualStr.includes(expectedStr as string);

      case "not_contains":
        return !actualStr.includes(expectedStr as string);

      case "in":
        return Array.isArray(expected) &&
          expected.map((v) => String(v).toLowerCase()).includes(actualStr);

      case "not_in":
        return Array.isArray(expected) &&
          !expected.map((v) => String(v).toLowerCase()).includes(actualStr);

      case "matches":
        try {
          return new RegExp(expectedStr as string, "i").test(actualStr);
        } catch {
          return false;
        }

      case "greater_than":
        return Number(actual) > Number(expected);

      case "less_than":
        return Number(actual) < Number(expected);

      default:
        return false;
    }
  }

  private createResult(
    key: string,
    value: boolean,
    reason: EvaluationResult["reason"]
  ): EvaluationResult {
    return { key, value, reason };
  }

  private async emit(event: FlagEvent): Promise<void> {
    for (const listener of this.listeners) {
      try {
        await listener(event);
      } catch {
        // Ignore listener errors
      }
    }
  }
}

// ============ Convenience Functions ============

// Global client instance
let globalClient: FeatureFlagClient | null = null;

/**
 * Initialize the global feature flag client
 */
export function initFeatureFlags(config: FeatureFlagConfig = {}): FeatureFlagClient {
  globalClient = new FeatureFlagClient(config);
  return globalClient;
}

/**
 * Get the global feature flag client
 */
export function getFeatureFlagClient(): FeatureFlagClient {
  if (!globalClient) {
    globalClient = new FeatureFlagClient();
  }
  return globalClient;
}

/**
 * Check if a feature is enabled (uses global client)
 */
export async function isFeatureEnabled(
  key: string,
  context?: EvaluationContext
): Promise<boolean> {
  return getFeatureFlagClient().isEnabled(key, context);
}

/**
 * Evaluate a feature flag (uses global client)
 */
export async function evaluateFeature(
  key: string,
  context?: EvaluationContext
): Promise<EvaluationResult> {
  return getFeatureFlagClient().evaluate(key, context);
}
