#!/usr/bin/env bun
/**
 * Migration CLI
 * Command-line interface for running migrations
 */

import { config } from "dotenv";
import { resolve } from "path";
import { Pool } from "pg";
import { MigrationRunner } from "../migrations/runner.js";

// Load environment
config({ path: resolve(process.cwd(), "../../.env") });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL environment variable is not set");
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

const runner = new MigrationRunner(pool, {
  logger: console.log,
  dryRun: process.argv.includes("--dry-run"),
});

// Register migrations here
// Import your migrations and register them:
// import { migration_001 } from "../migrations/001_initial.js";
// runner.register([migration_001]);

async function main() {
  const command = process.argv[2];

  try {
    switch (command) {
      case "up": {
        const target = process.argv[3];
        if (target) {
          const results = await runner.upTo(parseInt(target, 10));
          console.log(`Applied ${results.filter((r) => r.success).length} migrations`);
        } else {
          const results = await runner.up();
          console.log(`Applied ${results.filter((r) => r.success).length} migrations`);
        }
        break;
      }

      case "down": {
        const target = process.argv[3];
        if (target) {
          const results = await runner.downTo(parseInt(target, 10));
          console.log(`Rolled back ${results.filter((r) => r.success).length} migrations`);
        } else {
          const result = await runner.down();
          if (result) {
            console.log(`Rolled back: ${result.migration.name}`);
          }
        }
        break;
      }

      case "status": {
        const status = await runner.status();
        console.log("\nMigration Status:");
        console.log("=================");
        console.log(`Current version: ${status.currentVersion}`);
        console.log(`\nApplied (${status.applied.length}):`);
        for (const m of status.applied) {
          console.log(`  - v${m.version}: ${m.name} (${m.appliedAt.toISOString()})`);
        }
        console.log(`\nPending (${status.pending.length}):`);
        for (const m of status.pending) {
          console.log(`  - v${m.version}: ${m.name}`);
        }
        break;
      }

      case "reset": {
        const results = await runner.reset();
        console.log(`Reset ${results.filter((r) => r.success).length} migrations`);
        break;
      }

      case "refresh": {
        const results = await runner.refresh();
        console.log(`Refreshed ${results.filter((r) => r.success).length} migrations`);
        break;
      }

      default:
        console.log(`
Migration CLI

Usage:
  bun run migrate.ts <command> [options]

Commands:
  up [version]     Run all pending migrations (or up to specific version)
  down [version]   Rollback last migration (or to specific version)
  status           Show migration status
  reset            Rollback all migrations
  refresh          Reset and re-run all migrations

Options:
  --dry-run        Show what would be done without making changes
        `);
    }
  } catch (error) {
    console.error("Migration failed:", (error as Error).message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
