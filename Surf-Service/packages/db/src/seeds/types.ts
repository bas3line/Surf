/**
 * Seeder Types
 * Type definitions for database seeding
 */

/**
 * Seeder interface
 */
export interface Seeder {
  /** Unique seeder name */
  name: string;
  /** Order of execution (lower runs first) */
  order: number;
  /** Run seeder */
  run: (context: SeederContext) => Promise<void>;
  /** Clean up seeder data (optional) */
  cleanup?: (context: SeederContext) => Promise<void>;
}

/**
 * Seeder context passed to run/cleanup functions
 */
export interface SeederContext {
  /** Execute raw SQL */
  sql: <T = unknown>(query: string, params?: unknown[]) => Promise<T[]>;
  /** Insert record and return it */
  insert: <T = Record<string, unknown>>(table: string, data: Record<string, unknown>) => Promise<T>;
  /** Insert multiple records */
  insertMany: <T = Record<string, unknown>>(table: string, data: Record<string, unknown>[]) => Promise<T[]>;
  /** Truncate table */
  truncate: (table: string, cascade?: boolean) => Promise<void>;
  /** Get environment */
  env: string;
  /** Check if development environment */
  isDev: boolean;
  /** Check if test environment */
  isTest: boolean;
  /** Check if production environment */
  isProd: boolean;
  /** Logger */
  log: (message: string) => void;
}

/**
 * Seeder runner configuration
 */
export interface SeederRunnerConfig {
  /** Logger function */
  logger?: (message: string) => void;
  /** Environment name */
  env?: string;
  /** Whether to run in dry-run mode */
  dryRun?: boolean;
  /** Whether to clean before seeding */
  fresh?: boolean;
}

/**
 * Seeder result
 */
export interface SeederResult {
  success: boolean;
  seeder: Seeder;
  executionTime: number;
  recordsCreated?: number;
  error?: Error;
}

/**
 * Factory function type for creating seed data
 */
export type SeederFactory<T> = (
  overrides?: Partial<T>,
  sequence?: number
) => T;

/**
 * Faker-like interface for generating test data
 */
export interface DataGenerator {
  uuid: () => string;
  email: (name?: string) => string;
  name: () => string;
  firstName: () => string;
  lastName: () => string;
  sentence: (words?: number) => string;
  paragraph: (sentences?: number) => string;
  number: (min?: number, max?: number) => number;
  boolean: () => boolean;
  date: (start?: Date, end?: Date) => Date;
  pick: <T>(array: T[]) => T;
  shuffle: <T>(array: T[]) => T[];
}
