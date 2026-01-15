/**
 * Feature Flag Middleware
 * Hono middleware for feature flags
 */

import type { Context, MiddlewareHandler, Next } from "hono";
import type { EvaluationContext, EvaluationResult } from "./types.js";
import { getFeatureFlagClient, FeatureFlagClient } from "./client.js";

// ============ Types ============

/**
 * Feature flag middleware configuration
 */
export interface FeatureFlagMiddlewareConfig {
  /** Custom client (uses global client if not provided) */
  client?: FeatureFlagClient;
  /** Function to extract context from request */
  getContext?: (c: Context) => EvaluationContext | Promise<EvaluationContext>;
  /** Key to store results in context */
  contextKey?: string;
}

/**
 * Feature gate configuration
 */
export interface FeatureGateConfig {
  /** Feature flag key */
  key: string;
  /** Custom client (uses global client if not provided) */
  client?: FeatureFlagClient;
  /** Function to extract context from request */
  getContext?: (c: Context) => EvaluationContext | Promise<EvaluationContext>;
  /** Custom handler when feature is disabled */
  onDisabled?: (c: Context) => Response | Promise<Response>;
}

// ============ Context Extraction ============

/**
 * Default context extractor
 * Extracts user info from common locations
 */
function defaultGetContext(c: Context): EvaluationContext {
  // Try to get user from context (set by auth middleware)
  const user = c.get("user") as { id?: string; email?: string; role?: string } | undefined;

  return {
    userId: user?.id,
    email: user?.email,
    role: user?.role,
    // Get additional info from headers
    country: c.req.header("cf-ipcountry") ?? c.req.header("x-country"),
    device: detectDevice(c.req.header("user-agent")),
    platform: detectPlatform(c.req.header("user-agent")),
    attributes: {
      ip: c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
          c.req.header("x-real-ip") ?? "unknown",
      path: c.req.path,
      method: c.req.method,
    },
  };
}

/**
 * Detect device type from user agent
 */
function detectDevice(userAgent?: string): EvaluationContext["device"] {
  if (!userAgent) return undefined;

  const ua = userAgent.toLowerCase();
  if (/tablet|ipad|playbook|silk/.test(ua)) return "tablet";
  if (/mobile|iphone|ipod|android|blackberry|windows phone/.test(ua)) return "mobile";
  return "desktop";
}

/**
 * Detect platform from user agent
 */
function detectPlatform(userAgent?: string): EvaluationContext["platform"] {
  if (!userAgent) return undefined;

  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  return "web";
}

// ============ Middleware ============

/**
 * Feature flag evaluation middleware
 * Evaluates all flags and stores results in context
 */
export function featureFlagsMiddleware(
  config: FeatureFlagMiddlewareConfig = {}
): MiddlewareHandler {
  const {
    client,
    getContext = defaultGetContext,
    contextKey = "features",
  } = config;

  return async (c: Context, next: Next) => {
    const flagClient = client ?? getFeatureFlagClient();
    const context = await getContext(c);

    // Evaluate all flags
    const results = await flagClient.evaluateAll(context);

    // Create a helper object for easy access
    const features = {
      results,
      isEnabled: (key: string): boolean => results.get(key)?.value ?? false,
      get: (key: string): EvaluationResult | undefined => results.get(key),
      enabled: Array.from(results.entries())
        .filter(([, r]) => r.value)
        .map(([k]) => k),
    };

    // Store in context
    c.set(contextKey, features);
    c.set("featureFlagContext", context);

    await next();
  };
}

/**
 * Feature gate middleware
 * Only allows access if feature is enabled
 */
export function featureGate(config: FeatureGateConfig): MiddlewareHandler {
  const {
    key,
    client,
    getContext = defaultGetContext,
    onDisabled,
  } = config;

  return async (c: Context, next: Next) => {
    const flagClient = client ?? getFeatureFlagClient();
    const context = await getContext(c);

    const result = await flagClient.evaluate(key, context);

    if (!result.value) {
      if (onDisabled) {
        return onDisabled(c);
      }

      return c.json(
        {
          error: "Feature not available",
          code: "FEATURE_DISABLED",
          feature: key,
        },
        { status: 404 }
      );
    }

    // Store result in context for use in handler
    c.set(`feature:${key}`, result);

    await next();
  };
}

/**
 * Feature flag check middleware
 * Soft check - continues even if disabled but sets flag in context
 */
export function featureCheck(
  key: string,
  config: Omit<FeatureGateConfig, "key" | "onDisabled"> = {}
): MiddlewareHandler {
  const { client, getContext = defaultGetContext } = config;

  return async (c: Context, next: Next) => {
    const flagClient = client ?? getFeatureFlagClient();
    const context = await getContext(c);

    const result = await flagClient.evaluate(key, context);
    c.set(`feature:${key}`, result);
    c.set(`feature:${key}:enabled`, result.value);

    await next();
  };
}

// ============ Helper Types ============

/**
 * Features helper object stored in context
 */
export interface FeaturesHelper {
  /** Raw evaluation results */
  results: Map<string, EvaluationResult>;
  /** Check if a feature is enabled */
  isEnabled: (key: string) => boolean;
  /** Get full evaluation result */
  get: (key: string) => EvaluationResult | undefined;
  /** List of enabled feature keys */
  enabled: string[];
}

/**
 * Get features helper from context
 */
export function getFeatures(c: Context, contextKey = "features"): FeaturesHelper | undefined {
  return c.get(contextKey) as FeaturesHelper | undefined;
}

/**
 * Check if feature is enabled (from context)
 */
export function isEnabled(c: Context, key: string, contextKey = "features"): boolean {
  const features = getFeatures(c, contextKey);
  return features?.isEnabled(key) ?? false;
}
