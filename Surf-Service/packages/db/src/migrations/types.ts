/**
 * Migration Types
 * Type definitions for database migrations
 */

/**
 * Migration status
 */
export type MigrationStatus = "pending" | "applied" | "failed";

/**
 * Migration direction
 */
export type MigrationDirection = "up" | "down";

/**
 * Migration interface
 */
export interface Migration {
  /** Unique migration ID (timestamp-based) */
  id: string;
  /** Human-readable name */
  name: string;
  /** Migration version */
  version: number;
  /** Apply migration */
  up: (db: MigrationContext) => Promise<void>;
  /** Rollback migration */
  down: (db: MigrationContext) => Promise<void>;
}

/**
 * Migration context passed to up/down functions
 */
export interface MigrationContext {
  /** Execute raw SQL */
  sql: (query: string, params?: unknown[]) => Promise<void>;
  /** Execute multiple SQL statements */
  batch: (queries: string[]) => Promise<void>;
  /** Check if table exists */
  tableExists: (tableName: string) => Promise<boolean>;
  /** Check if column exists */
  columnExists: (tableName: string, columnName: string) => Promise<boolean>;
  /** Check if index exists */
  indexExists: (indexName: string) => Promise<boolean>;
  /** Get current database name */
  getDatabaseName: () => Promise<string>;
}

/**
 * Migration record stored in database
 */
export interface MigrationRecord {
  id: string;
  name: string;
  version: number;
  appliedAt: Date;
  executionTime: number;
  checksum: string;
}

/**
 * Migration runner configuration
 */
export interface MigrationRunnerConfig {
  /** Table name for migration history */
  tableName?: string;
  /** Directory containing migration files */
  migrationsDir?: string;
  /** Whether to run in dry-run mode */
  dryRun?: boolean;
  /** Logger function */
  logger?: (message: string) => void;
  /** Whether to lock database during migration */
  lock?: boolean;
  /** Lock timeout in seconds */
  lockTimeout?: number;
}

/**
 * Migration result
 */
export interface MigrationResult {
  success: boolean;
  migration: Migration;
  direction: MigrationDirection;
  executionTime: number;
  error?: Error;
}

/**
 * Migration status report
 */
export interface MigrationStatusReport {
  applied: MigrationRecord[];
  pending: Migration[];
  lastApplied: MigrationRecord | null;
  currentVersion: number;
}

/**
 * Migration lock
 */
export interface MigrationLock {
  acquired: boolean;
  lockedAt?: Date;
  lockedBy?: string;
  release: () => Promise<void>;
}
