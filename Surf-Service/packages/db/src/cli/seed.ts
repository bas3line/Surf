#!/usr/bin/env bun
/**
 * Seeder CLI
 * Command-line interface for running seeders
 */

import { config } from "dotenv";
import { resolve } from "path";
import { Pool } from "pg";
import { SeederRunner } from "../seeds/runner.js";
import { developmentSeeders } from "../seeds/development.js";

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

const runner = new SeederRunner(pool, {
  logger: console.log,
  env: process.env.NODE_ENV ?? "development",
  dryRun: process.argv.includes("--dry-run"),
  fresh: process.argv.includes("--fresh"),
});

// Register development seeders
runner.register(developmentSeeders);

async function main() {
  const command = process.argv[2];

  try {
    if (command === "--help" || command === "-h") {
      console.log(`
Seeder CLI

Usage:
  bun run seed.ts [seeder-name] [options]

Commands:
  (none)           Run all seeders
  <name>           Run a specific seeder
  cleanup          Clean up all seeder data

Options:
  --fresh          Clean up before seeding
  --dry-run        Show what would be done without making changes

Available Seeders:
${developmentSeeders.map((s) => `  - ${s.name}`).join("\n")}
      `);
      return;
    }

    if (command === "cleanup") {
      const results = await runner.cleanup();
      const success = results.filter((r) => r.success).length;
      console.log(`Cleaned up ${success} seeders`);
      return;
    }

    if (command && !command.startsWith("-")) {
      // Run specific seeder
      const result = await runner.runOne(command);
      if (result?.success) {
        console.log(`Seeder '${command}' completed successfully`);
      } else if (result) {
        console.error(`Seeder '${command}' failed:`, result.error?.message);
        process.exit(1);
      }
      return;
    }

    // Run all seeders
    if (process.argv.includes("--fresh")) {
      const results = await runner.fresh();
      const success = results.filter((r) => r.success).length;
      console.log(`Fresh seeding completed: ${success} seeders run`);
    } else {
      const results = await runner.run();
      const success = results.filter((r) => r.success).length;
      console.log(`Seeding completed: ${success} seeders run`);
    }
  } catch (error) {
    console.error("Seeding failed:", (error as Error).message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
