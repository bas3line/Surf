/**
 * Job Scheduler
 * For cron-like recurring jobs
 */

import type { JobQueue } from "./queue";
import type { JobOptions } from "./types";

/**
 * Cron expression parser (simplified)
 * Supports: minute hour dayOfMonth month dayOfWeek
 */
interface ParsedCron {
  minutes: number[];
  hours: number[];
  daysOfMonth: number[];
  months: number[];
  daysOfWeek: number[];
}

/**
 * Parse a cron field
 */
function parseCronField(
  field: string,
  min: number,
  max: number
): number[] {
  const values: number[] = [];

  // Handle wildcard
  if (field === "*") {
    for (let i = min; i <= max; i++) {
      values.push(i);
    }
    return values;
  }

  // Handle step values (e.g., */5)
  if (field.startsWith("*/")) {
    const step = parseInt(field.slice(2), 10);
    for (let i = min; i <= max; i += step) {
      values.push(i);
    }
    return values;
  }

  // Handle ranges (e.g., 1-5)
  if (field.includes("-")) {
    const rangeParts = field.split("-").map((n) => parseInt(n, 10));
    const start = rangeParts[0] ?? min;
    const end = rangeParts[1] ?? max;
    for (let i = start; i <= end && i <= max; i++) {
      values.push(i);
    }
    return values;
  }

  // Handle lists (e.g., 1,3,5)
  if (field.includes(",")) {
    const parts = field.split(",");
    for (const part of parts) {
      const num = parseInt(part, 10);
      if (num >= min && num <= max) {
        values.push(num);
      }
    }
    return values;
  }

  // Single value
  const num = parseInt(field, 10);
  if (num >= min && num <= max) {
    values.push(num);
  }

  return values;
}

/**
 * Parse a cron expression
 */
function parseCron(expression: string): ParsedCron {
  const parts = expression.trim().split(/\s+/);

  if (parts.length !== 5) {
    throw new Error(
      `Invalid cron expression: ${expression}. Expected 5 fields (minute hour dayOfMonth month dayOfWeek)`
    );
  }

  return {
    minutes: parseCronField(parts[0] ?? "*", 0, 59),
    hours: parseCronField(parts[1] ?? "*", 0, 23),
    daysOfMonth: parseCronField(parts[2] ?? "*", 1, 31),
    months: parseCronField(parts[3] ?? "*", 1, 12),
    daysOfWeek: parseCronField(parts[4] ?? "*", 0, 6),
  };
}

/**
 * Get next run time for a cron expression
 */
function getNextRunTime(cron: ParsedCron, from: Date = new Date()): Date {
  const next = new Date(from);
  next.setSeconds(0);
  next.setMilliseconds(0);

  // Start from next minute
  next.setMinutes(next.getMinutes() + 1);

  // Max iterations to prevent infinite loop
  const maxIterations = 366 * 24 * 60; // 1 year of minutes
  let iterations = 0;

  while (iterations < maxIterations) {
    iterations++;

    const month = next.getMonth() + 1;
    const dayOfMonth = next.getDate();
    const dayOfWeek = next.getDay();
    const hour = next.getHours();
    const minute = next.getMinutes();

    // Check month
    if (!cron.months.includes(month)) {
      next.setMonth(next.getMonth() + 1);
      next.setDate(1);
      next.setHours(0);
      next.setMinutes(0);
      continue;
    }

    // Check day of month OR day of week
    const dayOfMonthMatch = cron.daysOfMonth.includes(dayOfMonth);
    const dayOfWeekMatch = cron.daysOfWeek.includes(dayOfWeek);

    if (!dayOfMonthMatch && !dayOfWeekMatch) {
      next.setDate(next.getDate() + 1);
      next.setHours(0);
      next.setMinutes(0);
      continue;
    }

    // Check hour
    if (!cron.hours.includes(hour)) {
      next.setHours(next.getHours() + 1);
      next.setMinutes(0);
      continue;
    }

    // Check minute
    if (!cron.minutes.includes(minute)) {
      next.setMinutes(next.getMinutes() + 1);
      continue;
    }

    // All fields match
    return next;
  }

  throw new Error("Could not find next run time within reasonable bounds");
}

/**
 * Scheduled job definition
 */
interface ScheduledJob<T = unknown> {
  id: string;
  name: string;
  cron: string;
  data: T | (() => T);
  options?: JobOptions;
  enabled: boolean;
  lastRun?: Date;
  nextRun?: Date;
  runCount: number;
}

/**
 * Job Scheduler class
 */
export class JobScheduler {
  private scheduledJobs = new Map<string, ScheduledJob>();
  private parsedCrons = new Map<string, ParsedCron>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private isRunning = false;

  constructor(private queue: JobQueue) {}

  /**
   * Add a scheduled job
   */
  addJob<T>(
    id: string,
    jobName: string,
    cron: string,
    data: T | (() => T),
    options?: JobOptions
  ): void {
    // Parse and validate cron expression
    const parsed = parseCron(cron);
    this.parsedCrons.set(id, parsed);

    const job: ScheduledJob<T> = {
      id,
      name: jobName,
      cron,
      data,
      options,
      enabled: true,
      runCount: 0,
    };

    this.scheduledJobs.set(id, job as ScheduledJob);

    // Schedule if running
    if (this.isRunning) {
      this.scheduleJob(id);
    }
  }

  /**
   * Remove a scheduled job
   */
  removeJob(id: string): void {
    this.scheduledJobs.delete(id);
    this.parsedCrons.delete(id);

    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }

  /**
   * Enable a scheduled job
   */
  enableJob(id: string): void {
    const job = this.scheduledJobs.get(id);
    if (job) {
      job.enabled = true;
      if (this.isRunning) {
        this.scheduleJob(id);
      }
    }
  }

  /**
   * Disable a scheduled job
   */
  disableJob(id: string): void {
    const job = this.scheduledJobs.get(id);
    if (job) {
      job.enabled = false;
      const timer = this.timers.get(id);
      if (timer) {
        clearTimeout(timer);
        this.timers.delete(id);
      }
    }
  }

  /**
   * Get a scheduled job
   */
  getJob(id: string): ScheduledJob | undefined {
    return this.scheduledJobs.get(id);
  }

  /**
   * Get all scheduled jobs
   */
  getAllJobs(): ScheduledJob[] {
    return Array.from(this.scheduledJobs.values());
  }

  /**
   * Start the scheduler
   */
  start(): void {
    if (this.isRunning) return;

    this.isRunning = true;

    // Schedule all enabled jobs
    for (const [id, job] of this.scheduledJobs) {
      if (job.enabled) {
        this.scheduleJob(id);
      }
    }
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    this.isRunning = false;

    // Clear all timers
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  /**
   * Schedule a job's next run
   */
  private scheduleJob(id: string): void {
    const job = this.scheduledJobs.get(id);
    const cron = this.parsedCrons.get(id);

    if (!job || !cron || !job.enabled) return;

    // Calculate next run time
    const nextRun = getNextRunTime(cron);
    job.nextRun = nextRun;

    const delay = nextRun.getTime() - Date.now();

    // Clear existing timer
    const existingTimer = this.timers.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    // Schedule next run
    const timer = setTimeout(async () => {
      await this.runJob(id);
    }, delay);

    this.timers.set(id, timer);
  }

  /**
   * Run a scheduled job
   */
  private async runJob(id: string): Promise<void> {
    const job = this.scheduledJobs.get(id);
    if (!job || !job.enabled) return;

    try {
      // Get job data
      const data =
        typeof job.data === "function" ? (job.data as () => unknown)() : job.data;

      // Enqueue the job
      await this.queue.enqueue(job.name, data, {
        ...job.options,
        correlationId: `scheduled:${id}:${Date.now()}`,
      });

      job.lastRun = new Date();
      job.runCount++;
    } catch (error) {
      console.error(`Failed to enqueue scheduled job ${id}:`, error);
    }

    // Schedule next run
    if (this.isRunning && job.enabled) {
      this.scheduleJob(id);
    }
  }

  /**
   * Manually trigger a scheduled job
   */
  async triggerJob(id: string): Promise<string | null> {
    const job = this.scheduledJobs.get(id);
    if (!job) return null;

    // Get job data
    const data =
      typeof job.data === "function" ? (job.data as () => unknown)() : job.data;

    // Enqueue the job
    const jobId = await this.queue.enqueue(job.name, data, {
      ...job.options,
      correlationId: `manual:${id}:${Date.now()}`,
    });

    return jobId;
  }
}

// ============ Common Cron Expressions ============

export const CRON = {
  /** Every minute */
  EVERY_MINUTE: "* * * * *",
  /** Every 5 minutes */
  EVERY_5_MINUTES: "*/5 * * * *",
  /** Every 15 minutes */
  EVERY_15_MINUTES: "*/15 * * * *",
  /** Every 30 minutes */
  EVERY_30_MINUTES: "*/30 * * * *",
  /** Every hour */
  EVERY_HOUR: "0 * * * *",
  /** Every 6 hours */
  EVERY_6_HOURS: "0 */6 * * *",
  /** Every 12 hours */
  EVERY_12_HOURS: "0 */12 * * *",
  /** Every day at midnight */
  DAILY_MIDNIGHT: "0 0 * * *",
  /** Every day at noon */
  DAILY_NOON: "0 12 * * *",
  /** Every Sunday at midnight */
  WEEKLY_SUNDAY: "0 0 * * 0",
  /** Every Monday at midnight */
  WEEKLY_MONDAY: "0 0 * * 1",
  /** First day of every month */
  MONTHLY: "0 0 1 * *",
} as const;

/**
 * Create a job scheduler
 */
export function createJobScheduler(queue: JobQueue): JobScheduler {
  return new JobScheduler(queue);
}
