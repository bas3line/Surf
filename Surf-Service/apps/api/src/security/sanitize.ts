/**
 * Input Sanitization
 * Utilities for sanitizing user input
 */

import DOMPurify from "isomorphic-dompurify";

// ============ HTML Sanitization ============

/**
 * Allowed HTML tags for rich text
 */
export const ALLOWED_TAGS = [
  "b",
  "i",
  "em",
  "strong",
  "a",
  "p",
  "br",
  "ul",
  "ol",
  "li",
  "span",
  "code",
  "pre",
];

/**
 * Allowed HTML attributes
 */
export const ALLOWED_ATTRS = ["href", "title", "class"];

/**
 * DOMPurify configuration for sanitization
 */
const DOMPURIFY_CONFIG = {
  ALLOWED_TAGS,
  ALLOWED_ATTR: ALLOWED_ATTRS,
  ALLOW_DATA_ATTR: false,
  FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form", "input", "button"],
  FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "onfocus", "onblur"],
  RETURN_TRUSTED_TYPE: false,
};

/**
 * Sanitize HTML string to prevent XSS using DOMPurify
 * This is the recommended method for HTML sanitization
 */
export function sanitizeHtml(input: string): string {
  if (!input) return "";
  return DOMPurify.sanitize(input, DOMPURIFY_CONFIG) as string;
}

/**
 * Sanitize HTML with custom configuration
 */
export function sanitizeHtmlWithConfig(input: string, config: Parameters<typeof DOMPurify.sanitize>[1]): string {
  if (!input) return "";
  return DOMPurify.sanitize(input, config) as string;
}

/**
 * Sanitize HTML allowing only text (strips all tags)
 */
export function sanitizeToText(input: string): string {
  if (!input) return "";
  return DOMPurify.sanitize(input, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] }) as string;
}

/**
 * Strip all HTML tags
 */
export function stripHtml(input: string): string {
  if (!input) return "";
  return input.replace(/<[^>]*>/g, "");
}

/**
 * Encode HTML entities
 */
export function encodeHtml(input: string): string {
  if (!input) return "";

  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

/**
 * Decode HTML entities
 */
export function decodeHtml(input: string): string {
  if (!input) return "";

  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/");
}

// ============ Log Sanitization ============

/**
 * Sensitive field patterns to redact
 */
const SENSITIVE_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /apikey/i,
  /api_key/i,
  /authorization/i,
  /auth/i,
  /credential/i,
  /private/i,
  /ssn/i,
  /credit.?card/i,
  /cvv/i,
  /pin/i,
];

/**
 * Redaction placeholder
 */
const REDACTED = "[REDACTED]";

/**
 * Sanitize object for logging (removes sensitive data)
 */
export function sanitizeForLog(obj: unknown): unknown {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj === "string") {
    return obj;
  }

  if (typeof obj !== "object") {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(sanitizeForLog);
  }

  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(obj)) {
    // Check if key matches sensitive patterns
    const isSensitive = SENSITIVE_PATTERNS.some((pattern) =>
      pattern.test(key)
    );

    if (isSensitive) {
      result[key] = REDACTED;
    } else if (typeof value === "object" && value !== null) {
      result[key] = sanitizeForLog(value);
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Sanitize error for logging
 */
export function sanitizeError(error: Error): Record<string, unknown> {
  const base = {
    name: error.name,
    message: error.message,
    stack: error.stack,
  };

  const sanitized = sanitizeForLog(error);
  if (typeof sanitized === "object" && sanitized !== null && !Array.isArray(sanitized)) {
    return { ...base, ...(sanitized as Record<string, unknown>) };
  }

  return base;
}

// ============ SQL Sanitization ============

/**
 * Escape string for SQL (basic, prefer parameterized queries)
 */
export function escapeSql(input: string): string {
  if (!input) return "";

  return input
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "''")
    .replace(/"/g, '\\"')
    .replace(/\x00/g, "\\0")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\x1a/g, "\\Z");
}

/**
 * Check for SQL injection patterns
 */
export function hasSqlInjection(input: string): boolean {
  if (!input) return false;

  const patterns = [
    /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER|CREATE|TRUNCATE)\b)/i,
    /--/,
    /;.*(SELECT|INSERT|UPDATE|DELETE|DROP)/i,
    /\/\*.*\*\//,
    /\bOR\b.*\b=\b/i,
    /\bAND\b.*\b=\b/i,
  ];

  return patterns.some((pattern) => pattern.test(input));
}

// ============ URL Sanitization ============

/**
 * Sanitize URL
 */
export function sanitizeUrl(url: string): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url);

    // Only allow http and https protocols
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Check if URL is safe (same origin or trusted)
 */
export function isSafeUrl(
  url: string,
  trustedDomains: string[] = []
): boolean {
  if (!url) return false;

  try {
    const parsed = new URL(url);

    // Check protocol
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return false;
    }

    // Check against trusted domains
    if (trustedDomains.length > 0) {
      return trustedDomains.some(
        (domain) =>
          parsed.hostname === domain ||
          parsed.hostname.endsWith(`.${domain}`)
      );
    }

    return true;
  } catch {
    return false;
  }
}

// ============ Path Sanitization ============

/**
 * Sanitize file path (prevent path traversal)
 */
export function sanitizePath(path: string): string {
  if (!path) return "";

  // Remove null bytes
  let clean = path.replace(/\0/g, "");

  // Remove path traversal sequences
  clean = clean.replace(/\.\.\//g, "");
  clean = clean.replace(/\.\.\\/g, "");
  clean = clean.replace(/\.\.$/g, "");

  // Remove leading slashes
  clean = clean.replace(/^[/\\]+/, "");

  return clean;
}

/**
 * Check for path traversal attempt
 */
export function hasPathTraversal(path: string): boolean {
  if (!path) return false;

  return (
    path.includes("..") ||
    path.includes("\0") ||
    /^[/\\]/.test(path)
  );
}

// ============ General Sanitization ============

/**
 * Trim and normalize whitespace
 */
export function normalizeWhitespace(input: string): string {
  if (!input) return "";
  return input.trim().replace(/\s+/g, " ");
}

/**
 * Remove control characters
 */
export function removeControlChars(input: string): string {
  if (!input) return "";
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
}

/**
 * Sanitize filename
 */
export function sanitizeFilename(filename: string): string {
  if (!filename) return "";

  // Remove path components
  let clean = filename.replace(/^.*[/\\]/, "");

  // Remove null bytes and control characters
  clean = removeControlChars(clean);

  // Remove problematic characters
  clean = clean.replace(/[<>:"/\\|?*]/g, "_");

  // Remove leading dots (hidden files)
  clean = clean.replace(/^\.+/, "");

  // Limit length
  if (clean.length > 255) {
    const ext = clean.slice(clean.lastIndexOf("."));
    clean = clean.slice(0, 255 - ext.length) + ext;
  }

  return clean || "unnamed";
}

/**
 * Sanitize string for use as identifier
 */
export function sanitizeIdentifier(input: string): string {
  if (!input) return "";

  return input
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/^[0-9]/, "_$&")
    .replace(/_+/g, "_")
    .slice(0, 64);
}
