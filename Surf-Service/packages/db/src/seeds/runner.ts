/**
 * Seeder Runner
 * Handles database seeding execution
 */

import { Pool, type PoolClient } from "pg";
import type {
  Seeder,
  SeederContext,
  SeederRunnerConfig,
  SeederResult,
} from "./types.js";

const DEFAULT_CONFIG: Required<SeederRunnerConfig> = {
  logger: console.log,
  env: process.env.NODE_ENV ?? "development",
  dryRun: false,
  fresh: false,
};

/**
 * Seeder Runner class
 */
export class SeederRunner {
  private pool: Pool;
  private config: Required<SeederRunnerConfig>;
  private seeders: Seeder[] = [];

  constructor(pool: Pool, config: SeederRunnerConfig = {}) {
    this.pool = pool;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Register seeders
   */
  register(seeders: Seeder[]): void {
    this.seeders = [...this.seeders, ...seeders].sort(
      (a, b) => a.order - b.order
    );
  }

  /**
   * Create seeder context
   */
  private createContext(client: PoolClient): SeederContext {
    return {
      sql: async <T = unknown>(query: string, params?: unknown[]) => {
        const result = await client.query(query, params);
        return result.rows as T[];
      },
      insert: async <T = Record<string, unknown>>(
        table: string,
        data: Record<string, unknown>
      ) => {
        const keys = Object.keys(data);
        const values = Object.values(data);
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(", ");
        const columns = keys.join(", ");

        const result = await client.query(
          `INSERT INTO ${table} (${columns}) VALUES (${placeholders}) RETURNING *`,
          values
        );
        return result.rows[0] as T;
      },
      insertMany: async <T = Record<string, unknown>>(
        table: string,
        dataArray: Record<string, unknown>[]
      ) => {
        if (dataArray.length === 0) return [] as T[];

        const results: T[] = [];
        for (const data of dataArray) {
          const keys = Object.keys(data);
          const values = Object.values(data);
          const placeholders = keys.map((_, i) => `$${i + 1}`).join(", ");
          const columns = keys.join(", ");

          const result = await client.query(
            `INSERT INTO ${table} (${columns}) VALUES (${placeholders}) RETURNING *`,
            values
          );
          results.push(result.rows[0] as T);
        }
        return results;
      },
      truncate: async (table: string, cascade = false) => {
        await client.query(
          `TRUNCATE TABLE ${table}${cascade ? " CASCADE" : ""}`
        );
      },
      env: this.config.env,
      isDev: this.config.env === "development",
      isTest: this.config.env === "test",
      isProd: this.config.env === "production",
      log: this.config.logger,
    };
  }

  /**
   * Run all registered seeders
   */
  async run(): Promise<SeederResult[]> {
    const client = await this.pool.connect();
    const results: SeederResult[] = [];

    this.config.logger(`Running seeders in ${this.config.env} environment...`);

    try {
      await client.query("BEGIN");

      const context = this.createContext(client);

      for (const seeder of this.seeders) {
        const result = await this.runSeeder(seeder, context);
        results.push(result);

        if (!result.success) {
          throw result.error;
        }
      }

      if (this.config.dryRun) {
        await client.query("ROLLBACK");
        this.config.logger("[DRY RUN] Changes rolled back");
      } else {
        await client.query("COMMIT");
      }
    } catch (error) {
      await client.query("ROLLBACK");
      this.config.logger(`Seeding failed: ${(error as Error).message}`);
    } finally {
      client.release();
    }

    return results;
  }

  /**
   * Run a specific seeder
   */
  async runOne(name: string): Promise<SeederResult | null> {
    const seeder = this.seeders.find((s) => s.name === name);
    if (!seeder) {
      this.config.logger(`Seeder '${name}' not found`);
      return null;
    }

    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");

      const context = this.createContext(client);
      const result = await this.runSeeder(seeder, context);

      if (result.success && !this.config.dryRun) {
        await client.query("COMMIT");
      } else {
        await client.query("ROLLBACK");
      }

      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Clean up all seeder data
   */
  async cleanup(): Promise<SeederResult[]> {
    const client = await this.pool.connect();
    const results: SeederResult[] = [];

    this.config.logger("Cleaning up seeder data...");

    try {
      await client.query("BEGIN");

      const context = this.createContext(client);

      // Run cleanup in reverse order
      const reversedSeeders = [...this.seeders].reverse();

      for (const seeder of reversedSeeders) {
        if (!seeder.cleanup) continue;

        const startTime = Date.now();

        try {
          if (!this.config.dryRun) {
            await seeder.cleanup(context);
          }

          results.push({
            success: true,
            seeder,
            executionTime: Date.now() - startTime,
          });

          this.config.logger(`✓ Cleaned ${seeder.name}`);
        } catch (error) {
          results.push({
            success: false,
            seeder,
            executionTime: Date.now() - startTime,
            error: error as Error,
          });
          throw error;
        }
      }

      if (!this.config.dryRun) {
        await client.query("COMMIT");
      } else {
        await client.query("ROLLBACK");
      }
    } catch (error) {
      await client.query("ROLLBACK");
      this.config.logger(`Cleanup failed: ${(error as Error).message}`);
    } finally {
      client.release();
    }

    return results;
  }

  /**
   * Run fresh seed (cleanup then run)
   */
  async fresh(): Promise<SeederResult[]> {
    await this.cleanup();
    return await this.run();
  }

  /**
   * Run a single seeder
   */
  private async runSeeder(
    seeder: Seeder,
    context: SeederContext
  ): Promise<SeederResult> {
    const startTime = Date.now();

    this.config.logger(`Seeding: ${seeder.name}`);

    if (this.config.dryRun) {
      this.config.logger(`[DRY RUN] Would run seeder ${seeder.name}`);
      return {
        success: true,
        seeder,
        executionTime: 0,
      };
    }

    try {
      await seeder.run(context);

      const executionTime = Date.now() - startTime;
      this.config.logger(`✓ ${seeder.name} (${executionTime}ms)`);

      return {
        success: true,
        seeder,
        executionTime,
      };
    } catch (error) {
      const executionTime = Date.now() - startTime;
      this.config.logger(`✗ ${seeder.name} failed: ${(error as Error).message}`);

      return {
        success: false,
        seeder,
        executionTime,
        error: error as Error,
      };
    }
  }
}
