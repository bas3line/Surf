/**
 * @surf/jobs - Background Job Queue
 *
 * A lightweight job queue implementation for background task processing.
 * Features:
 * - Priority-based job processing
 * - Delayed/scheduled jobs
 * - Automatic retries with exponential backoff
 * - Job progress tracking
 * - Recurring jobs with cron expressions
 * - Queue statistics and monitoring
 */

// Types
export type {
  Job,
  JobStatus,
  JobOptions,
  JobHandler,
  JobHandlerFn,
  QueueStats,
  QueueEvent,
  QueueEventHandler,
  BackoffConfig,
  // Common job types
  SendEmailJob,
  ProcessRecordingJob,
  TranscribeCallJob,
  GenerateNotesJob,
  CleanupSessionsJob,
  CleanupRecordingsJob,
  AggregateAnalyticsJob,
  SendNotificationJob,
  DeliverWebhookJob,
  WarmCacheJob,
  GenerateReportJob,
} from "./types";

export { JobPriority } from "./types";

// Queue
export { JobQueue, createJobQueue } from "./queue";

// Scheduler
export { JobScheduler, createJobScheduler, CRON } from "./scheduler";
