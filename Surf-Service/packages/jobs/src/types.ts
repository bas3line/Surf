/**
 * Job Queue Types
 */

/**
 * Job status
 */
export type JobStatus =
  | "pending"
  | "active"
  | "completed"
  | "failed"
  | "delayed"
  | "cancelled";

/**
 * Job priority levels
 */
export enum JobPriority {
  LOW = 1,
  NORMAL = 5,
  HIGH = 10,
  CRITICAL = 20,
}

/**
 * Job definition
 */
export interface Job<T = unknown> {
  /** Unique job ID */
  id: string;
  /** Job type/name */
  name: string;
  /** Job payload data */
  data: T;
  /** Current status */
  status: JobStatus;
  /** Priority (higher = more urgent) */
  priority: number;
  /** Number of attempts made */
  attempts: number;
  /** Maximum attempts allowed */
  maxAttempts: number;
  /** When the job was created */
  createdAt: Date;
  /** When the job should run (for delayed jobs) */
  scheduledFor?: Date;
  /** When the job started processing */
  startedAt?: Date;
  /** When the job completed or failed */
  finishedAt?: Date;
  /** Error message if failed */
  error?: string;
  /** Error stack trace */
  stack?: string;
  /** Progress (0-100) */
  progress?: number;
  /** Custom result data */
  result?: unknown;
  /** Parent job ID for job chains */
  parentId?: string;
  /** Correlation ID for tracing */
  correlationId?: string;
}

/**
 * Options for enqueuing a job
 */
export interface JobOptions {
  /** Job priority */
  priority?: JobPriority | number;
  /** Maximum attempts */
  maxAttempts?: number;
  /** Delay before first attempt (ms) */
  delay?: number;
  /** Schedule for a specific time */
  scheduledFor?: Date;
  /** Correlation ID for tracing */
  correlationId?: string;
  /** Parent job ID */
  parentId?: string;
  /** Job timeout (ms) */
  timeout?: number;
  /** Remove job after completion */
  removeOnComplete?: boolean;
  /** Remove job after failure */
  removeOnFail?: boolean;
}

/**
 * Job handler function
 */
export type JobHandlerFn<T> = (job: Job<T>) => Promise<void>;

/**
 * Job handler configuration
 */
export interface JobHandler<T = unknown> {
  /** Handler name (must match job name) */
  name: string;
  /** Number of concurrent jobs to process */
  concurrency: number;
  /** Handler function */
  handle: JobHandlerFn<T>;
  /** Called when job fails */
  onFailed?: (job: Job<T>, error: Error) => Promise<void>;
  /** Called when job completes */
  onCompleted?: (job: Job<T>) => Promise<void>;
  /** Called on each retry */
  onRetry?: (job: Job<T>, error: Error, attempt: number) => Promise<void>;
  /** Timeout for this handler (ms) */
  timeout?: number;
  /** Backoff strategy */
  backoff?: BackoffConfig;
}

/**
 * Backoff configuration
 */
export interface BackoffConfig {
  /** Backoff type */
  type: "fixed" | "exponential";
  /** Initial delay (ms) */
  delay: number;
  /** Maximum delay (ms) */
  maxDelay?: number;
  /** Multiplier for exponential backoff */
  multiplier?: number;
}

/**
 * Job queue statistics
 */
export interface QueueStats {
  /** Queue name */
  name: string;
  /** Number of pending jobs */
  pending: number;
  /** Number of active jobs */
  active: number;
  /** Number of completed jobs */
  completed: number;
  /** Number of failed jobs */
  failed: number;
  /** Number of delayed jobs */
  delayed: number;
  /** Total jobs processed */
  totalProcessed: number;
  /** Average processing time (ms) */
  avgProcessingTime: number;
}

/**
 * Queue events
 */
export type QueueEvent =
  | "job:added"
  | "job:started"
  | "job:completed"
  | "job:failed"
  | "job:progress"
  | "job:retrying"
  | "job:cancelled"
  | "queue:drained"
  | "queue:error";

/**
 * Queue event handler
 */
export type QueueEventHandler<T = unknown> = (
  event: QueueEvent,
  job?: Job<T>,
  data?: unknown
) => void;

// ============ Common Job Types ============

/**
 * Email job payload
 */
export interface SendEmailJob {
  to: string | string[];
  subject: string;
  template: string;
  data: Record<string, unknown>;
  attachments?: Array<{
    filename: string;
    content: string | Buffer;
    contentType?: string;
  }>;
}

/**
 * Recording processing job
 */
export interface ProcessRecordingJob {
  recordingId: string;
  callId: string;
  format: "mp4" | "webm" | "mp3";
  quality?: "low" | "medium" | "high";
  storageKey: string;
}

/**
 * Transcription job
 */
export interface TranscribeCallJob {
  callId: string;
  recordingId: string;
  recordingUrl: string;
  language?: string;
  speakerDiarization?: boolean;
}

/**
 * Notes generation job
 */
export interface GenerateNotesJob {
  callId: string;
  transcriptId: string;
  userId: string;
  format?: "summary" | "detailed" | "action_items";
}

/**
 * Session cleanup job
 */
export interface CleanupSessionsJob {
  olderThan: Date;
  dryRun?: boolean;
}

/**
 * Recording cleanup job
 */
export interface CleanupRecordingsJob {
  olderThan: Date;
  status?: "expired" | "failed";
  dryRun?: boolean;
}

/**
 * Analytics aggregation job
 */
export interface AggregateAnalyticsJob {
  date: string;
  type: "hourly" | "daily" | "weekly" | "monthly";
  metrics?: string[];
}

/**
 * Notification job
 */
export interface SendNotificationJob {
  userId: string;
  type: "push" | "email" | "sms" | "in_app";
  title: string;
  body: string;
  data?: Record<string, unknown>;
  priority?: "low" | "normal" | "high";
}

/**
 * Webhook delivery job
 */
export interface DeliverWebhookJob {
  webhookId: string;
  url: string;
  event: string;
  payload: unknown;
  secret?: string;
  retryCount?: number;
}

/**
 * Cache warming job
 */
export interface WarmCacheJob {
  cacheKey: string;
  ttl?: number;
  fetchFn?: string;
  params?: Record<string, unknown>;
}

/**
 * Report generation job
 */
export interface GenerateReportJob {
  reportType: string;
  userId: string;
  dateRange: {
    start: Date;
    end: Date;
  };
  format?: "pdf" | "csv" | "xlsx";
  filters?: Record<string, unknown>;
}
