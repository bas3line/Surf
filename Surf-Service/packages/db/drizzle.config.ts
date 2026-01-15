import { defineConfig } from "drizzle-kit";
import { config } from "dotenv";
import { resolve } from "path";

// Load .env from root directory
config({ path: resolve(__dirname, "../../.env") });

export default defineConfig({
  out: "./drizzle_backup",
  schema: "./src/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL! + "?sslmode=no-verify",
    ssl: { rejectUnauthorized: false },
  },
});
