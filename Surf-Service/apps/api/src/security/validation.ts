/**
 * Security Validation
 * Request validation and security checks
 */

// ============ Request Limits ============

/**
 * Maximum request sizes
 */
export const REQUEST_LIMITS = {
  /** Maximum JSON body size (1MB) */
  json: 1024 * 1024,
  /** Maximum form data size (10MB) */
  form: 10 * 1024 * 1024,
  /** Maximum multipart form size (50MB) */
  multipart: 50 * 1024 * 1024,
  /** Maximum URL length (2KB) */
  url: 2048,
  /** Maximum header size (8KB) */
  header: 8 * 1024,
  /** Maximum number of headers */
  headerCount: 100,
  /** Maximum query string length (2KB) */
  queryString: 2048,
  /** Maximum number of query parameters */
  queryParams: 50,
} as const;

// ============ Blocked Patterns ============

/**
 * Patterns that indicate potential attacks
 */
export const BLOCKED_PATTERNS: Array<{ pattern: RegExp; name: string }> = [
  // Path traversal
  { pattern: /\.\.\//, name: "path_traversal" },
  { pattern: /\.\.\\/, name: "path_traversal_windows" },

  // XSS
  { pattern: /<script/i, name: "xss_script" },
  { pattern: /javascript:/i, name: "xss_javascript" },
  { pattern: /on\w+\s*=/i, name: "xss_event_handler" },
  { pattern: /data:.*base64/i, name: "xss_data_uri" },

  // SQL injection
  { pattern: /union\s+select/i, name: "sqli_union" },
  { pattern: /;\s*drop\s+/i, name: "sqli_drop" },
  { pattern: /;\s*delete\s+from/i, name: "sqli_delete" },
  { pattern: /;\s*truncate\s+/i, name: "sqli_truncate" },
  { pattern: /'\s*or\s+'?1'?\s*=\s*'?1/i, name: "sqli_or_1_1" },
  { pattern: /--\s*$/m, name: "sqli_comment" },

  // Command injection
  { pattern: /;\s*cat\s+/i, name: "cmdi_cat" },
  { pattern: /;\s*ls\s+/i, name: "cmdi_ls" },
  { pattern: /;\s*rm\s+/i, name: "cmdi_rm" },
  { pattern: /\|\s*cat\s+/i, name: "cmdi_pipe_cat" },
  { pattern: /`[^`]+`/, name: "cmdi_backtick" },
  { pattern: /\$\([^)]+\)/, name: "cmdi_subshell" },

  // LDAP injection
  { pattern: /\)\s*\(\|/, name: "ldapi_or" },
  { pattern: /\)\s*\(&/, name: "ldapi_and" },

  // XML injection
  { pattern: /<!ENTITY/i, name: "xxe_entity" },
  { pattern: /<!DOCTYPE.*SYSTEM/i, name: "xxe_doctype" },
];

/**
 * Validation result
 */
export interface ValidationResult {
  valid: boolean;
  blocked?: boolean;
  reason?: string;
  pattern?: string;
}

/**
 * Check string against blocked patterns
 */
export function checkBlockedPatterns(input: string): ValidationResult {
  if (!input) {
    return { valid: true };
  }

  for (const { pattern, name } of BLOCKED_PATTERNS) {
    if (pattern.test(input)) {
      return {
        valid: false,
        blocked: true,
        reason: `Blocked pattern detected: ${name}`,
        pattern: name,
      };
    }
  }

  return { valid: true };
}

/**
 * Validate request URL
 */
export function validateUrl(url: string): ValidationResult {
  // Check length
  if (url.length > REQUEST_LIMITS.url) {
    return {
      valid: false,
      reason: `URL exceeds maximum length of ${REQUEST_LIMITS.url}`,
    };
  }

  // Check for blocked patterns
  return checkBlockedPatterns(url);
}

/**
 * Validate query string
 */
export function validateQueryString(query: string): ValidationResult {
  // Check length
  if (query.length > REQUEST_LIMITS.queryString) {
    return {
      valid: false,
      reason: `Query string exceeds maximum length of ${REQUEST_LIMITS.queryString}`,
    };
  }

  // Check parameter count
  const params = new URLSearchParams(query);
  let count = 0;
  for (const _ of params) {
    count++;
    if (count > REQUEST_LIMITS.queryParams) {
      return {
        valid: false,
        reason: `Too many query parameters (max: ${REQUEST_LIMITS.queryParams})`,
      };
    }
  }

  // Check for blocked patterns
  return checkBlockedPatterns(query);
}

/**
 * Validate request body
 */
export function validateBody(
  body: unknown,
  maxSize: number = REQUEST_LIMITS.json
): ValidationResult {
  // Check size if string
  if (typeof body === "string") {
    if (body.length > maxSize) {
      return {
        valid: false,
        reason: `Body exceeds maximum size of ${formatBytes(maxSize)}`,
      };
    }

    return checkBlockedPatterns(body);
  }

  // Check stringified size for objects
  if (typeof body === "object" && body !== null) {
    const json = JSON.stringify(body);
    if (json.length > maxSize) {
      return {
        valid: false,
        reason: `Body exceeds maximum size of ${formatBytes(maxSize)}`,
      };
    }

    return checkBlockedPatterns(json);
  }

  return { valid: true };
}

/**
 * Validate content type
 */
export function validateContentType(
  contentType: string | null,
  allowedTypes: string[]
): ValidationResult {
  if (!contentType) {
    return { valid: true };
  }

  // Extract type without parameters
  const type = contentType.split(";")[0]?.trim().toLowerCase() ?? "";

  if (!allowedTypes.some((allowed) => type === allowed || type.startsWith(allowed))) {
    return {
      valid: false,
      reason: `Content-Type '${type}' is not allowed`,
    };
  }

  return { valid: true };
}

/**
 * Validate headers
 */
export function validateHeaders(
  headers: Record<string, string>
): ValidationResult {
  const headerNames = Object.keys(headers);

  // Check header count
  if (headerNames.length > REQUEST_LIMITS.headerCount) {
    return {
      valid: false,
      reason: `Too many headers (max: ${REQUEST_LIMITS.headerCount})`,
    };
  }

  // Check header values
  for (const [name, value] of Object.entries(headers)) {
    // Check individual header size
    if (value && value.length > REQUEST_LIMITS.header) {
      return {
        valid: false,
        reason: `Header '${name}' exceeds maximum size`,
      };
    }

    // Check for blocked patterns in header values
    const result = checkBlockedPatterns(value);
    if (!result.valid) {
      return {
        ...result,
        reason: `Blocked pattern in header '${name}'`,
      };
    }
  }

  return { valid: true };
}

// ============ IP Validation ============

/**
 * Check if IP is in private range
 */
export function isPrivateIp(ip: string): boolean {
  // IPv4 private ranges
  const ipv4PrivateRanges = [
    /^10\./,
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
    /^192\.168\./,
    /^127\./,
    /^169\.254\./,
  ];

  // IPv6 private ranges
  const ipv6PrivateRanges = [
    /^::1$/,
    /^fe80:/i,
    /^fc00:/i,
    /^fd00:/i,
  ];

  return (
    ipv4PrivateRanges.some((range) => range.test(ip)) ||
    ipv6PrivateRanges.some((range) => range.test(ip))
  );
}

/**
 * Validate IP address format
 */
export function isValidIp(ip: string): boolean {
  // IPv4
  const ipv4Pattern =
    /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  const ipv4Match = ip.match(ipv4Pattern);
  if (ipv4Match) {
    return ipv4Match.slice(1).every((octet) => {
      const num = parseInt(octet, 10);
      return num >= 0 && num <= 255;
    });
  }

  // IPv6 (simplified check)
  const ipv6Pattern = /^[0-9a-fA-F:]+$/;
  return ipv6Pattern.test(ip);
}

// ============ Rate Limiting Support ============

/**
 * Extract rate limit key from request
 */
export function getRateLimitKey(
  ip: string,
  userId?: string,
  endpoint?: string
): string {
  const parts = ["ratelimit"];

  if (endpoint) {
    parts.push(endpoint.replace(/[^a-zA-Z0-9]/g, "_"));
  }

  if (userId) {
    parts.push(`user:${userId}`);
  } else {
    parts.push(`ip:${ip}`);
  }

  return parts.join(":");
}

// ============ Utility Functions ============

/**
 * Format bytes to human readable
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

/**
 * Comprehensive request validation
 */
export function validateRequest(options: {
  url?: string;
  query?: string;
  headers?: Record<string, string>;
  body?: unknown;
  contentType?: string | null;
  allowedContentTypes?: string[];
  maxBodySize?: number;
}): ValidationResult {
  // Validate URL
  if (options.url) {
    const urlResult = validateUrl(options.url);
    if (!urlResult.valid) return urlResult;
  }

  // Validate query string
  if (options.query) {
    const queryResult = validateQueryString(options.query);
    if (!queryResult.valid) return queryResult;
  }

  // Validate headers
  if (options.headers) {
    const headersResult = validateHeaders(options.headers);
    if (!headersResult.valid) return headersResult;
  }

  // Validate content type
  if (options.contentType && options.allowedContentTypes) {
    const contentTypeResult = validateContentType(
      options.contentType,
      options.allowedContentTypes
    );
    if (!contentTypeResult.valid) return contentTypeResult;
  }

  // Validate body
  if (options.body !== undefined) {
    const bodyResult = validateBody(options.body, options.maxBodySize);
    if (!bodyResult.valid) return bodyResult;
  }

  return { valid: true };
}
