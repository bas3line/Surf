/**
 * @surf/metrics - Prometheus Metrics
 *
 * Provides metrics collection for monitoring and observability.
 * Exposes metrics in Prometheus format.
 */

import {
  Registry,
  Counter,
  Histogram,
  Gauge,
  Summary,
  collectDefaultMetrics,
} from "prom-client";

// ============ Registry ============

/**
 * Global metrics registry
 */
export const registry = new Registry();

/**
 * Initialize default metrics (process, Node.js runtime)
 */
export function initDefaultMetrics(prefix: string = "surf_"): void {
  collectDefaultMetrics({
    register: registry,
    prefix,
  });
}

// ============ HTTP Metrics ============

/**
 * Total HTTP requests counter
 */
export const httpRequestsTotal = new Counter({
  name: "surf_http_requests_total",
  help: "Total number of HTTP requests",
  labelNames: ["method", "path", "status"] as const,
  registers: [registry],
});

/**
 * HTTP request duration histogram
 */
export const httpRequestDuration = new Histogram({
  name: "surf_http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "path", "status"] as const,
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
});

/**
 * HTTP request size histogram
 */
export const httpRequestSize = new Histogram({
  name: "surf_http_request_size_bytes",
  help: "HTTP request body size in bytes",
  labelNames: ["method", "path"] as const,
  buckets: [100, 1000, 10000, 100000, 1000000, 10000000],
  registers: [registry],
});

/**
 * HTTP response size histogram
 */
export const httpResponseSize = new Histogram({
  name: "surf_http_response_size_bytes",
  help: "HTTP response body size in bytes",
  labelNames: ["method", "path"] as const,
  buckets: [100, 1000, 10000, 100000, 1000000, 10000000],
  registers: [registry],
});

/**
 * Active HTTP connections gauge
 */
export const httpActiveConnections = new Gauge({
  name: "surf_http_active_connections",
  help: "Number of active HTTP connections",
  registers: [registry],
});

// ============ Database Metrics ============

/**
 * Database query duration histogram
 */
export const dbQueryDuration = new Histogram({
  name: "surf_db_query_duration_seconds",
  help: "Database query duration in seconds",
  labelNames: ["operation", "table"] as const,
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [registry],
});

/**
 * Database query total counter
 */
export const dbQueriesTotal = new Counter({
  name: "surf_db_queries_total",
  help: "Total number of database queries",
  labelNames: ["operation", "table", "status"] as const,
  registers: [registry],
});

/**
 * Database connection pool gauge
 */
export const dbConnectionPool = new Gauge({
  name: "surf_db_connection_pool",
  help: "Database connection pool status",
  labelNames: ["state"] as const,
  registers: [registry],
});

/**
 * Database connection pool waiting gauge
 */
export const dbConnectionWaiting = new Gauge({
  name: "surf_db_connection_waiting",
  help: "Number of clients waiting for a connection",
  registers: [registry],
});

// ============ Cache Metrics ============

/**
 * Cache operations counter
 */
export const cacheOperations = new Counter({
  name: "surf_cache_operations_total",
  help: "Total cache operations",
  labelNames: ["operation", "result"] as const,
  registers: [registry],
});

/**
 * Cache hit rate gauge
 */
export const cacheHitRate = new Gauge({
  name: "surf_cache_hit_rate",
  help: "Cache hit rate (0-1)",
  registers: [registry],
});

/**
 * Cache size gauge
 */
export const cacheSize = new Gauge({
  name: "surf_cache_size_bytes",
  help: "Total cache size in bytes",
  registers: [registry],
});

/**
 * Cache keys count gauge
 */
export const cacheKeys = new Gauge({
  name: "surf_cache_keys_total",
  help: "Total number of keys in cache",
  registers: [registry],
});

// ============ NATS Metrics ============

/**
 * NATS messages published counter
 */
export const natsMessagesPublished = new Counter({
  name: "surf_nats_messages_published_total",
  help: "Total NATS messages published",
  labelNames: ["subject"] as const,
  registers: [registry],
});

/**
 * NATS messages received counter
 */
export const natsMessagesReceived = new Counter({
  name: "surf_nats_messages_received_total",
  help: "Total NATS messages received",
  labelNames: ["subject"] as const,
  registers: [registry],
});

/**
 * NATS message processing duration histogram
 */
export const natsMessageDuration = new Histogram({
  name: "surf_nats_message_duration_seconds",
  help: "NATS message processing duration in seconds",
  labelNames: ["subject"] as const,
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
  registers: [registry],
});

/**
 * NATS connection status gauge
 */
export const natsConnectionStatus = new Gauge({
  name: "surf_nats_connection_status",
  help: "NATS connection status (1 = connected, 0 = disconnected)",
  registers: [registry],
});

// ============ Job Queue Metrics ============

/**
 * Jobs enqueued counter
 */
export const jobsEnqueued = new Counter({
  name: "surf_jobs_enqueued_total",
  help: "Total jobs enqueued",
  labelNames: ["name", "priority"] as const,
  registers: [registry],
});

/**
 * Jobs processed counter
 */
export const jobsProcessed = new Counter({
  name: "surf_jobs_processed_total",
  help: "Total jobs processed",
  labelNames: ["name", "status"] as const,
  registers: [registry],
});

/**
 * Job processing duration histogram
 */
export const jobDuration = new Histogram({
  name: "surf_job_duration_seconds",
  help: "Job processing duration in seconds",
  labelNames: ["name"] as const,
  buckets: [0.1, 0.5, 1, 5, 10, 30, 60, 300],
  registers: [registry],
});

/**
 * Active jobs gauge
 */
export const jobsActive = new Gauge({
  name: "surf_jobs_active",
  help: "Number of currently active jobs",
  labelNames: ["name"] as const,
  registers: [registry],
});

/**
 * Pending jobs gauge
 */
export const jobsPending = new Gauge({
  name: "surf_jobs_pending",
  help: "Number of pending jobs",
  labelNames: ["name"] as const,
  registers: [registry],
});

/**
 * Failed jobs gauge
 */
export const jobsFailed = new Gauge({
  name: "surf_jobs_failed",
  help: "Number of failed jobs",
  labelNames: ["name"] as const,
  registers: [registry],
});

// ============ Business Metrics ============

/**
 * Active calls gauge
 */
export const activeCalls = new Gauge({
  name: "surf_active_calls",
  help: "Number of currently active calls",
  registers: [registry],
});

/**
 * Call participants histogram
 */
export const callParticipants = new Histogram({
  name: "surf_call_participants",
  help: "Number of participants per call",
  buckets: [1, 2, 3, 5, 10, 25, 50, 100],
  registers: [registry],
});

/**
 * Call duration histogram
 */
export const callDuration = new Histogram({
  name: "surf_call_duration_seconds",
  help: "Call duration in seconds",
  buckets: [60, 300, 600, 1800, 3600, 7200, 14400],
  registers: [registry],
});

/**
 * Calls created counter
 */
export const callsCreated = new Counter({
  name: "surf_calls_created_total",
  help: "Total calls created",
  labelNames: ["access_type"] as const,
  registers: [registry],
});

/**
 * Active users gauge
 */
export const activeUsers = new Gauge({
  name: "surf_active_users",
  help: "Number of currently active users",
  registers: [registry],
});

/**
 * User registrations counter
 */
export const userRegistrations = new Counter({
  name: "surf_user_registrations_total",
  help: "Total user registrations",
  registers: [registry],
});

/**
 * Recordings created counter
 */
export const recordingsCreated = new Counter({
  name: "surf_recordings_created_total",
  help: "Total recordings created",
  labelNames: ["format"] as const,
  registers: [registry],
});

/**
 * Recording storage gauge
 */
export const recordingStorage = new Gauge({
  name: "surf_recording_storage_bytes",
  help: "Total recording storage used in bytes",
  registers: [registry],
});

/**
 * Notifications sent counter
 */
export const notificationsSent = new Counter({
  name: "surf_notifications_sent_total",
  help: "Total notifications sent",
  labelNames: ["type", "channel"] as const,
  registers: [registry],
});

/**
 * Contact requests counter
 */
export const contactRequests = new Counter({
  name: "surf_contact_requests_total",
  help: "Total contact requests",
  labelNames: ["status"] as const,
  registers: [registry],
});

// ============ Circuit Breaker Metrics ============

/**
 * Circuit breaker state gauge
 */
export const circuitBreakerState = new Gauge({
  name: "surf_circuit_breaker_state",
  help: "Circuit breaker state (0=closed, 1=half_open, 2=open)",
  labelNames: ["name"] as const,
  registers: [registry],
});

/**
 * Circuit breaker trips counter
 */
export const circuitBreakerTrips = new Counter({
  name: "surf_circuit_breaker_trips_total",
  help: "Total circuit breaker trips",
  labelNames: ["name"] as const,
  registers: [registry],
});

// ============ Authentication Metrics ============

/**
 * Authentication attempts counter
 */
export const authAttempts = new Counter({
  name: "surf_auth_attempts_total",
  help: "Total authentication attempts",
  labelNames: ["method", "status"] as const,
  registers: [registry],
});

/**
 * Active sessions gauge
 */
export const activeSessions = new Gauge({
  name: "surf_active_sessions",
  help: "Number of active user sessions",
  registers: [registry],
});

// ============ Rate Limiting Metrics ============

/**
 * Rate limit hits counter
 */
export const rateLimitHits = new Counter({
  name: "surf_rate_limit_hits_total",
  help: "Total rate limit hits",
  labelNames: ["tier", "endpoint"] as const,
  registers: [registry],
});

// ============ Error Metrics ============

/**
 * Errors counter
 */
export const errorsTotal = new Counter({
  name: "surf_errors_total",
  help: "Total errors",
  labelNames: ["type", "code"] as const,
  registers: [registry],
});

// ============ Health Check Metrics ============

/**
 * Health check status gauge
 */
export const healthCheckStatus = new Gauge({
  name: "surf_health_check_status",
  help: "Health check status (0=unhealthy, 1=degraded, 2=healthy)",
  labelNames: ["name"] as const,
  registers: [registry],
});

/**
 * Health check duration histogram
 */
export const healthCheckDuration = new Histogram({
  name: "surf_health_check_duration_seconds",
  help: "Health check duration in seconds",
  labelNames: ["name"] as const,
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
  registers: [registry],
});

// ============ Utility Functions ============

/**
 * Get all metrics as Prometheus text format
 */
export async function getMetrics(): Promise<string> {
  return registry.metrics();
}

/**
 * Get metrics content type
 */
export function getMetricsContentType(): string {
  return registry.contentType;
}

/**
 * Reset all metrics
 */
export function resetMetrics(): void {
  registry.resetMetrics();
}

/**
 * Record HTTP request metrics
 */
export function recordHttpRequest(
  method: string,
  path: string,
  status: number,
  durationSeconds: number,
  requestSizeBytes?: number,
  responseSizeBytes?: number
): void {
  const labels = { method, path, status: status.toString() };

  httpRequestsTotal.inc(labels);
  httpRequestDuration.observe(labels, durationSeconds);

  if (requestSizeBytes !== undefined) {
    httpRequestSize.observe({ method, path }, requestSizeBytes);
  }

  if (responseSizeBytes !== undefined) {
    httpResponseSize.observe({ method, path }, responseSizeBytes);
  }
}

/**
 * Record database query metrics
 */
export function recordDbQuery(
  operation: string,
  table: string,
  durationSeconds: number,
  success: boolean
): void {
  dbQueriesTotal.inc({
    operation,
    table,
    status: success ? "success" : "error",
  });
  dbQueryDuration.observe({ operation, table }, durationSeconds);
}

/**
 * Record cache operation
 */
export function recordCacheOperation(
  operation: "get" | "set" | "del",
  hit: boolean
): void {
  cacheOperations.inc({
    operation,
    result: hit ? "hit" : "miss",
  });
}

/**
 * Record job metrics
 */
export function recordJob(
  name: string,
  status: "completed" | "failed",
  durationSeconds: number
): void {
  jobsProcessed.inc({ name, status });
  jobDuration.observe({ name }, durationSeconds);
}

// Re-export prom-client types for custom metrics
export {
  Counter,
  Histogram,
  Gauge,
  Summary,
  Registry,
} from "prom-client";
