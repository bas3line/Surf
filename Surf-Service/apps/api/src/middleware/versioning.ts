/**
 * API Versioning Middleware
 * Support for versioned API endpoints
 */

import type { Context, Next, MiddlewareHandler } from "hono";

// ============ Types ============

/**
 * API version format
 */
export type ApiVersion = `v${number}`;

/**
 * Version extraction source
 */
export type VersionSource = "header" | "path" | "query" | "accept";

/**
 * Versioning configuration
 */
export interface VersioningConfig {
  /** Default API version */
  defaultVersion: ApiVersion;
  /** Supported versions */
  supportedVersions: ApiVersion[];
  /** Where to look for version (default: header) */
  source?: VersionSource;
  /** Header name for version (default: X-API-Version) */
  headerName?: string;
  /** Query parameter name (default: version) */
  queryParam?: string;
  /** Whether to allow deprecated versions */
  allowDeprecated?: boolean;
  /** Deprecated versions that still work but emit warnings */
  deprecatedVersions?: ApiVersion[];
  /** Callback when deprecated version is used */
  onDeprecatedVersion?: (version: ApiVersion, c: Context) => void;
}

/**
 * Version context variables
 */
export interface VersionVariables {
  apiVersion: ApiVersion;
  isDeprecatedVersion: boolean;
}

// ============ Default Configuration ============

const DEFAULT_CONFIG: Required<VersioningConfig> = {
  defaultVersion: "v1",
  supportedVersions: ["v1"],
  source: "header",
  headerName: "X-API-Version",
  queryParam: "version",
  allowDeprecated: true,
  deprecatedVersions: [],
  onDeprecatedVersion: () => {},
};

// ============ Version Extraction ============

/**
 * Extract version from Accept header (media type versioning)
 * Format: application/vnd.surf.v1+json
 */
function extractFromAccept(c: Context): string | null {
  const accept = c.req.header("Accept");
  if (!accept) return null;

  const match = accept.match(/application\/vnd\.surf\.(v\d+)\+json/);
  return match?.[1] ?? null;
}

/**
 * Extract version from path
 * Format: /v1/users, /v2/posts
 */
function extractFromPath(c: Context): string | null {
  const path = c.req.path;
  const match = path.match(/^\/(v\d+)\//);
  return match?.[1] ?? null;
}

/**
 * Extract version from header
 */
function extractFromHeader(c: Context, headerName: string): string | null {
  return c.req.header(headerName) ?? null;
}

/**
 * Extract version from query parameter
 */
function extractFromQuery(c: Context, param: string): string | null {
  return c.req.query(param) ?? null;
}

/**
 * Extract version based on configuration
 */
function extractVersion(c: Context, config: Required<VersioningConfig>): string | null {
  switch (config.source) {
    case "accept":
      return extractFromAccept(c);
    case "path":
      return extractFromPath(c);
    case "query":
      return extractFromQuery(c, config.queryParam);
    case "header":
    default:
      return extractFromHeader(c, config.headerName);
  }
}

// ============ Middleware ============

/**
 * API versioning middleware
 */
export function apiVersioning(config: Partial<VersioningConfig> = {}): MiddlewareHandler {
  const fullConfig: Required<VersioningConfig> = { ...DEFAULT_CONFIG, ...config };

  return async (c: Context, next: Next) => {
    // Extract version
    let version = extractVersion(c, fullConfig);

    // Fall back to default version
    if (!version) {
      version = fullConfig.defaultVersion;
    }

    // Validate version format
    if (!/^v\d+$/.test(version)) {
      return c.json(
        {
          error: "Invalid API version format",
          message: `Version must be in format 'v1', 'v2', etc. Got: ${version}`,
        },
        400
      );
    }

    const apiVersion = version as ApiVersion;

    // Check if version is supported
    const isSupported = fullConfig.supportedVersions.includes(apiVersion);
    const isDeprecated = fullConfig.deprecatedVersions.includes(apiVersion);

    if (!isSupported && !isDeprecated) {
      return c.json(
        {
          error: "Unsupported API version",
          message: `Version ${version} is not supported`,
          supportedVersions: fullConfig.supportedVersions,
        },
        400
      );
    }

    // Handle deprecated versions
    if (isDeprecated) {
      if (!fullConfig.allowDeprecated) {
        return c.json(
          {
            error: "Deprecated API version",
            message: `Version ${version} is deprecated and no longer supported`,
            supportedVersions: fullConfig.supportedVersions,
          },
          410 // Gone
        );
      }

      // Set deprecation warning header
      c.header("Deprecation", "true");
      c.header("Sunset", getSunsetDate(apiVersion));
      c.header(
        "Link",
        `</api/${fullConfig.supportedVersions[0]}>; rel="successor-version"`
      );

      // Call deprecation callback
      fullConfig.onDeprecatedVersion(apiVersion, c);
    }

    // Set version in context
    c.set("apiVersion", apiVersion);
    c.set("isDeprecatedVersion", isDeprecated);

    // Set response header
    c.header("X-API-Version", apiVersion);

    await next();
  };
}

/**
 * Get sunset date for deprecated version (6 months from now)
 */
function getSunsetDate(version: ApiVersion): string {
  const date = new Date();
  date.setMonth(date.getMonth() + 6);
  return date.toUTCString();
}

// ============ Route Helpers ============

/**
 * Create versioned route path
 */
export function versionedPath(version: ApiVersion, path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `/${version}${cleanPath}`;
}

/**
 * Create routes for multiple versions
 */
export function versionedRoutes(
  versions: ApiVersion[],
  path: string
): string[] {
  return versions.map((v) => versionedPath(v, path));
}

/**
 * Version-specific handler wrapper
 */
export function forVersion<T>(
  handlers: Partial<Record<ApiVersion, T>>,
  fallback?: T
): (c: Context) => T {
  return (c: Context) => {
    const version = c.get("apiVersion") as ApiVersion;
    const handler = handlers[version];

    if (handler) {
      return handler;
    }

    if (fallback) {
      return fallback;
    }

    throw new Error(`No handler for version ${version}`);
  };
}

/**
 * Check if current request is a specific version
 */
export function isVersion(c: Context, version: ApiVersion): boolean {
  return c.get("apiVersion") === version;
}

/**
 * Check if current version is at least the specified version
 */
export function isAtLeastVersion(c: Context, minVersion: ApiVersion): boolean {
  const current = c.get("apiVersion") as ApiVersion;
  const currentNum = parseInt(current.slice(1), 10);
  const minNum = parseInt(minVersion.slice(1), 10);
  return currentNum >= minNum;
}

// ============ Response Helpers ============

/**
 * Transform response based on API version
 */
export function versionedResponse<T>(
  c: Context,
  data: T,
  transformers: Partial<Record<ApiVersion, (data: T) => unknown>>
): unknown {
  const version = c.get("apiVersion") as ApiVersion;
  const transformer = transformers[version];

  if (transformer) {
    return transformer(data);
  }

  return data;
}

// ============ Types Export ============

declare module "hono" {
  interface ContextVariableMap extends VersionVariables {}
}
