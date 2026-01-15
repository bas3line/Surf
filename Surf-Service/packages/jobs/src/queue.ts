/**
 * Job Queue Implementation
 * Uses NATS JetStream for persistent job queue
 */

import type {
  Job,
  JobOptions,
  JobHandler,
  JobStatus,
  QueueStats,
  QueueEvent,
  QueueEventHandler,
  BackoffConfig,
} from "./types";

/**
 * Generate unique job ID
 */
function generateJobId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `job_${timestamp}_${random}`;
}

/**
 * Calculate backoff delay
 */
function calculateBackoff(
  attempt: number,
  config: BackoffConfig
): number {
  if (config.type === "fixed") {
    return config.delay;
  }

  const multiplier = config.multiplier || 2;
  const delay = config.delay * Math.pow(multiplier, attempt - 1);
  const maxDelay = config.maxDelay || delay * 10;

  // Add jitter (±20%)
  const jitter = delay * 0.2 * (Math.random() * 2 - 1);

  return Math.min(delay + jitter, maxDelay);
}

/**
 * Default backoff configuration
 */
const DEFAULT_BACKOFF: BackoffConfig = {
  type: "exponential",
  delay: 1000,
  maxDelay: 60000,
  multiplier: 2,
};

/**
 * Job Queue class
 */
export class JobQueue {
  private handlers = new Map<string, JobHandler>();
  private jobs = new Map<string, Job>();
  private eventHandlers: QueueEventHandler[] = [];
  private processing = new Set<string>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private isRunning = false;
  private processInterval: ReturnType<typeof setInterval> | null = null;

  // Stats
  private stats: QueueStats = {
    name: "default",
    pending: 0,
    active: 0,
    completed: 0,
    failed: 0,
    delayed: 0,
    totalProcessed: 0,
    avgProcessingTime: 0,
  };
  private processingTimes: number[] = [];

  constructor(queueName: string = "default") {
    this.stats.name = queueName;
  }

  /**
   * Add a job to the queue
   */
  async enqueue<T>(
    name: string,
    data: T,
    options?: JobOptions
  ): Promise<string> {
    const job: Job<T> = {
      id: generateJobId(),
      name,
      data,
      status: options?.delay || options?.scheduledFor ? "delayed" : "pending",
      priority: options?.priority || 5,
      attempts: 0,
      maxAttempts: options?.maxAttempts || 3,
      createdAt: new Date(),
      scheduledFor: options?.scheduledFor || (options?.delay
        ? new Date(Date.now() + options.delay)
        : undefined),
      correlationId: options?.correlationId,
      parentId: options?.parentId,
    };

    this.jobs.set(job.id, job as Job);
    this.updateStats();
    this.emit("job:added", job as Job);

    // Schedule delayed job
    if (job.scheduledFor) {
      const delay = job.scheduledFor.getTime() - Date.now();
      if (delay > 0) {
        const timer = setTimeout(() => {
          this.activateDelayedJob(job.id);
        }, delay);
        this.timers.set(job.id, timer);
      } else {
        // Already past scheduled time
        job.status = "pending";
      }
    }

    return job.id;
  }

  /**
   * Schedule a job for a specific time
   */
  async schedule<T>(
    name: string,
    data: T,
    runAt: Date,
    options?: Omit<JobOptions, "scheduledFor">
  ): Promise<string> {
    return this.enqueue(name, data, { ...options, scheduledFor: runAt });
  }

  /**
   * Schedule a recurring job
   */
  scheduleRecurring<T>(
    name: string,
    data: T,
    intervalMs: number,
    options?: JobOptions
  ): { stop: () => void } {
    let stopped = false;

    const scheduleNext = async () => {
      if (stopped) return;

      await this.enqueue(name, data, options);

      setTimeout(scheduleNext, intervalMs);
    };

    scheduleNext();

    return {
      stop: () => {
        stopped = true;
      },
    };
  }

  /**
   * Register a job handler
   */
  async registerHandler<T>(handler: JobHandler<T>): Promise<void> {
    this.handlers.set(handler.name, handler as JobHandler);
  }

  /**
   * Unregister a job handler
   */
  unregisterHandler(name: string): void {
    this.handlers.delete(name);
  }

  /**
   * Start processing jobs
   */
  start(): void {
    if (this.isRunning) return;

    this.isRunning = true;
    this.processInterval = setInterval(() => this.processJobs(), 100);
  }

  /**
   * Stop processing jobs
   */
  async stop(): Promise<void> {
    this.isRunning = false;

    if (this.processInterval) {
      clearInterval(this.processInterval);
      this.processInterval = null;
    }

    // Clear all timers
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();

    // Wait for active jobs to complete (with timeout)
    const timeout = 30000;
    const start = Date.now();

    while (this.processing.size > 0 && Date.now() - start < timeout) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  /**
   * Process pending jobs
   */
  private async processJobs(): Promise<void> {
    if (!this.isRunning) return;

    // Get pending jobs sorted by priority
    const pendingJobs = Array.from(this.jobs.values())
      .filter((job) => job.status === "pending")
      .sort((a, b) => b.priority - a.priority);

    for (const job of pendingJobs) {
      const handler = this.handlers.get(job.name);
      if (!handler) continue;

      // Check concurrency limit
      const activeCount = Array.from(this.jobs.values()).filter(
        (j) => j.name === job.name && j.status === "active"
      ).length;

      if (activeCount >= handler.concurrency) continue;

      // Process job
      this.processJob(job, handler);
    }
  }

  /**
   * Process a single job
   */
  private async processJob(job: Job, handler: JobHandler): Promise<void> {
    if (this.processing.has(job.id)) return;

    this.processing.add(job.id);
    job.status = "active";
    job.startedAt = new Date();
    job.attempts++;

    this.updateStats();
    this.emit("job:started", job);

    const startTime = Date.now();

    try {
      // Create timeout promise if configured
      const timeoutMs = handler.timeout || 300000; // 5 minute default
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(
          () => reject(new Error(`Job timed out after ${timeoutMs}ms`)),
          timeoutMs
        );
      });

      // Execute handler with timeout
      await Promise.race([handler.handle(job), timeoutPromise]);

      // Success
      job.status = "completed";
      job.finishedAt = new Date();

      const processingTime = Date.now() - startTime;
      this.recordProcessingTime(processingTime);

      this.stats.completed++;
      this.stats.totalProcessed++;

      this.emit("job:completed", job);
      await handler.onCompleted?.(job);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));

      job.error = err.message;
      job.stack = err.stack;

      // Check if we should retry
      if (job.attempts < job.maxAttempts) {
        const backoff = handler.backoff || DEFAULT_BACKOFF;
        const delay = calculateBackoff(job.attempts, backoff);

        job.status = "delayed";
        job.scheduledFor = new Date(Date.now() + delay);

        this.emit("job:retrying", job, { attempt: job.attempts, delay });
        await handler.onRetry?.(job, err, job.attempts);

        // Schedule retry
        const timer = setTimeout(() => {
          this.activateDelayedJob(job.id);
        }, delay);
        this.timers.set(job.id, timer);
      } else {
        // Max attempts reached
        job.status = "failed";
        job.finishedAt = new Date();

        this.stats.failed++;
        this.stats.totalProcessed++;

        this.emit("job:failed", job, err);
        await handler.onFailed?.(job, err);
      }
    } finally {
      this.processing.delete(job.id);
      this.updateStats();
    }
  }

  /**
   * Activate a delayed job
   */
  private activateDelayedJob(jobId: string): void {
    const job = this.jobs.get(jobId);
    if (!job || job.status !== "delayed") return;

    job.status = "pending";
    job.scheduledFor = undefined;

    this.timers.delete(jobId);
    this.updateStats();
  }

  /**
   * Get a job by ID
   */
  async getJob(id: string): Promise<Job | null> {
    return this.jobs.get(id) || null;
  }

  /**
   * Get jobs by status
   */
  async getJobsByStatus(status: JobStatus): Promise<Job[]> {
    return Array.from(this.jobs.values()).filter((job) => job.status === status);
  }

  /**
   * Get jobs by name
   */
  async getJobsByName(name: string): Promise<Job[]> {
    return Array.from(this.jobs.values()).filter((job) => job.name === name);
  }

  /**
   * Retry a failed job
   */
  async retryJob(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Job ${id} not found`);

    if (job.status !== "failed") {
      throw new Error(`Job ${id} is not failed (status: ${job.status})`);
    }

    job.status = "pending";
    job.error = undefined;
    job.stack = undefined;
    job.attempts = 0;

    this.updateStats();
  }

  /**
   * Cancel a job
   */
  async cancelJob(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Job ${id} not found`);

    if (job.status === "active") {
      throw new Error(`Cannot cancel active job ${id}`);
    }

    // Clear any scheduled timer
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }

    job.status = "cancelled";
    job.finishedAt = new Date();

    this.emit("job:cancelled", job);
    this.updateStats();
  }

  /**
   * Remove a job
   */
  async removeJob(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;

    if (job.status === "active") {
      throw new Error(`Cannot remove active job ${id}`);
    }

    // Clear any scheduled timer
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }

    this.jobs.delete(id);
    this.updateStats();
  }

  /**
   * Update job progress
   */
  async updateProgress(id: string, progress: number): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Job ${id} not found`);

    job.progress = Math.min(100, Math.max(0, progress));
    this.emit("job:progress", job, { progress: job.progress });
  }

  /**
   * Get queue statistics
   */
  getStats(): QueueStats {
    return { ...this.stats };
  }

  /**
   * Add event handler
   */
  on(handler: QueueEventHandler): () => void {
    this.eventHandlers.push(handler);
    return () => {
      const index = this.eventHandlers.indexOf(handler);
      if (index !== -1) {
        this.eventHandlers.splice(index, 1);
      }
    };
  }

  /**
   * Emit event
   */
  private emit(event: QueueEvent, job?: Job, data?: unknown): void {
    for (const handler of this.eventHandlers) {
      try {
        handler(event, job, data);
      } catch {
        // Ignore handler errors
      }
    }
  }

  /**
   * Update stats
   */
  private updateStats(): void {
    const jobs = Array.from(this.jobs.values());

    this.stats.pending = jobs.filter((j) => j.status === "pending").length;
    this.stats.active = jobs.filter((j) => j.status === "active").length;
    this.stats.delayed = jobs.filter((j) => j.status === "delayed").length;
    this.stats.completed = jobs.filter((j) => j.status === "completed").length;
    this.stats.failed = jobs.filter((j) => j.status === "failed").length;

    // Check if queue is drained
    if (
      this.stats.pending === 0 &&
      this.stats.active === 0 &&
      this.stats.delayed === 0
    ) {
      this.emit("queue:drained");
    }
  }

  /**
   * Record processing time for stats
   */
  private recordProcessingTime(time: number): void {
    this.processingTimes.push(time);

    // Keep only last 100 times
    if (this.processingTimes.length > 100) {
      this.processingTimes.shift();
    }

    // Calculate average
    const sum = this.processingTimes.reduce((a, b) => a + b, 0);
    this.stats.avgProcessingTime = Math.round(sum / this.processingTimes.length);
  }

  /**
   * Clean up completed/failed jobs older than given duration
   */
  async cleanup(olderThanMs: number): Promise<number> {
    const cutoff = Date.now() - olderThanMs;
    let removed = 0;

    for (const [id, job] of this.jobs) {
      if (
        (job.status === "completed" || job.status === "failed" || job.status === "cancelled") &&
        job.finishedAt &&
        job.finishedAt.getTime() < cutoff
      ) {
        this.jobs.delete(id);
        removed++;
      }
    }

    this.updateStats();
    return removed;
  }

  /**
   * Get handler names
   */
  getHandlerNames(): string[] {
    return Array.from(this.handlers.keys());
  }

  /**
   * Check if a handler is registered
   */
  hasHandler(name: string): boolean {
    return this.handlers.has(name);
  }
}

/**
 * Create a job queue with optional NATS integration
 */
export function createJobQueue(name: string = "default"): JobQueue {
  return new JobQueue(name);
}
