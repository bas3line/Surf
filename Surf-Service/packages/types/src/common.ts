/**
 * Common Types
 * Shared utility types used across the application
 */

// ============ Result Types ============

/**
 * Result type for operations that can fail
 */
export type Result<T, E = Error> =
  | { success: true; data: T }
  | { success: false; error: E };

/**
 * Async result type
 */
export type AsyncResult<T, E = Error> = Promise<Result<T, E>>;

/**
 * Option type for values that may or may not exist
 */
export type Option<T> = T | null | undefined;

// ============ ID Types ============

/**
 * User ID type
 */
export type UserId = string;

/**
 * Call ID type (6 character alphanumeric)
 */
export type CallId = string;

/**
 * Recording ID type
 */
export type RecordingId = string;

/**
 * Session ID type
 */
export type SessionId = string;

/**
 * Notification ID type
 */
export type NotificationId = string;

// ============ Time Types ============

/**
 * ISO 8601 date string
 */
export type ISODateString = string;

/**
 * Unix timestamp in milliseconds
 */
export type UnixTimestamp = number;

/**
 * Duration in milliseconds
 */
export type DurationMs = number;

// ============ Utility Types ============

/**
 * Make selected properties required
 */
export type RequireKeys<T, K extends keyof T> = T & Required<Pick<T, K>>;

/**
 * Make selected properties optional
 */
export type OptionalKeys<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/**
 * Make all properties mutable (remove readonly)
 */
export type Mutable<T> = {
  -readonly [P in keyof T]: T[P];
};

/**
 * Deep partial type
 */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/**
 * Deep readonly type
 */
export type DeepReadonly<T> = {
  readonly [P in keyof T]: T[P] extends object ? DeepReadonly<T[P]> : T[P];
};

/**
 * Non-nullable object properties
 */
export type NonNullableProps<T> = {
  [P in keyof T]: NonNullable<T[P]>;
};

/**
 * Extract keys with values of type V
 */
export type KeysOfType<T, V> = {
  [K in keyof T]: T[K] extends V ? K : never;
}[keyof T];

/**
 * Omit keys with values of type V
 */
export type OmitByType<T, V> = {
  [K in keyof T as T[K] extends V ? never : K]: T[K];
};

// ============ Function Types ============

/**
 * Async function type
 */
export type AsyncFn<T = void> = () => Promise<T>;

/**
 * Async function with args
 */
export type AsyncFnWithArgs<TArgs extends unknown[], TReturn = void> = (
  ...args: TArgs
) => Promise<TReturn>;

/**
 * Callback function type
 */
export type Callback<T = void> = (error: Error | null, result?: T) => void;

/**
 * Event handler type
 */
export type EventHandler<T = void> = (event: T) => void | Promise<void>;

// ============ Branded Types ============

/**
 * Brand type for nominal typing
 */
declare const brand: unique symbol;

/**
 * Branded type
 */
export type Brand<T, TBrand extends string> = T & { [brand]: TBrand };

/**
 * Email address (branded string)
 */
export type Email = Brand<string, "Email">;

/**
 * URL (branded string)
 */
export type Url = Brand<string, "Url">;

/**
 * UUID (branded string)
 */
export type UUID = Brand<string, "UUID">;

// ============ JSON Types ============

/**
 * JSON primitive values
 */
export type JsonPrimitive = string | number | boolean | null;

/**
 * JSON array
 */
export type JsonArray = JsonValue[];

/**
 * JSON object
 */
export type JsonObject = { [key: string]: JsonValue };

/**
 * Any JSON value
 */
export type JsonValue = JsonPrimitive | JsonArray | JsonObject;

// ============ HTTP Types ============

/**
 * HTTP methods
 */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

/**
 * HTTP status codes
 */
export type HttpStatusCode =
  | 200 // OK
  | 201 // Created
  | 204 // No Content
  | 301 // Moved Permanently
  | 302 // Found
  | 304 // Not Modified
  | 400 // Bad Request
  | 401 // Unauthorized
  | 403 // Forbidden
  | 404 // Not Found
  | 405 // Method Not Allowed
  | 409 // Conflict
  | 422 // Unprocessable Entity
  | 429 // Too Many Requests
  | 500 // Internal Server Error
  | 502 // Bad Gateway
  | 503 // Service Unavailable
  | 504; // Gateway Timeout

// ============ Environment Types ============

/**
 * Environment type
 */
export type Environment = "development" | "staging" | "production" | "test";

/**
 * Log level
 */
export type LogLevel = "trace" | "debug" | "info" | "warn" | "error" | "fatal";

// ============ Service Types ============

/**
 * Service error code
 */
export type ServiceErrorCode =
  | "NOT_FOUND"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "BAD_REQUEST"
  | "CONFLICT"
  | "INTERNAL_ERROR"
  | "SERVICE_UNAVAILABLE"
  | "RATE_LIMITED"
  | "VALIDATION_ERROR";

/**
 * Service error
 */
export interface ServiceError {
  code: ServiceErrorCode;
  message: string;
  statusCode: number;
  details?: unknown;
}

// ============ Database Types ============

/**
 * Sort order
 */
export type SortOrder = "asc" | "desc";

/**
 * Sort options
 */
export interface SortOptions<T = string> {
  field: T;
  order: SortOrder;
}

/**
 * Filter operator
 */
export type FilterOperator =
  | "eq"
  | "ne"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "in"
  | "nin"
  | "like"
  | "ilike"
  | "contains"
  | "startsWith"
  | "endsWith";

/**
 * Filter condition
 */
export interface FilterCondition<T = unknown> {
  field: string;
  operator: FilterOperator;
  value: T;
}

// ============ Validation Types ============

/**
 * Validation error
 */
export interface ValidationError {
  field: string;
  message: string;
  code?: string;
}

/**
 * Validation result
 */
export type ValidationResult =
  | { valid: true }
  | { valid: false; errors: ValidationError[] };
