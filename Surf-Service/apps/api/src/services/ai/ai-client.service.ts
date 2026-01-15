/**
 * AI Client Service
 * Communicates with Shonen-AI service via NATS for AI processing
 *
 * This service does NOT do AI processing directly - it sends requests
 * to Shonen-AI and handles responses via NATS event-driven messaging.
 *
 * Service Boundary:
 * - Shonen-Service: Orchestration, API, data storage
 * - Shonen-AI: AI processing, transcription, summarization
 *
 * NATS Subjects (from SERVICE_BOUNDARIES.md):
 * - surf.ai.transcript.requested - Request transcript generation
 * - surf.ai.transcript.ready - Transcript completed (from Shonen-AI)
 * - surf.ai.notes.requested - Request notes generation
 * - surf.ai.notes.generated - Notes completed (from Shonen-AI)
 * - surf.ai.processing.failed - AI processing failed (from Shonen-AI)
 */

import { FullService, ServiceError, SUBJECTS } from "../base.service";

// ============ Types ============

export interface TranscriptRequest {
  recordingId: string;
  callId: string;
  userId: string;
  audioUrl: string;
  language?: string;
  speakerDiarization?: boolean;
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
  speaker?: string;
  confidence?: number;
}

export interface TranscriptResult {
  recordingId: string;
  callId: string;
  segments: TranscriptSegment[];
  fullText: string;
  language: string;
  duration: number;
  wordCount: number;
}

export interface NotesRequest {
  userId: string;
  callId?: string;
  recordingId?: string;
  transcript: string;
  participants?: string[];
  meetingTitle?: string;
  customPrompt?: string;
}

export interface GeneratedNotes {
  title: string;
  summary: string;
  keyPoints: string[];
  actionItems: Array<{
    task: string;
    assignee?: string;
    priority: "high" | "medium" | "low";
  }>;
  decisions: string[];
  nextSteps: string[];
  topics?: Array<{
    name: string;
    duration: number;
    summary: string;
  }>;
  highlights?: Array<{
    type: "decision" | "announcement" | "action" | "insight" | "question";
    title: string;
    description: string;
    importance: "high" | "medium" | "low";
  }>;
  sentiment: "positive" | "neutral" | "negative";
}

export interface AIJobStatus {
  jobId: string;
  status: "pending" | "processing" | "completed" | "failed";
  progress?: number;
  result?: unknown;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ============ Service ============

/**
 * AI Client Service
 * Sends requests to Shonen-AI via NATS and tracks job status
 */
export class AIClientService extends FullService {
  private pendingJobs = new Map<string, AIJobStatus>();

  /**
   * Request transcript generation for a recording
   * Sends event to Shonen-AI which processes asynchronously
   */
  async requestTranscript(request: TranscriptRequest): Promise<string> {
    // Check feature flag
    const enabled = await this.isFeatureEnabled("call-transcription", {
      userId: request.userId,
    });
    if (!enabled) {
      throw ServiceError.forbidden("Transcription feature is not enabled");
    }

    const jobId = crypto.randomUUID();

    // Track the job locally
    this.pendingJobs.set(jobId, {
      jobId,
      status: "pending",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Publish request to NATS for Shonen-AI to pick up
    await this.events.transcriptRequested(
      {
        callId: request.callId,
        recordingId: request.recordingId,
        recordingUrl: request.audioUrl,
        language: request.language || "en",
      },
      {
        correlationId: jobId,
        userId: request.userId,
      }
    );

    // Also store job reference in cache for distributed tracking
    await this.setCache(`ai:job:${jobId}`, {
      type: "transcript",
      ...request,
      status: "pending",
      createdAt: Date.now(),
    }, 3600); // 1 hour TTL

    return jobId;
  }

  /**
   * Request notes generation from transcript
   * Sends event to Shonen-AI which processes asynchronously
   */
  async requestNotes(request: NotesRequest): Promise<string> {
    // Check feature flag
    const enabled = await this.isFeatureEnabled("ai-summarization", {
      userId: request.userId,
    });
    if (!enabled) {
      throw ServiceError.forbidden("AI summarization feature is not enabled");
    }

    const jobId = crypto.randomUUID();

    // Track the job locally
    this.pendingJobs.set(jobId, {
      jobId,
      status: "pending",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Publish request to NATS for Shonen-AI to pick up
    await this.events.notesRequested(
      {
        callId: request.callId || "",
        userId: request.userId,
        transcript: request.transcript,
      },
      {
        correlationId: jobId,
        userId: request.userId,
      }
    );

    // Store job reference in cache
    await this.setCache(`ai:job:${jobId}`, {
      type: "notes",
      userId: request.userId,
      callId: request.callId,
      recordingId: request.recordingId,
      status: "pending",
      createdAt: Date.now(),
    }, 3600);

    return jobId;
  }

  /**
   * Get the status of an AI job
   */
  async getJobStatus(jobId: string): Promise<AIJobStatus | null> {
    // Check local cache first
    const local = this.pendingJobs.get(jobId);
    if (local) {
      return local;
    }

    // Check distributed cache
    const cached = await this.getFromCache<AIJobStatus>(`ai:job:${jobId}`);
    return cached;
  }

  /**
   * Handle transcript ready event (called by event subscriber)
   */
  async handleTranscriptReady(
    jobId: string,
    result: TranscriptResult
  ): Promise<void> {
    const job = this.pendingJobs.get(jobId);
    if (job) {
      job.status = "completed";
      job.result = result;
      job.updatedAt = new Date();
    }

    // Update cache
    await this.setCache(`ai:job:${jobId}`, {
      status: "completed",
      result,
      updatedAt: Date.now(),
    }, 3600);

    // Emit internal event for other services
    await this.emit(SUBJECTS.TRANSCRIPT_READY, {
      jobId,
      recordingId: result.recordingId,
      callId: result.callId,
    });
  }

  /**
   * Handle notes generated event (called by event subscriber)
   */
  async handleNotesGenerated(
    jobId: string,
    notes: GeneratedNotes
  ): Promise<void> {
    const job = this.pendingJobs.get(jobId);
    if (job) {
      job.status = "completed";
      job.result = notes;
      job.updatedAt = new Date();
    }

    // Update cache
    await this.setCache(`ai:job:${jobId}`, {
      status: "completed",
      result: notes,
      updatedAt: Date.now(),
    }, 3600);

    // Emit internal event
    await this.emit(SUBJECTS.NOTES_GENERATED, {
      jobId,
      notes,
    });
  }

  /**
   * Handle AI processing failure (called by event subscriber)
   */
  async handleProcessingFailed(
    jobId: string,
    error: string
  ): Promise<void> {
    const job = this.pendingJobs.get(jobId);
    if (job) {
      job.status = "failed";
      job.error = error;
      job.updatedAt = new Date();
    }

    // Update cache
    await this.setCache(`ai:job:${jobId}`, {
      status: "failed",
      error,
      updatedAt: Date.now(),
    }, 3600);
  }

  /**
   * Cancel a pending AI job
   */
  async cancelJob(jobId: string): Promise<boolean> {
    const job = this.pendingJobs.get(jobId);
    if (job && job.status === "pending") {
      this.pendingJobs.delete(jobId);
      await this.invalidate(`ai:job:${jobId}`);
      return true;
    }
    return false;
  }

  /**
   * Clean up completed/failed jobs older than specified age
   * Uses safe iteration pattern to avoid concurrent modification issues
   */
  async cleanupOldJobs(maxAgeMs = 3600000): Promise<number> {
    const now = Date.now();
    let cleaned = 0;

    // Collect IDs to delete first to avoid concurrent modification during iteration
    const jobsToDelete: string[] = [];
    for (const [jobId, job] of this.pendingJobs.entries()) {
      if (
        (job.status === "completed" || job.status === "failed") &&
        now - job.createdAt.getTime() > maxAgeMs
      ) {
        jobsToDelete.push(jobId);
      }
    }

    // Delete collected jobs after iteration
    for (const jobId of jobsToDelete) {
      this.pendingJobs.delete(jobId);
      cleaned++;
    }

    return cleaned;
  }

  /**
   * Get count of pending jobs (for monitoring)
   */
  getPendingJobsCount(): number {
    return this.pendingJobs.size;
  }
}

// Singleton instance
let aiClientInstance: AIClientService | null = null;

/**
 * Get the AI client service singleton
 */
export function getAIClientService(): AIClientService {
  if (!aiClientInstance) {
    aiClientInstance = new AIClientService();
  }
  return aiClientInstance;
}

// Export singleton
export const aiClient = getAIClientService();
