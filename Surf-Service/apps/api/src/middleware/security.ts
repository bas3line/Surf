/**
 * Security Middleware
 * Security headers and request validation middleware
 */

import type { Context, MiddlewareHandler, Next } from "hono";
import {
  validateRequest,
  checkBlockedPatterns,
  REQUEST_LIMITS,
  type ValidationResult,
} from "../security/index.js";

// ============ Security Headers ============

/**
 * Security header configuration
 */
export interface SecurityHeadersConfig {
  /** Enable Content-Security-Policy header */
  contentSecurityPolicy?: boolean | string;
  /** Enable X-Frame-Options header */
  frameOptions?: "DENY" | "SAMEORIGIN" | false;
  /** Enable X-Content-Type-Options header */
  contentTypeOptions?: boolean;
  /** Enable X-XSS-Protection header */
  xssProtection?: boolean;
  /** Enable Referrer-Policy header */
  referrerPolicy?: string | false;
  /** Enable Strict-Transport-Security header */
  hsts?: boolean | { maxAge: number; includeSubDomains?: boolean; preload?: boolean };
  /** Enable Permissions-Policy header */
  permissionsPolicy?: string | false;
  /** Custom headers to add */
  customHeaders?: Record<string, string>;
}

/**
 * Default security headers configuration
 */
const DEFAULT_SECURITY_HEADERS: SecurityHeadersConfig = {
  contentSecurityPolicy: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; frame-ancestors 'none';",
  frameOptions: "DENY",
  contentTypeOptions: true,
  xssProtection: true,
  referrerPolicy: "strict-origin-when-cross-origin",
  hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
  permissionsPolicy: "camera=(), microphone=(), geolocation=(), payment=()",
};

/**
 * Security headers middleware
 */
export function securityHeaders(
  config: SecurityHeadersConfig = DEFAULT_SECURITY_HEADERS
): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    // Content-Security-Policy
    if (config.contentSecurityPolicy) {
      const csp = typeof config.contentSecurityPolicy === "string"
        ? config.contentSecurityPolicy
        : DEFAULT_SECURITY_HEADERS.contentSecurityPolicy as string;
      c.header("Content-Security-Policy", csp);
    }

    // X-Frame-Options
    if (config.frameOptions) {
      c.header("X-Frame-Options", config.frameOptions);
    }

    // X-Content-Type-Options
    if (config.contentTypeOptions !== false) {
      c.header("X-Content-Type-Options", "nosniff");
    }

    // X-XSS-Protection
    if (config.xssProtection !== false) {
      c.header("X-XSS-Protection", "1; mode=block");
    }

    // Referrer-Policy
    if (config.referrerPolicy) {
      c.header("Referrer-Policy", config.referrerPolicy);
    }

    // Strict-Transport-Security
    if (config.hsts) {
      const hstsConfig = typeof config.hsts === "object" ? config.hsts : {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      };
      let hstsValue = `max-age=${hstsConfig.maxAge}`;
      if (hstsConfig.includeSubDomains) hstsValue += "; includeSubDomains";
      if (hstsConfig.preload) hstsValue += "; preload";
      c.header("Strict-Transport-Security", hstsValue);
    }

    // Permissions-Policy
    if (config.permissionsPolicy) {
      c.header("Permissions-Policy", config.permissionsPolicy);
    }

    // Custom headers
    if (config.customHeaders) {
      for (const [name, value] of Object.entries(config.customHeaders)) {
        c.header(name, value);
      }
    }

    // Remove potentially dangerous headers
    c.header("X-Powered-By", "");
    c.header("Server", "");

    await next();
  };
}

// ============ Request Validation ============

/**
 * Request validation configuration
 */
export interface RequestValidationConfig {
  /** Maximum URL length */
  maxUrlLength?: number;
  /** Maximum query string length */
  maxQueryLength?: number;
  /** Maximum body size */
  maxBodySize?: number;
  /** Allowed content types */
  allowedContentTypes?: string[];
  /** Skip validation for paths matching these patterns */
  skipPaths?: (string | RegExp)[];
  /** Custom blocked patterns */
  customBlockedPatterns?: Array<{ pattern: RegExp; name: string }>;
}

/**
 * Request validation middleware
 */
export function requestValidation(
  config: RequestValidationConfig = {}
): MiddlewareHandler {
  const {
    maxUrlLength = REQUEST_LIMITS.url,
    maxQueryLength = REQUEST_LIMITS.queryString,
    maxBodySize = REQUEST_LIMITS.json,
    allowedContentTypes = ["application/json", "text/plain", "multipart/form-data"],
    skipPaths = [],
  } = config;

  return async (c: Context, next: Next) => {
    const path = c.req.path;

    // Check if path should be skipped
    const shouldSkip = skipPaths.some((pattern) => {
      if (typeof pattern === "string") {
        return path === pattern || path.startsWith(pattern);
      }
      return pattern.test(path);
    });

    if (shouldSkip) {
      await next();
      return;
    }

    // Validate URL
    const url = c.req.url;
    if (url.length > maxUrlLength) {
      return c.json(
        { error: "URL too long", code: "URL_TOO_LONG" },
        { status: 414 }
      );
    }

    // Validate query string
    const queryString = new URL(url).search.slice(1);
    if (queryString.length > maxQueryLength) {
      return c.json(
        { error: "Query string too long", code: "QUERY_TOO_LONG" },
        { status: 414 }
      );
    }

    // Check for blocked patterns in URL and query
    const urlCheck = checkBlockedPatterns(decodeURIComponent(url));
    if (!urlCheck.valid) {
      return c.json(
        { error: "Invalid request", code: "BLOCKED_PATTERN", pattern: urlCheck.pattern },
        { status: 400 }
      );
    }

    // Validate content type for POST/PUT/PATCH requests
    const method = c.req.method;
    if (["POST", "PUT", "PATCH"].includes(method)) {
      const contentType = c.req.header("content-type")?.split(";")[0].trim().toLowerCase();

      if (contentType && !allowedContentTypes.some((allowed) =>
        contentType === allowed || contentType.startsWith(allowed)
      )) {
        return c.json(
          { error: "Content type not allowed", code: "INVALID_CONTENT_TYPE" },
          { status: 415 }
        );
      }

      // Check content length
      const contentLength = parseInt(c.req.header("content-length") || "0", 10);
      if (contentLength > maxBodySize) {
        return c.json(
          { error: "Request body too large", code: "BODY_TOO_LARGE" },
          { status: 413 }
        );
      }
    }

    await next();
  };
}

// ============ CORS Configuration ============

/**
 * CORS configuration options
 */
export interface CorsConfig {
  /** Allowed origins (string, array, or function) */
  origin?: string | string[] | ((origin: string) => boolean);
  /** Allowed methods */
  methods?: string[];
  /** Allowed headers */
  allowedHeaders?: string[];
  /** Exposed headers */
  exposedHeaders?: string[];
  /** Allow credentials */
  credentials?: boolean;
  /** Preflight cache max age in seconds */
  maxAge?: number;
}

/**
 * Secure CORS middleware
 */
export function secureCors(config: CorsConfig = {}): MiddlewareHandler {
  const {
    origin = [],
    methods = ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders = ["Content-Type", "Authorization", "X-Request-ID"],
    exposedHeaders = ["X-Request-ID", "X-RateLimit-Limit", "X-RateLimit-Remaining"],
    credentials = true,
    maxAge = 86400,
  } = config;

  const allowedOrigins = Array.isArray(origin) ? origin : [origin].filter(Boolean) as string[];

  return async (c: Context, next: Next) => {
    const requestOrigin = c.req.header("origin");

    // Determine if origin is allowed
    let isAllowed = false;
    if (typeof origin === "function") {
      isAllowed = requestOrigin ? origin(requestOrigin) : false;
    } else if (allowedOrigins.length === 0) {
      isAllowed = false;
    } else if (allowedOrigins.includes("*")) {
      isAllowed = true;
    } else {
      isAllowed = requestOrigin ? allowedOrigins.includes(requestOrigin) : false;
    }

    if (isAllowed && requestOrigin) {
      c.header("Access-Control-Allow-Origin", requestOrigin);
      if (credentials) {
        c.header("Access-Control-Allow-Credentials", "true");
      }
    }

    // Handle preflight requests
    if (c.req.method === "OPTIONS") {
      c.header("Access-Control-Allow-Methods", methods.join(", "));
      c.header("Access-Control-Allow-Headers", allowedHeaders.join(", "));
      c.header("Access-Control-Max-Age", maxAge.toString());
      return c.text("", 204);
    }

    // Set exposed headers
    if (exposedHeaders.length > 0) {
      c.header("Access-Control-Expose-Headers", exposedHeaders.join(", "));
    }

    await next();
  };
}

// ============ IP Filtering ============

/**
 * IP filter configuration
 */
export interface IpFilterConfig {
  /** IPs or CIDR ranges to allow (whitelist mode) */
  allow?: string[];
  /** IPs or CIDR ranges to block (blacklist mode) */
  block?: string[];
  /** Trust proxy headers for client IP */
  trustProxy?: boolean;
  /** Custom IP extractor */
  getIp?: (c: Context) => string | undefined;
}

/**
 * IP filtering middleware
 */
export function ipFilter(config: IpFilterConfig): MiddlewareHandler {
  const { allow, block, trustProxy = true, getIp } = config;

  return async (c: Context, next: Next) => {
    // Get client IP
    let ip: string | undefined;
    if (getIp) {
      ip = getIp(c);
    } else if (trustProxy) {
      ip = c.req.header("x-forwarded-for")?.split(",")[0].trim() ||
           c.req.header("x-real-ip") ||
           "unknown";
    } else {
      ip = "unknown";
    }

    if (!ip || ip === "unknown") {
      return c.json(
        { error: "Could not determine client IP", code: "IP_UNKNOWN" },
        { status: 403 }
      );
    }

    // Check blocklist first
    if (block && block.length > 0) {
      if (matchesIpList(ip, block)) {
        return c.json(
          { error: "Access denied", code: "IP_BLOCKED" },
          { status: 403 }
        );
      }
    }

    // Check allowlist (if specified, only allowed IPs can proceed)
    if (allow && allow.length > 0) {
      if (!matchesIpList(ip, allow)) {
        return c.json(
          { error: "Access denied", code: "IP_NOT_ALLOWED" },
          { status: 403 }
        );
      }
    }

    await next();
  };
}

/**
 * Check if IP matches a list of IPs/CIDRs
 */
function matchesIpList(ip: string, list: string[]): boolean {
  for (const entry of list) {
    if (entry.includes("/")) {
      // CIDR notation
      if (ipMatchesCidr(ip, entry)) {
        return true;
      }
    } else if (ip === entry) {
      return true;
    }
  }
  return false;
}

/**
 * Check if IP matches CIDR range (IPv4 only for simplicity)
 */
function ipMatchesCidr(ip: string, cidr: string): boolean {
  const [range, bits] = cidr.split("/");
  const mask = parseInt(bits, 10);

  if (isNaN(mask) || mask < 0 || mask > 32) {
    return false;
  }

  const ipNum = ipToNumber(ip);
  const rangeNum = ipToNumber(range);

  if (ipNum === null || rangeNum === null) {
    return false;
  }

  const maskNum = mask === 0 ? 0 : (~0 << (32 - mask)) >>> 0;
  return (ipNum & maskNum) === (rangeNum & maskNum);
}

/**
 * Convert IPv4 address to number
 */
function ipToNumber(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) {
    return null;
  }

  let num = 0;
  for (const part of parts) {
    const octet = parseInt(part, 10);
    if (isNaN(octet) || octet < 0 || octet > 255) {
      return null;
    }
    num = (num << 8) + octet;
  }
  return num >>> 0;
}

// ============ Request ID ============

/**
 * Request ID middleware (adds unique ID to each request)
 */
export function requestId(): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    const existingId = c.req.header("x-request-id");
    const id = existingId || crypto.randomUUID();
    c.set("requestId", id);
    c.header("X-Request-ID", id);
    await next();
  };
}

// ============ Timing Headers ============

/**
 * Server timing middleware (adds timing info to response)
 */
export function serverTiming(): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    const start = performance.now();
    await next();
    const duration = performance.now() - start;
    c.header("Server-Timing", `total;dur=${duration.toFixed(2)}`);
  };
}

// ============ Convenience Exports ============

/**
 * Apply all security middleware with sensible defaults
 */
export function securityMiddleware(options: {
  headers?: SecurityHeadersConfig;
  validation?: RequestValidationConfig;
  cors?: CorsConfig;
} = {}): MiddlewareHandler[] {
  return [
    requestId(),
    serverTiming(),
    securityHeaders(options.headers),
    requestValidation(options.validation),
    ...(options.cors ? [secureCors(options.cors)] : []),
  ];
}
