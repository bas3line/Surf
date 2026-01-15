/**
 * Configuration Package
 * Centralized configuration management with validation
 */

// Types
export type {
  Environment,
  LogLevel,
  ConfigSource,
  ConfigValue,
  ConfigSchemaDefinition,
  DatabaseConfig,
  RedisConfig,
  NatsConfig,
  ServerConfig,
  CorsConfig,
  RateLimitConfig,
  AuthConfig,
  OAuthProviderConfig,
  OAuthConfig,
  EmailConfig,
  StorageConfig,
  MediaConfig,
  LoggingConfig,
  TelemetryConfig,
  AppConfig,
  ConfigProvider,
} from "./types.js";

// Schemas
export {
  // Primitive schemas
  environmentSchema,
  logLevelSchema,
  portSchema,
  durationSchema,
  byteSizeSchema,
  booleanSchema,
  urlSchema,
  optionalUrlSchema,
  listSchema,
  // Service schemas
  databaseConfigSchema,
  redisConfigSchema,
  natsConfigSchema,
  serverConfigSchema,
  corsConfigSchema,
  rateLimitConfigSchema,
  authConfigSchema,
  oauthProviderConfigSchema,
  oauthConfigSchema,
  emailConfigSchema,
  storageConfigSchema,
  mediaConfigSchema,
  loggingConfigSchema,
  telemetryConfigSchema,
  appConfigSchema,
  // Input types
  type DatabaseConfigInput,
  type RedisConfigInput,
  type NatsConfigInput,
  type ServerConfigInput,
  type CorsConfigInput,
  type RateLimitConfigInput,
  type AuthConfigInput,
  type EmailConfigInput,
  type StorageConfigInput,
  type MediaConfigInput,
  type LoggingConfigInput,
  type TelemetryConfigInput,
  type AppConfigInput,
} from "./schemas.js";

// Loader
export {
  loadFromEnv,
  loadConfig,
  loadAppConfig,
  getNestedProperty,
  // Environment helpers
  isDevelopment,
  isProduction,
  isTest,
  isStaging,
  getEnvironment,
} from "./loader.js";

// ============ Convenience Re-exports ============

import type { AppConfig } from "./types.js";
import { loadAppConfig, getEnvironment } from "./loader.js";

// Singleton config instance
let configInstance: AppConfig | null = null;

/**
 * Initialize the global configuration
 */
export function initConfig(overrides?: Partial<AppConfig>): AppConfig {
  configInstance = loadAppConfig(overrides);
  return configInstance;
}

/**
 * Get the global configuration (must call initConfig first)
 */
export function getConfig(): AppConfig {
  if (!configInstance) {
    throw new Error(
      "Configuration not initialized. Call initConfig() first."
    );
  }
  return configInstance;
}

/**
 * Check if configuration has been initialized
 */
export function isConfigInitialized(): boolean {
  return configInstance !== null;
}

/**
 * Reset configuration (useful for testing)
 */
export function resetConfig(): void {
  configInstance = null;
}

// ============ Config Defaults ============

/**
 * Default configuration values
 */
export const CONFIG_DEFAULTS = {
  // Server
  host: "0.0.0.0",
  port: 3000,

  // Database
  dbPoolMin: 2,
  dbPoolMax: 10,
  dbConnectionTimeout: 10000,
  dbIdleTimeout: 30000,

  // Redis
  redisHost: "localhost",
  redisPort: 6379,
  redisDb: 0,
  redisKeyPrefix: "surf:",

  // Rate Limit
  rateLimitWindow: 60000, // 1 minute
  rateLimitMax: 100,

  // Auth
  accessTokenTtl: 15 * 60 * 1000, // 15 minutes
  refreshTokenTtl: 7 * 24 * 60 * 60 * 1000, // 7 days
  sessionTtl: 24 * 60 * 60 * 1000, // 24 hours
  bcryptRounds: 12,
  maxSessions: 5,

  // Logging
  logLevel: "info",
  logFormat: "json",

  // Storage
  maxFileSize: 100 * 1024 * 1024, // 100MB

  // Media
  mediaMinPort: 10000,
  mediaMaxPort: 10100,
} as const;

// ============ Environment Variable Names ============

/**
 * Common environment variable names
 */
export const ENV_VARS = {
  // Core
  NODE_ENV: "NODE_ENV",
  SERVICE_NAME: "SERVICE_NAME",
  FRONTEND_URL: "FRONTEND_URL",
  BACKEND_URL: "BACKEND_URL",

  // Database
  DATABASE_URL: "DATABASE_URL",

  // Redis
  REDIS_HOST: "REDIS_HOST",
  REDIS_PORT: "REDIS_PORT",
  REDIS_PASSWORD: "REDIS_PASSWORD",

  // Auth
  AUTH_SECRET: "BETTER_AUTH_SECRET",
  GOOGLE_CLIENT_ID: "GOOGLE_CLIENT_ID",
  GOOGLE_CLIENT_SECRET: "GOOGLE_CLIENT_SECRET",

  // Email
  EMAIL_FROM: "EMAIL_FROM",
  EMAIL_API_KEY: "UNOSEND_API_KEY",

  // Storage
  R2_BUCKET_NAME: "R2_BUCKET_NAME",
  R2_ACCESS_KEY_ID: "R2_ACCESS_KEY_ID",
  R2_SECRET_ACCESS_KEY: "R2_SECRET_ACCESS_KEY",

  // Media
  MEDIASOUP_ANNOUNCED_IP: "MEDIASOUP_ANNOUNCED_IP",
} as const;
