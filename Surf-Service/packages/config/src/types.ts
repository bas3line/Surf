/**
 * Configuration Types
 * Type definitions for the configuration system
 */

import type { z } from "zod";

// ============ Environment Types ============

/**
 * Supported environment types
 */
export type Environment = "development" | "test" | "staging" | "production";

/**
 * Log level types
 */
export type LogLevel = "trace" | "debug" | "info" | "warn" | "error" | "fatal";

// ============ Config Schema Types ============

/**
 * Configuration source
 */
export type ConfigSource = "env" | "file" | "remote" | "default";

/**
 * Configuration value with metadata
 */
export interface ConfigValue<T = unknown> {
  value: T;
  source: ConfigSource;
  key: string;
  redacted?: boolean;
}

/**
 * Configuration schema definition
 */
export interface ConfigSchemaDefinition<T extends z.ZodType> {
  /** Zod schema for validation */
  schema: T;
  /** Environment variable name */
  envKey?: string;
  /** Default value */
  default?: z.infer<T>;
  /** Description */
  description?: string;
  /** Is this a sensitive value (should be redacted in logs) */
  sensitive?: boolean;
  /** Required in production */
  requiredInProduction?: boolean;
  /** Deprecated - use alternative */
  deprecated?: string;
}

// ============ Service Config Types ============

/**
 * Database configuration
 */
export interface DatabaseConfig {
  url: string;
  poolMin: number;
  poolMax: number;
  connectionTimeout: number;
  idleTimeout: number;
  ssl?: boolean | "require" | "prefer";
}

/**
 * Redis configuration
 */
export interface RedisConfig {
  host: string;
  port: number;
  username?: string;
  password?: string;
  db: number;
  tls: boolean;
  keyPrefix: string;
  maxRetries: number;
  retryDelay: number;
}

/**
 * NATS configuration
 */
export interface NatsConfig {
  servers: string[];
  user?: string;
  password?: string;
  token?: string;
  tls: boolean;
  maxReconnectAttempts: number;
  reconnectTimeWait: number;
}

/**
 * HTTP server configuration
 */
export interface ServerConfig {
  host: string;
  port: number;
  trustProxy: boolean;
  keepAliveTimeout: number;
  headersTimeout: number;
  bodyLimit: number;
}

/**
 * CORS configuration
 */
export interface CorsConfig {
  origins: string[];
  methods: string[];
  allowedHeaders: string[];
  exposedHeaders: string[];
  credentials: boolean;
  maxAge: number;
}

/**
 * Rate limit configuration
 */
export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message: string;
  standardHeaders: boolean;
  legacyHeaders: boolean;
}

/**
 * Auth configuration
 */
export interface AuthConfig {
  secret: string;
  accessTokenTtl: number;
  refreshTokenTtl: number;
  sessionTtl: number;
  bcryptRounds: number;
  maxSessions: number;
}

/**
 * OAuth provider configuration
 */
export interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl?: string;
  scopes?: string[];
}

/**
 * OAuth configuration
 */
export interface OAuthConfig {
  google?: OAuthProviderConfig;
  github?: OAuthProviderConfig;
  apple?: OAuthProviderConfig;
}

/**
 * Email configuration
 */
export interface EmailConfig {
  provider: "smtp" | "ses" | "sendgrid" | "resend" | "unosend";
  from: string;
  replyTo?: string;
  // Provider-specific
  apiKey?: string;
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  password?: string;
}

/**
 * Storage configuration (S3/R2)
 */
export interface StorageConfig {
  provider: "s3" | "r2" | "gcs" | "local";
  bucket: string;
  region?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  publicUrl?: string;
  maxFileSize?: number;
}

/**
 * Media/WebRTC configuration
 */
export interface MediaConfig {
  announcedIp: string;
  minPort: number;
  maxPort: number;
  enableUdp: boolean;
  enableTcp: boolean;
  preferUdp: boolean;
  dtlsCertFile?: string;
  dtlsKeyFile?: string;
}

/**
 * Logging configuration
 */
export interface LoggingConfig {
  level: LogLevel;
  format: "json" | "pretty";
  redactPaths?: string[];
  destination?: "stdout" | "file";
  filePath?: string;
}

/**
 * Telemetry configuration
 */
export interface TelemetryConfig {
  enabled: boolean;
  serviceName: string;
  serviceVersion: string;
  environment: Environment;
  // Tracing
  tracingEnabled?: boolean;
  tracingEndpoint?: string;
  tracingSampleRate?: number;
  // Metrics
  metricsEnabled?: boolean;
  metricsEndpoint?: string;
  metricsInterval?: number;
}

// ============ Full App Config ============

/**
 * Complete application configuration
 */
export interface AppConfig {
  env: Environment;
  serviceName: string;
  serviceVersion: string;
  server: ServerConfig;
  database: DatabaseConfig;
  redis: RedisConfig;
  nats?: NatsConfig;
  cors: CorsConfig;
  rateLimit: RateLimitConfig;
  auth: AuthConfig;
  oauth?: OAuthConfig;
  email?: EmailConfig;
  storage?: StorageConfig;
  media?: MediaConfig;
  logging: LoggingConfig;
  telemetry?: TelemetryConfig;
  frontendUrl: string;
  backendUrl: string;
}

// ============ Config Provider Interface ============

/**
 * Configuration provider interface
 */
export interface ConfigProvider {
  /** Get a single config value */
  get<T>(key: string): T | undefined;
  /** Get a config value or throw */
  getOrThrow<T>(key: string): T;
  /** Get all config values */
  getAll(): Record<string, unknown>;
  /** Check if a key exists */
  has(key: string): boolean;
  /** Reload configuration */
  reload(): Promise<void>;
}
