/**
 * Configuration Schemas
 * Zod schemas for configuration validation
 */

import { z } from "zod";
import type { Environment, LogLevel } from "./types.js";

// ============ Primitive Schemas ============

/**
 * Environment schema
 */
export const environmentSchema = z.enum([
  "development",
  "test",
  "staging",
  "production",
]);

/**
 * Log level schema
 */
export const logLevelSchema = z.enum([
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
]);

/**
 * Port number schema
 */
export const portSchema = z.coerce.number().int().min(1).max(65535);

/**
 * Duration schema (accepts numbers or strings like "30s", "5m", "1h")
 */
export const durationSchema = z.union([
  z.number(),
  z.string().transform((val) => {
    const match = val.match(/^(\d+)(ms|s|m|h|d)?$/);
    if (!match) return parseInt(val, 10);

    const [, num, unit] = match;
    const value = parseInt(num ?? "0", 10);

    switch (unit) {
      case "ms":
        return value;
      case "s":
        return value * 1000;
      case "m":
        return value * 60 * 1000;
      case "h":
        return value * 60 * 60 * 1000;
      case "d":
        return value * 24 * 60 * 60 * 1000;
      default:
        return value;
    }
  }),
]);

/**
 * Byte size schema (accepts numbers or strings like "1KB", "5MB", "1GB")
 */
export const byteSizeSchema = z.union([
  z.number(),
  z.string().transform((val) => {
    const match = val.match(/^(\d+(?:\.\d+)?)(B|KB|MB|GB|TB)?$/i);
    if (!match) return parseInt(val, 10);

    const [, num, unit] = match;
    const value = parseFloat(num ?? "0");
    const upperUnit = unit?.toUpperCase();

    switch (upperUnit) {
      case "B":
        return Math.floor(value);
      case "KB":
        return Math.floor(value * 1024);
      case "MB":
        return Math.floor(value * 1024 * 1024);
      case "GB":
        return Math.floor(value * 1024 * 1024 * 1024);
      case "TB":
        return Math.floor(value * 1024 * 1024 * 1024 * 1024);
      default:
        return Math.floor(value);
    }
  }),
]);

/**
 * Boolean schema (accepts booleans or strings)
 */
export const booleanSchema = z.union([
  z.boolean(),
  z.string().transform((val) => {
    const lower = val.toLowerCase();
    return lower === "true" || lower === "1" || lower === "yes";
  }),
]);

/**
 * URL schema
 */
export const urlSchema = z.string().url();

/**
 * Optional URL schema
 */
export const optionalUrlSchema = z.string().url().optional();

/**
 * Comma-separated list schema
 */
export const listSchema = z.union([
  z.array(z.string()),
  z.string().transform((val) => val.split(",").map((s) => s.trim()).filter(Boolean)),
]);

// ============ Service Schemas ============

/**
 * Database configuration schema
 */
export const databaseConfigSchema = z.object({
  url: z.string().url(),
  poolMin: z.coerce.number().int().min(0).default(2),
  poolMax: z.coerce.number().int().min(1).default(10),
  connectionTimeout: durationSchema.default(10000),
  idleTimeout: durationSchema.default(30000),
  ssl: z.union([booleanSchema, z.enum(["require", "prefer"])]).optional(),
});

/**
 * Redis configuration schema
 */
export const redisConfigSchema = z.object({
  host: z.string().default("localhost"),
  port: portSchema.default(6379),
  username: z.string().optional(),
  password: z.string().optional(),
  db: z.coerce.number().int().min(0).max(15).default(0),
  tls: booleanSchema.default(false),
  keyPrefix: z.string().default("surf:"),
  maxRetries: z.coerce.number().int().min(0).default(3),
  retryDelay: durationSchema.default(1000),
});

/**
 * NATS configuration schema
 */
export const natsConfigSchema = z.object({
  servers: listSchema.default(["nats://localhost:4222"]),
  user: z.string().optional(),
  password: z.string().optional(),
  token: z.string().optional(),
  tls: booleanSchema.default(false),
  maxReconnectAttempts: z.coerce.number().int().min(-1).default(10),
  reconnectTimeWait: durationSchema.default(2000),
});

/**
 * Server configuration schema
 */
export const serverConfigSchema = z.object({
  host: z.string().default("0.0.0.0"),
  port: portSchema.default(3000),
  trustProxy: booleanSchema.default(true),
  keepAliveTimeout: durationSchema.default(65000),
  headersTimeout: durationSchema.default(66000),
  bodyLimit: byteSizeSchema.default("1MB"),
});

/**
 * CORS configuration schema
 */
export const corsConfigSchema = z.object({
  origins: listSchema.default(["http://localhost:3000"]),
  methods: listSchema.default(["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"]),
  allowedHeaders: listSchema.default(["Content-Type", "Authorization", "X-Request-ID"]),
  exposedHeaders: listSchema.default(["X-Request-ID", "X-RateLimit-Limit", "X-RateLimit-Remaining"]),
  credentials: booleanSchema.default(true),
  maxAge: durationSchema.default(86400),
});

/**
 * Rate limit configuration schema
 */
export const rateLimitConfigSchema = z.object({
  windowMs: durationSchema.default(60000),
  max: z.coerce.number().int().min(1).default(100),
  message: z.string().default("Too many requests, please try again later"),
  standardHeaders: booleanSchema.default(true),
  legacyHeaders: booleanSchema.default(false),
});

/**
 * Auth configuration schema
 */
export const authConfigSchema = z.object({
  secret: z.string().min(32),
  accessTokenTtl: durationSchema.default(900000), // 15 minutes
  refreshTokenTtl: durationSchema.default(604800000), // 7 days
  sessionTtl: durationSchema.default(86400000), // 24 hours
  bcryptRounds: z.coerce.number().int().min(10).max(15).default(12),
  maxSessions: z.coerce.number().int().min(1).default(5),
});

/**
 * OAuth provider configuration schema
 */
export const oauthProviderConfigSchema = z.object({
  clientId: z.string(),
  clientSecret: z.string(),
  callbackUrl: optionalUrlSchema,
  scopes: listSchema.optional(),
});

/**
 * OAuth configuration schema
 */
export const oauthConfigSchema = z.object({
  google: oauthProviderConfigSchema.optional(),
  github: oauthProviderConfigSchema.optional(),
  apple: oauthProviderConfigSchema.optional(),
});

/**
 * Email configuration schema
 */
export const emailConfigSchema = z.object({
  provider: z.enum(["smtp", "ses", "sendgrid", "resend", "unosend"]).default("smtp"),
  from: z.string().email(),
  replyTo: z.string().email().optional(),
  apiKey: z.string().optional(),
  host: z.string().optional(),
  port: portSchema.optional(),
  secure: booleanSchema.optional(),
  user: z.string().optional(),
  password: z.string().optional(),
});

/**
 * Storage configuration schema
 */
export const storageConfigSchema = z.object({
  provider: z.enum(["s3", "r2", "gcs", "local"]).default("local"),
  bucket: z.string(),
  region: z.string().optional(),
  endpoint: optionalUrlSchema,
  accessKeyId: z.string().optional(),
  secretAccessKey: z.string().optional(),
  publicUrl: optionalUrlSchema,
  maxFileSize: byteSizeSchema.default("100MB"),
});

/**
 * Media configuration schema
 */
export const mediaConfigSchema = z.object({
  announcedIp: z.string().default("127.0.0.1"),
  minPort: portSchema.default(10000),
  maxPort: portSchema.default(10100),
  enableUdp: booleanSchema.default(true),
  enableTcp: booleanSchema.default(true),
  preferUdp: booleanSchema.default(true),
  dtlsCertFile: z.string().optional(),
  dtlsKeyFile: z.string().optional(),
});

/**
 * Logging configuration schema
 */
export const loggingConfigSchema = z.object({
  level: logLevelSchema.default("info"),
  format: z.enum(["json", "pretty"]).default("json"),
  redactPaths: listSchema.default([
    "password",
    "secret",
    "token",
    "apiKey",
    "authorization",
  ]),
  destination: z.enum(["stdout", "file"]).default("stdout"),
  filePath: z.string().optional(),
});

/**
 * Telemetry configuration schema
 */
export const telemetryConfigSchema = z.object({
  enabled: booleanSchema.default(false),
  serviceName: z.string(),
  serviceVersion: z.string().default("1.0.0"),
  environment: environmentSchema.default("development"),
  tracingEnabled: booleanSchema.default(false),
  tracingEndpoint: optionalUrlSchema,
  tracingSampleRate: z.coerce.number().min(0).max(1).default(0.1),
  metricsEnabled: booleanSchema.default(false),
  metricsEndpoint: optionalUrlSchema,
  metricsInterval: durationSchema.default(15000),
});

/**
 * Complete application configuration schema
 */
export const appConfigSchema = z.object({
  env: environmentSchema.default("development"),
  serviceName: z.string().default("surf-api"),
  serviceVersion: z.string().default("1.0.0"),
  server: serverConfigSchema.default({}),
  database: databaseConfigSchema,
  redis: redisConfigSchema.default({}),
  nats: natsConfigSchema.optional(),
  cors: corsConfigSchema.default({}),
  rateLimit: rateLimitConfigSchema.default({}),
  auth: authConfigSchema,
  oauth: oauthConfigSchema.optional(),
  email: emailConfigSchema.optional(),
  storage: storageConfigSchema.optional(),
  media: mediaConfigSchema.optional(),
  logging: loggingConfigSchema.default({}),
  telemetry: telemetryConfigSchema.optional(),
  frontendUrl: urlSchema,
  backendUrl: urlSchema,
});

// ============ Export Types ============

export type DatabaseConfigInput = z.input<typeof databaseConfigSchema>;
export type RedisConfigInput = z.input<typeof redisConfigSchema>;
export type NatsConfigInput = z.input<typeof natsConfigSchema>;
export type ServerConfigInput = z.input<typeof serverConfigSchema>;
export type CorsConfigInput = z.input<typeof corsConfigSchema>;
export type RateLimitConfigInput = z.input<typeof rateLimitConfigSchema>;
export type AuthConfigInput = z.input<typeof authConfigSchema>;
export type EmailConfigInput = z.input<typeof emailConfigSchema>;
export type StorageConfigInput = z.input<typeof storageConfigSchema>;
export type MediaConfigInput = z.input<typeof mediaConfigSchema>;
export type LoggingConfigInput = z.input<typeof loggingConfigSchema>;
export type TelemetryConfigInput = z.input<typeof telemetryConfigSchema>;
export type AppConfigInput = z.input<typeof appConfigSchema>;
