/**
 * Configuration Loader
 * Load configuration from environment variables
 */

import type { z } from "zod";
import type { AppConfig, Environment } from "./types.js";
import { appConfigSchema } from "./schemas.js";

// ============ Environment Mapping ============

/**
 * Environment variable to config key mapping
 */
const ENV_MAPPING: Record<string, string> = {
  // Core
  NODE_ENV: "env",
  SERVICE_NAME: "serviceName",
  SERVICE_VERSION: "serviceVersion",
  FRONTEND_URL: "frontendUrl",
  BACKEND_URL: "backendUrl",

  // Server
  HOST: "server.host",
  PORT: "server.port",
  TRUST_PROXY: "server.trustProxy",
  KEEP_ALIVE_TIMEOUT: "server.keepAliveTimeout",
  HEADERS_TIMEOUT: "server.headersTimeout",
  BODY_LIMIT: "server.bodyLimit",

  // Database
  DATABASE_URL: "database.url",
  DB_POOL_MIN: "database.poolMin",
  DB_POOL_MAX: "database.poolMax",
  DB_CONNECTION_TIMEOUT: "database.connectionTimeout",
  DB_IDLE_TIMEOUT: "database.idleTimeout",
  DB_SSL: "database.ssl",

  // Redis
  REDIS_HOST: "redis.host",
  REDIS_PORT: "redis.port",
  REDIS_USERNAME: "redis.username",
  REDIS_PASSWORD: "redis.password",
  REDIS_DB: "redis.db",
  REDIS_TLS: "redis.tls",
  REDIS_KEY_PREFIX: "redis.keyPrefix",

  // NATS
  NATS_SERVERS: "nats.servers",
  NATS_USER: "nats.user",
  NATS_PASSWORD: "nats.password",
  NATS_TOKEN: "nats.token",
  NATS_TLS: "nats.tls",

  // CORS
  CORS_ORIGINS: "cors.origins",
  CORS_METHODS: "cors.methods",
  CORS_ALLOWED_HEADERS: "cors.allowedHeaders",
  CORS_CREDENTIALS: "cors.credentials",

  // Rate Limit
  RATE_LIMIT_WINDOW: "rateLimit.windowMs",
  RATE_LIMIT_MAX: "rateLimit.max",
  RATE_LIMIT_MESSAGE: "rateLimit.message",

  // Auth
  BETTER_AUTH_SECRET: "auth.secret",
  AUTH_SECRET: "auth.secret",
  JWT_SECRET: "auth.secret",
  ACCESS_TOKEN_TTL: "auth.accessTokenTtl",
  REFRESH_TOKEN_TTL: "auth.refreshTokenTtl",
  SESSION_TTL: "auth.sessionTtl",
  BCRYPT_ROUNDS: "auth.bcryptRounds",
  MAX_SESSIONS: "auth.maxSessions",

  // OAuth - Google
  GOOGLE_CLIENT_ID: "oauth.google.clientId",
  GOOGLE_CLIENT_SECRET: "oauth.google.clientSecret",
  GOOGLE_CALLBACK_URL: "oauth.google.callbackUrl",

  // OAuth - GitHub
  GITHUB_CLIENT_ID: "oauth.github.clientId",
  GITHUB_CLIENT_SECRET: "oauth.github.clientSecret",
  GITHUB_CALLBACK_URL: "oauth.github.callbackUrl",

  // OAuth - Apple
  APPLE_CLIENT_ID: "oauth.apple.clientId",
  APPLE_CLIENT_SECRET: "oauth.apple.clientSecret",
  APPLE_CALLBACK_URL: "oauth.apple.callbackUrl",

  // Email
  EMAIL_PROVIDER: "email.provider",
  EMAIL_FROM: "email.from",
  EMAIL_REPLY_TO: "email.replyTo",
  EMAIL_API_KEY: "email.apiKey",
  UNOSEND_API_KEY: "email.apiKey",
  SMTP_HOST: "email.host",
  SMTP_PORT: "email.port",
  SMTP_SECURE: "email.secure",
  SMTP_USER: "email.user",
  SMTP_PASSWORD: "email.password",

  // Storage (R2/S3)
  STORAGE_PROVIDER: "storage.provider",
  R2_BUCKET_NAME: "storage.bucket",
  S3_BUCKET_NAME: "storage.bucket",
  R2_ACCOUNT_ID: "storage.accountId",
  AWS_REGION: "storage.region",
  R2_ACCESS_KEY_ID: "storage.accessKeyId",
  AWS_ACCESS_KEY_ID: "storage.accessKeyId",
  R2_SECRET_ACCESS_KEY: "storage.secretAccessKey",
  AWS_SECRET_ACCESS_KEY: "storage.secretAccessKey",
  R2_PUBLIC_URL: "storage.publicUrl",
  S3_PUBLIC_URL: "storage.publicUrl",

  // Media
  MEDIASOUP_ANNOUNCED_IP: "media.announcedIp",
  MEDIA_MIN_PORT: "media.minPort",
  MEDIA_MAX_PORT: "media.maxPort",
  MEDIA_ENABLE_UDP: "media.enableUdp",
  MEDIA_ENABLE_TCP: "media.enableTcp",
  MEDIA_PREFER_UDP: "media.preferUdp",

  // Logging
  LOG_LEVEL: "logging.level",
  LOG_FORMAT: "logging.format",
  LOG_DESTINATION: "logging.destination",
  LOG_FILE_PATH: "logging.filePath",

  // Telemetry
  TELEMETRY_ENABLED: "telemetry.enabled",
  OTEL_SERVICE_NAME: "telemetry.serviceName",
  OTEL_EXPORTER_OTLP_ENDPOINT: "telemetry.tracingEndpoint",
  TRACING_ENABLED: "telemetry.tracingEnabled",
  TRACING_SAMPLE_RATE: "telemetry.tracingSampleRate",
  METRICS_ENABLED: "telemetry.metricsEnabled",
  METRICS_ENDPOINT: "telemetry.metricsEndpoint",
};

// ============ Utility Functions ============

/**
 * Set a nested property on an object using dot notation
 */
function setNestedProperty(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split(".");
  let current = obj;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]!;
    if (!(part in current) || typeof current[part] !== "object" || current[part] === null) {
      current[part] = {};
    }
    current = current[part] as Record<string, unknown>;
  }

  const lastPart = parts[parts.length - 1];
  if (lastPart) {
    current[lastPart] = value;
  }
}

/**
 * Get a nested property from an object using dot notation
 */
export function getNestedProperty<T = unknown>(obj: Record<string, unknown>, path: string): T | undefined {
  const parts = path.split(".");
  let current: unknown = obj;

  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }

  return current as T;
}

/**
 * Deep merge objects
 */
function deepMerge<T extends Record<string, unknown>>(target: T, source: Partial<T>): T {
  const result = { ...target };

  for (const key of Object.keys(source)) {
    const sourceValue = source[key as keyof T];
    const targetValue = result[key as keyof T];

    if (
      sourceValue !== undefined &&
      typeof sourceValue === "object" &&
      sourceValue !== null &&
      !Array.isArray(sourceValue) &&
      typeof targetValue === "object" &&
      targetValue !== null &&
      !Array.isArray(targetValue)
    ) {
      (result as Record<string, unknown>)[key] = deepMerge(
        targetValue as Record<string, unknown>,
        sourceValue as Record<string, unknown>
      );
    } else if (sourceValue !== undefined) {
      (result as Record<string, unknown>)[key] = sourceValue;
    }
  }

  return result;
}

// ============ Configuration Loader ============

/**
 * Load configuration from environment variables
 */
export function loadFromEnv(env: Record<string, string | undefined> = process.env): Record<string, unknown> {
  const config: Record<string, unknown> = {};

  for (const [envKey, configPath] of Object.entries(ENV_MAPPING)) {
    const value = env[envKey];
    if (value !== undefined && value !== "") {
      setNestedProperty(config, configPath, value);
    }
  }

  return config;
}

/**
 * Load and validate configuration
 */
export function loadConfig<T extends z.ZodType>(
  schema: T,
  overrides?: Partial<z.infer<T>>
): z.infer<T> {
  const envConfig = loadFromEnv();
  const merged = overrides ? deepMerge(envConfig as Record<string, unknown>, overrides as Record<string, unknown>) : envConfig;

  const result = schema.safeParse(merged);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => {
      const path = issue.path.join(".");
      return `  - ${path}: ${issue.message}`;
    });

    throw new Error(
      `Configuration validation failed:\n${errors.join("\n")}\n\n` +
        "Please check your environment variables and configuration."
    );
  }

  return result.data;
}

/**
 * Load application configuration
 */
export function loadAppConfig(overrides?: Partial<AppConfig>): AppConfig {
  return loadConfig(appConfigSchema, overrides as Partial<z.infer<typeof appConfigSchema>>);
}

// ============ Environment Helpers ============

/**
 * Check if running in development
 */
export function isDevelopment(env: Environment = (process.env.NODE_ENV as Environment) ?? "development"): boolean {
  return env === "development";
}

/**
 * Check if running in production
 */
export function isProduction(env: Environment = (process.env.NODE_ENV as Environment) ?? "development"): boolean {
  return env === "production";
}

/**
 * Check if running in test
 */
export function isTest(env: Environment = (process.env.NODE_ENV as Environment) ?? "development"): boolean {
  return env === "test";
}

/**
 * Check if running in staging
 */
export function isStaging(env: Environment = (process.env.NODE_ENV as Environment) ?? "development"): boolean {
  return env === "staging";
}

/**
 * Get current environment
 */
export function getEnvironment(): Environment {
  const env = process.env.NODE_ENV;
  if (env === "production" || env === "staging" || env === "test" || env === "development") {
    return env;
  }
  return "development";
}
