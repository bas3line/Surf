/**
 * Base Repository
 * Common types and utilities for all repositories
 */

import { eq, sql, and, or, desc, asc, inArray, ilike, isNull, notInArray } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type schema from "../schema";

// Database type with schema
export type Database = NodePgDatabase<typeof schema>;

// Transaction type
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

// DB or Transaction type for flexible usage
export type DbOrTx = Database | Transaction;

/**
 * Pagination options
 */
export interface PaginationOptions {
  /** Page number (1-based) */
  page?: number;
  /** Number of items per page */
  limit?: number;
  /** Offset for cursor-based pagination */
  offset?: number;
}

/**
 * Sort options
 */
export interface SortOptions<T> {
  /** Field to sort by */
  field: keyof T;
  /** Sort direction */
  direction?: "asc" | "desc";
}

/**
 * Paginated result
 */
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
}

/**
 * Calculate pagination values
 */
export function calculatePagination(options: PaginationOptions = {}) {
  const page = options.page ?? 1;
  const limit = options.limit ?? 10;
  const offset = options.offset ?? (page - 1) * limit;
  return { page, limit, offset };
}

/**
 * Create paginated result
 */
export function createPaginatedResult<T>(
  items: T[],
  total: number,
  options: { page: number; limit: number }
): PaginatedResult<T> {
  const totalPages = Math.ceil(total / options.limit);
  return {
    items,
    total,
    page: options.page,
    limit: options.limit,
    totalPages,
    hasMore: options.page < totalPages,
  };
}

/**
 * Base repository class with transaction support
 */
export abstract class BaseRepository {
  constructor(protected db: Database) {}

  /**
   * Get the database or transaction to use
   */
  protected getDb(tx?: DbOrTx): DbOrTx {
    return tx || this.db;
  }

  /**
   * Execute within a transaction
   */
  async withTransaction<T>(
    callback: (tx: Transaction) => Promise<T>
  ): Promise<T> {
    return this.db.transaction(callback);
  }
}

// Re-export SQL helpers for use in repositories
export { eq, and, or, desc, asc, sql, inArray, ilike, isNull, notInArray };
export type { SQL };
