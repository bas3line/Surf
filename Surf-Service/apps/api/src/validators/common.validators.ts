/**
 * Common Validators
 * Shared validation schemas used across the application
 */

import { z } from "zod";

// ============ ID Validators ============

/**
 * UUID validator
 */
export const uuidSchema = z.string().uuid("Invalid UUID format");

/**
 * Call ID validator (6 alphanumeric characters)
 */
export const callIdSchema = z
  .string()
  .length(6, "Call ID must be 6 characters")
  .regex(/^[A-Za-z0-9]+$/, "Call ID must be alphanumeric");

/**
 * Generic ID string validator
 */
export const idSchema = z.string().min(1, "ID is required");

// ============ String Validators ============

/**
 * Email validator
 */
export const emailSchema = z
  .string()
  .email("Invalid email format")
  .min(5, "Email is too short")
  .max(255, "Email is too long")
  .toLowerCase()
  .trim();

/**
 * Password validator
 */
export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long")
  .regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
    "Password must contain uppercase, lowercase, and number"
  );

/**
 * Name validator
 */
export const nameSchema = z
  .string()
  .min(1, "Name is required")
  .max(100, "Name is too long")
  .trim();

/**
 * URL validator
 */
export const urlSchema = z.string().url("Invalid URL format");

/**
 * Optional URL validator
 */
export const optionalUrlSchema = z.string().url("Invalid URL format").optional();

/**
 * Non-empty string validator
 */
export const nonEmptyStringSchema = z.string().min(1, "This field is required").trim();

/**
 * Optional non-empty string
 */
export const optionalStringSchema = z.string().trim().optional();

// ============ Number Validators ============

/**
 * Positive integer validator
 */
export const positiveIntSchema = z
  .number()
  .int("Must be an integer")
  .positive("Must be positive");

/**
 * Non-negative integer validator
 */
export const nonNegativeIntSchema = z
  .number()
  .int("Must be an integer")
  .nonnegative("Must be non-negative");

/**
 * Percentage validator (0-100)
 */
export const percentageSchema = z
  .number()
  .min(0, "Must be at least 0")
  .max(100, "Must be at most 100");

// ============ Date Validators ============

/**
 * ISO date string validator
 */
export const isoDateSchema = z
  .string()
  .datetime("Invalid ISO 8601 date format");

/**
 * Future date validator
 */
export const futureDateSchema = z
  .string()
  .datetime("Invalid ISO 8601 date format")
  .refine(
    (date) => new Date(date) > new Date(),
    "Date must be in the future"
  );

/**
 * Past date validator
 */
export const pastDateSchema = z
  .string()
  .datetime("Invalid ISO 8601 date format")
  .refine(
    (date) => new Date(date) < new Date(),
    "Date must be in the past"
  );

// ============ Pagination Validators ============

/**
 * Page number validator
 */
export const pageSchema = z.coerce
  .number()
  .int()
  .min(1, "Page must be at least 1")
  .default(1);

/**
 * Limit validator
 */
export const limitSchema = z.coerce
  .number()
  .int()
  .min(1, "Limit must be at least 1")
  .max(100, "Limit must be at most 100")
  .default(20);

/**
 * Sort order validator
 */
export const sortOrderSchema = z.enum(["asc", "desc"]).default("desc");

/**
 * Cursor validator
 */
export const cursorSchema = z.string().optional();

/**
 * Pagination query schema
 */
export const paginationSchema = z.object({
  page: pageSchema,
  limit: limitSchema,
  sortBy: z.string().optional(),
  sortOrder: sortOrderSchema,
  cursor: cursorSchema,
});

// ============ Array Validators ============

/**
 * Array of emails validator
 */
export const emailArraySchema = z
  .array(emailSchema)
  .min(1, "At least one email is required")
  .max(100, "Too many emails");

/**
 * Array of UUIDs validator
 */
export const uuidArraySchema = z
  .array(uuidSchema)
  .min(1, "At least one ID is required")
  .max(100, "Too many IDs");

/**
 * Array of strings validator
 */
export const stringArraySchema = z
  .array(z.string().trim())
  .min(1, "At least one item is required");

// ============ Object Validators ============

/**
 * Generic metadata object validator
 */
export const metadataSchema = z.record(z.string(), z.unknown()).optional();

/**
 * JSON object validator
 */
export const jsonObjectSchema = z.record(z.string(), z.unknown());

// ============ File Validators ============

/**
 * File size validator (in bytes)
 */
export function fileSizeSchema(maxBytes: number) {
  return z
    .number()
    .max(maxBytes, `File size must be less than ${formatBytes(maxBytes)}`);
}

/**
 * File type validator
 */
export function fileTypeSchema(allowedTypes: string[]) {
  return z
    .string()
    .refine(
      (type) => allowedTypes.includes(type),
      `File type must be one of: ${allowedTypes.join(", ")}`
    );
}

// ============ Utility Functions ============

/**
 * Format bytes to human readable string
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

/**
 * Create an optional version of a schema
 */
export function optional<T extends z.ZodTypeAny>(schema: T) {
  return schema.optional();
}

/**
 * Create a nullable version of a schema
 */
export function nullable<T extends z.ZodTypeAny>(schema: T) {
  return schema.nullable();
}

/**
 * Create a schema that accepts empty string as undefined
 */
export function emptyToUndefined<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((val) => {
    if (val === "") return undefined;
    return val;
  }, schema.optional());
}

// ============ Composite Validators ============

/**
 * Date range validator
 */
export const dateRangeSchema = z
  .object({
    start: isoDateSchema,
    end: isoDateSchema,
  })
  .refine(
    (data) => new Date(data.start) < new Date(data.end),
    "Start date must be before end date"
  );

/**
 * Search query validator
 */
export const searchQuerySchema = z.object({
  q: z.string().min(1, "Search query is required").max(200, "Query too long"),
  ...paginationSchema.shape,
});

// ============ Export Types ============

export type PaginationInput = z.infer<typeof paginationSchema>;
export type DateRangeInput = z.infer<typeof dateRangeSchema>;
export type SearchQueryInput = z.infer<typeof searchQuerySchema>;
