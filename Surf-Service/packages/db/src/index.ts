import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import schema from "./schema";

// Get the directory of this file and resolve to monorepo root
const __dirname = dirname(fileURLToPath(import.meta.url));
// packages/db/src -> packages/db -> packages -> root
const monorepoRoot = resolve(__dirname, "../../../");
config({ path: resolve(monorepoRoot, ".env") });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is not set");
}

// SSL configuration based on environment
// In production, always verify SSL certificates
// In development, allow self-signed certificates only if explicitly configured
const isProduction = process.env.NODE_ENV === "production";
const allowInsecureSSL = process.env.DB_ALLOW_INSECURE_SSL === "true";

const sslConfig = connectionString.includes("sslmode=require") || isProduction
  ? {
      // In production or when SSL is required, verify certificates
      // Set to false only in development with explicit opt-in
      rejectUnauthorized: isProduction ? true : !allowInsecureSSL,
    }
  : false; // No SSL for local development without SSL in connection string

const pool = new Pool({
  connectionString,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  ssl: sslConfig,
});

export const db = drizzle({ client: pool, schema });

// Export pool for migrations/seeds
export { pool };

// Export schema
export { default as schema } from "./schema";

// Export all repositories
export * from "./repositories";

// Export migrations
export * from "./migrations/index.js";

// Export seeds
export * from "./seeds/index.js";
