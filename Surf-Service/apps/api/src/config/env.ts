import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";
import { config } from "dotenv";
import { resolve } from "path";

config({ path: resolve(process.cwd(), "../../.env") });

export const env = createEnv({
  server: {
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    DATABASE_URL: z
      .string({ message: "The DATABASE_URL environment variable must be set." })
      .url(
        "The value provided for DATABASE_URL is not a valid URL. Please check the format."
      ),

    BETTER_AUTH_SECRET: z
      .string({
        message: "The BETTER_AUTH_SECRET environment variable is required.",
      })
      .min(
        32,
        "BETTER_AUTH_SECRET must be at least 32 characters long for security."
      ),

    GOOGLE_CLIENT_ID: z
      .string({
        message: "The GOOGLE_CLIENT_ID environment variable is optional.",
      })
      .optional(),

    GOOGLE_CLIENT_SECRET: z
      .string({
        message: "The GOOGLE_CLIENT_SECRET environment variable is optional.",
      })
      .optional(),

    EMAIL_FROM: z
      .string({ message: "The EMAIL_FROM environment variable is optional." })
      .email(
        "EMAIL_FROM must be a valid email address (e.g., example@domain.com)."
      )
      .optional(),

    RESEND_API_KEY: z
      .string({ message: "The RESEND_API_KEY environment variable is required for email." })
      .optional(),

    FRONTEND_URL: z
      .string({ message: "The FRONTEND_URL environment variable is required." })
      .url("FRONTEND_URL must be a valid URL (e.g., http://localhost:3000)."),

    BACKEND_URL: z
      .string({ message: "The BACKEND_URL environment variable is required." })
      .url("BACKEND_URL must be a valid URL (e.g., http://localhost:4000)."),

    DISCORD_URL: z
      .string({ message: "The DISCORD_URL webhook is optional for thoughts." })
      .url("DISCORD_URL must be a valid URL")
      .optional(),

    MEDIASOUP_ANNOUNCED_IP: z
      .string({ message: "The MEDIASOUP_ANNOUNCED_IP is optional." })
      .optional()
      .default("127.0.0.1"),
    PORT: z
      .string({ message: "The PORT environment variable is optional." })
      .optional()
      .default("1284")
      .transform((val) => parseInt(val, 10))
      .pipe(z.number().min(1).max(65535)),

    // Redis/Valkey configuration
    REDIS_HOST: z
      .string({ message: "The REDIS_HOST environment variable is required." })
      .default("localhost"),

    REDIS_PORT: z
      .string({ message: "The REDIS_PORT environment variable is optional." })
      .optional()
      .default("6379")
      .transform((val) => parseInt(val, 10))
      .pipe(z.number().min(1).max(65535)),

    REDIS_USERNAME: z
      .string({
        message: "The REDIS_USERNAME environment variable is optional.",
      })
      .optional(),

    REDIS_PASSWORD: z
      .string({
        message: "The REDIS_PASSWORD environment variable is optional.",
      })
      .optional(),

    // Cloudflare R2 configuration for recordings
    R2_ACCOUNT_ID: z
      .string({
        message:
          "The R2_ACCOUNT_ID environment variable is required for recordings.",
      })
      .optional(),

    R2_ACCESS_KEY_ID: z
      .string({
        message:
          "The R2_ACCESS_KEY_ID environment variable is required for recordings.",
      })
      .optional(),

    R2_SECRET_ACCESS_KEY: z
      .string({
        message:
          "The R2_SECRET_ACCESS_KEY environment variable is required for recordings.",
      })
      .optional(),

    R2_BUCKET_NAME: z
      .string({
        message:
          "The R2_BUCKET_NAME environment variable is required for recordings.",
      })
      .optional()
      .default("surf-recordings"),

    R2_PUBLIC_URL: z
      .string({
        message: "The R2_PUBLIC_URL environment variable is optional.",
      })
      .url("R2_PUBLIC_URL must be a valid URL")
      .optional(),

    // AI Service URL for transcription
    NEXT_PUBLIC_AI_SERVICE_URL: z
      .string({
        message: "The NEXT_PUBLIC_AI_SERVICE_URL environment variable is optional.",
      })
      .url("NEXT_PUBLIC_AI_SERVICE_URL must be a valid URL")
      .optional()
      .default("http://localhost:3001"),

    // NATS configuration
    NATS_URL: z
      .string({
        message: "The NATS_URL environment variable is optional.",
      })
      .optional()
      .default("nats://localhost:4222"),

    NATS_USER: z
      .string({
        message: "The NATS_USER environment variable is optional.",
      })
      .optional(),

    NATS_PASSWORD: z
      .string({
        message: "The NATS_PASSWORD environment variable is optional.",
      })
      .optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});
