/**
 * Security Module
 * Export all security utilities
 */

// Sanitization utilities
export {
  ALLOWED_TAGS,
  ALLOWED_ATTRS,
  sanitizeHtml,
  stripHtml,
  encodeHtml,
  decodeHtml,
  sanitizeForLog,
  sanitizeError,
  escapeSql,
  hasSqlInjection,
  sanitizeUrl,
  isSafeUrl,
  sanitizePath,
  hasPathTraversal,
  normalizeWhitespace,
  removeControlChars,
  sanitizeFilename,
  sanitizeIdentifier,
} from "./sanitize";

// Validation utilities
export {
  REQUEST_LIMITS,
  BLOCKED_PATTERNS,
  checkBlockedPatterns,
  validateUrl,
  validateQueryString,
  validateBody,
  validateContentType,
  validateHeaders,
  isPrivateIp,
  isValidIp,
  getRateLimitKey,
  validateRequest,
  type ValidationResult,
} from "./validation";
