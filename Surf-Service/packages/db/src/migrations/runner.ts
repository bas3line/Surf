/**
 * Migration Runner
 * Handles database migration execution
 */

import { Pool, type PoolClient } from "pg";
import type {
  Migration,
  MigrationContext,
  MigrationRecord,
  MigrationRunnerConfig,
  MigrationResult,
  MigrationStatusReport,
  MigrationDirection,
  MigrationLock,
} from "./types.js";

const DEFAULT_CONFIG: Required<MigrationRunnerConfig> = {
  tableName: "_migrations",
  migrationsDir: "./migrations",
  dryRun: false,
  logger: console.log,
  lock: true,
  lockTimeout: 60,
};

/**
 * Migration Runner class
 */
export class MigrationRunner {
  private pool: Pool;
  private config: Required<MigrationRunnerConfig>;
  private migrations: Migration[] = [];

  constructor(pool: Pool, config: MigrationRunnerConfig = {}) {
    this.pool = pool;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Register migrations
   */
  register(migrations: Migration[]): void {
    this.migrations = [...this.migrations, ...migrations].sort(
      (a, b) => a.version - b.version
    );
  }

  /**
   * Initialize migration table
   */
  async init(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${this.config.tableName} (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          version INTEGER NOT NULL UNIQUE,
          applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          execution_time INTEGER NOT NULL,
          checksum TEXT NOT NULL
        )
      `);

      // Create lock table
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${this.config.tableName}_lock (
          id INTEGER PRIMARY KEY DEFAULT 1,
          locked_at TIMESTAMP WITH TIME ZONE,
          locked_by TEXT,
          CONSTRAINT single_lock CHECK (id = 1)
        )
      `);

      await client.query(`
        INSERT INTO ${this.config.tableName}_lock (id)
        VALUES (1)
        ON CONFLICT (id) DO NOTHING
      `);
    } finally {
      client.release();
    }
  }

  /**
   * Acquire migration lock
   */
  private async acquireLock(): Promise<MigrationLock> {
    if (!this.config.lock) {
      return { acquired: true, release: async () => {} };
    }

    const client = await this.pool.connect();
    const lockId = `migration-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    try {
      // Try to acquire lock with timeout
      const result = await client.query(`
        UPDATE ${this.config.tableName}_lock
        SET locked_at = NOW(), locked_by = $1
        WHERE id = 1 AND (
          locked_at IS NULL OR
          locked_at < NOW() - INTERVAL '${this.config.lockTimeout} seconds'
        )
        RETURNING locked_at
      `, [lockId]);

      if (result.rowCount === 0) {
        const current = await client.query(`
          SELECT locked_at, locked_by FROM ${this.config.tableName}_lock WHERE id = 1
        `);
        throw new Error(
          `Migration lock held by ${current.rows[0]?.locked_by} since ${current.rows[0]?.locked_at}`
        );
      }

      return {
        acquired: true,
        lockedAt: new Date(),
        lockedBy: lockId,
        release: async () => {
          await client.query(`
            UPDATE ${this.config.tableName}_lock
            SET locked_at = NULL, locked_by = NULL
            WHERE id = 1 AND locked_by = $1
          `, [lockId]);
          client.release();
        },
      };
    } catch (error) {
      client.release();
      throw error;
    }
  }

  /**
   * Create migration context
   */
  private createContext(client: PoolClient): MigrationContext {
    return {
      sql: async (query: string, params?: unknown[]) => {
        await client.query(query, params);
      },
      batch: async (queries: string[]) => {
        for (const query of queries) {
          await client.query(query);
        }
      },
      tableExists: async (tableName: string) => {
        const result = await client.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables
            WHERE table_name = $1
          )
        `, [tableName]);
        return result.rows[0].exists;
      },
      columnExists: async (tableName: string, columnName: string) => {
        const result = await client.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.columns
            WHERE table_name = $1 AND column_name = $2
          )
        `, [tableName, columnName]);
        return result.rows[0].exists;
      },
      indexExists: async (indexName: string) => {
        const result = await client.query(`
          SELECT EXISTS (
            SELECT FROM pg_indexes
            WHERE indexname = $1
          )
        `, [indexName]);
        return result.rows[0].exists;
      },
      getDatabaseName: async () => {
        const result = await client.query("SELECT current_database()");
        return result.rows[0].current_database;
      },
    };
  }

  /**
   * Calculate migration checksum
   */
  private calculateChecksum(migration: Migration): string {
    const content = migration.up.toString() + migration.down.toString();
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16);
  }

  /**
   * Get applied migrations
   */
  async getApplied(): Promise<MigrationRecord[]> {
    const client = await this.pool.connect();
    try {
      const result = await client.query(`
        SELECT id, name, version, applied_at as "appliedAt",
               execution_time as "executionTime", checksum
        FROM ${this.config.tableName}
        ORDER BY version ASC
      `);
      return result.rows;
    } finally {
      client.release();
    }
  }

  /**
   * Get pending migrations
   */
  async getPending(): Promise<Migration[]> {
    const applied = await this.getApplied();
    const appliedVersions = new Set(applied.map((m) => m.version));
    return this.migrations.filter((m) => !appliedVersions.has(m.version));
  }

  /**
   * Get migration status
   */
  async status(): Promise<MigrationStatusReport> {
    const applied = await this.getApplied();
    const pending = await this.getPending();
    const lastApplied: MigrationRecord | null =
      applied.length > 0 ? applied[applied.length - 1] ?? null : null;
    const currentVersion = lastApplied?.version ?? 0;

    return { applied, pending, lastApplied, currentVersion };
  }

  /**
   * Run all pending migrations
   */
  async up(): Promise<MigrationResult[]> {
    await this.init();
    const lock = await this.acquireLock();

    try {
      const pending = await this.getPending();
      const results: MigrationResult[] = [];

      for (const migration of pending) {
        const result = await this.runMigration(migration, "up");
        results.push(result);

        if (!result.success) {
          break;
        }
      }

      return results;
    } finally {
      await lock.release();
    }
  }

  /**
   * Run a specific number of migrations
   */
  async upTo(targetVersion: number): Promise<MigrationResult[]> {
    await this.init();
    const lock = await this.acquireLock();

    try {
      const pending = await this.getPending();
      const toRun = pending.filter((m) => m.version <= targetVersion);
      const results: MigrationResult[] = [];

      for (const migration of toRun) {
        const result = await this.runMigration(migration, "up");
        results.push(result);

        if (!result.success) {
          break;
        }
      }

      return results;
    } finally {
      await lock.release();
    }
  }

  /**
   * Rollback the last migration
   */
  async down(): Promise<MigrationResult | null> {
    await this.init();
    const lock = await this.acquireLock();

    try {
      const applied = await this.getApplied();
      if (applied.length === 0) {
        this.config.logger("No migrations to rollback");
        return null;
      }

      const lastApplied = applied[applied.length - 1];
      if (!lastApplied) {
        this.config.logger("No migrations to rollback");
        return null;
      }

      const migration = this.migrations.find((m) => m.id === lastApplied.id);

      if (!migration) {
        throw new Error(`Migration ${lastApplied.id} not found in registered migrations`);
      }

      return await this.runMigration(migration, "down");
    } finally {
      await lock.release();
    }
  }

  /**
   * Rollback to a specific version
   */
  async downTo(targetVersion: number): Promise<MigrationResult[]> {
    await this.init();
    const lock = await this.acquireLock();

    try {
      const applied = await this.getApplied();
      const toRollback = applied
        .filter((m) => m.version > targetVersion)
        .reverse();
      const results: MigrationResult[] = [];

      for (const record of toRollback) {
        const migration = this.migrations.find((m) => m.id === record.id);
        if (!migration) {
          throw new Error(`Migration ${record.id} not found`);
        }

        const result = await this.runMigration(migration, "down");
        results.push(result);

        if (!result.success) {
          break;
        }
      }

      return results;
    } finally {
      await lock.release();
    }
  }

  /**
   * Reset all migrations
   */
  async reset(): Promise<MigrationResult[]> {
    return await this.downTo(0);
  }

  /**
   * Reset and re-run all migrations
   */
  async refresh(): Promise<MigrationResult[]> {
    const downResults = await this.reset();
    const upResults = await this.up();
    return [...downResults, ...upResults];
  }

  /**
   * Run a single migration
   */
  private async runMigration(
    migration: Migration,
    direction: MigrationDirection
  ): Promise<MigrationResult> {
    const startTime = Date.now();
    const client = await this.pool.connect();

    this.config.logger(
      `${direction === "up" ? "Applying" : "Rolling back"} migration: ${migration.name} (v${migration.version})`
    );

    if (this.config.dryRun) {
      this.config.logger(`[DRY RUN] Would ${direction} migration ${migration.name}`);
      return {
        success: true,
        migration,
        direction,
        executionTime: 0,
      };
    }

    try {
      await client.query("BEGIN");

      const context = this.createContext(client);

      if (direction === "up") {
        await migration.up(context);

        // Record migration
        await client.query(`
          INSERT INTO ${this.config.tableName} (id, name, version, execution_time, checksum)
          VALUES ($1, $2, $3, $4, $5)
        `, [
          migration.id,
          migration.name,
          migration.version,
          Date.now() - startTime,
          this.calculateChecksum(migration),
        ]);
      } else {
        await migration.down(context);

        // Remove migration record
        await client.query(`
          DELETE FROM ${this.config.tableName} WHERE id = $1
        `, [migration.id]);
      }

      await client.query("COMMIT");

      const executionTime = Date.now() - startTime;
      this.config.logger(`✓ ${migration.name} (${executionTime}ms)`);

      return {
        success: true,
        migration,
        direction,
        executionTime,
      };
    } catch (error) {
      await client.query("ROLLBACK");

      const executionTime = Date.now() - startTime;
      this.config.logger(`✗ ${migration.name} failed: ${(error as Error).message}`);

      return {
        success: false,
        migration,
        direction,
        executionTime,
        error: error as Error,
      };
    } finally {
      client.release();
    }
  }
}
