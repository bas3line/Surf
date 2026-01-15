// Security: Input validation utilities
// Prevents XSS, injection attacks, and invalid data

/**
 * Validates and sanitizes a UUID string
 */
export const validateUUID = (id: string): boolean => {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
};

/**
 * Validates an alphanumeric ID (for custom IDs)
 */
export const validateId = (id: string): boolean => {
  return /^[a-zA-Z0-9_-]{1,64}$/.test(id);
};

/**
 * Validates an email address
 */
export const validateEmail = (email: string): boolean => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

/**
 * Sanitizes a string for display (prevents XSS)
 */
export const sanitizeString = (str: string, maxLength = 1000): string => {
  if (typeof str !== 'string') return '';
  return str
    .slice(0, maxLength)
    .replace(/[<>'"]/g, (char) => {
      const entities: Record<string, string> = {
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;',
      };
      return entities[char] || char;
    });
};

/**
 * Validates a string length
 */
export const validateLength = (str: string, min: number, max: number): boolean => {
  return typeof str === 'string' && str.length >= min && str.length <= max;
};

/**
 * Validates a positive integer
 */
export const validatePositiveInt = (num: unknown): boolean => {
  return typeof num === 'number' && Number.isInteger(num) && num > 0;
};

/**
 * Validates a URL
 */
export const validateURL = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Rate limiting helper - tracks requests per key
 */
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

export const checkRateLimit = (
  key: string,
  maxRequests: number,
  windowMs: number
): boolean => {
  const now = Date.now();
  const record = rateLimitMap.get(key);

  if (!record || now > record.resetTime) {
    rateLimitMap.set(key, { count: 1, resetTime: now + windowMs });
    return true;
  }

  if (record.count >= maxRequests) {
    return false;
  }

  record.count++;
  return true;
};

/**
 * Cleans up old rate limit entries
 */
export const cleanupRateLimits = (): void => {
  const now = Date.now();
  for (const [key, record] of rateLimitMap.entries()) {
    if (now > record.resetTime) {
      rateLimitMap.delete(key);
    }
  }
};

// Auto-cleanup every 5 minutes
if (typeof window !== 'undefined') {
  setInterval(cleanupRateLimits, 300000);
}
