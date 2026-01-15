/**
 * NATS JetStream
 * Persistent messaging with JetStream
 */

import type {
  JetStreamManager,
  JetStreamClient,
  StreamConfig,
  ConsumerConfig,
  JsMsg,
} from "nats";
import {
  AckPolicy,
  DeliverPolicy,
  ReplayPolicy,
  RetentionPolicy,
  StorageType,
  DiscardPolicy,
} from "nats";
import { NatsClient } from "./client";
import type { SurfEvent, BaseEvent } from "./types";

/**
 * Stream configuration options
 */
export interface StreamOptions {
  /** Stream name */
  name: string;
  /** Subjects to capture */
  subjects: string[];
  /** Description */
  description?: string;
  /** Retention policy */
  retention?: "limits" | "interest" | "workqueue";
  /** Maximum age of messages in nanoseconds */
  maxAge?: number;
  /** Maximum number of messages */
  maxMsgs?: number;
  /** Maximum bytes */
  maxBytes?: number;
  /** Storage type */
  storage?: "file" | "memory";
  /** Number of replicas */
  replicas?: number;
  /** Discard policy when limits reached */
  discard?: "old" | "new";
  /** Allow direct get */
  allowDirect?: boolean;
}

/**
 * Consumer configuration options
 */
export interface ConsumerOptions {
  /** Consumer name */
  name: string;
  /** Durable name */
  durable?: string;
  /** Filter subject */
  filterSubject?: string;
  /** Deliver policy */
  deliverPolicy?: "all" | "last" | "new" | "byStartSequence" | "byStartTime";
  /** Start sequence (for byStartSequence) */
  optStartSeq?: number;
  /** Start time (for byStartTime) */
  optStartTime?: Date;
  /** Acknowledgement policy */
  ackPolicy?: "none" | "all" | "explicit";
  /** Ack wait time in nanoseconds */
  ackWait?: number;
  /** Maximum number of deliveries */
  maxDeliver?: number;
  /** Replay policy */
  replayPolicy?: "instant" | "original";
  /** Maximum ack pending */
  maxAckPending?: number;
  /** Maximum batch size for pull consumers */
  maxBatch?: number;
}

/**
 * Publish result
 */
export interface PublishResult {
  /** Sequence number */
  seq: number;
  /** Whether this was a duplicate */
  duplicate: boolean;
  /** Stream name */
  stream: string;
}

/**
 * Message handler for JetStream
 */
export type JetStreamHandler<T extends BaseEvent = BaseEvent> = (
  event: T,
  msg: JsMsg
) => Promise<void>;

/**
 * Pre-defined stream configurations
 */
export const STREAMS: Record<string, StreamOptions> = {
  CALLS: {
    name: "CALLS",
    subjects: ["surf.call.>"],
    description: "All call-related events",
    retention: "limits",
    maxAge: 7 * 24 * 60 * 60 * 1000000000, // 7 days in nanoseconds
    storage: "file",
  },
  USERS: {
    name: "USERS",
    subjects: ["surf.user.>"],
    description: "All user-related events",
    retention: "limits",
    maxAge: 30 * 24 * 60 * 60 * 1000000000, // 30 days
    storage: "file",
  },
  NOTIFICATIONS: {
    name: "NOTIFICATIONS",
    subjects: ["surf.notification.>"],
    description: "All notification events",
    retention: "limits",
    maxAge: 30 * 24 * 60 * 60 * 1000000000, // 30 days
    storage: "file",
  },
  RECORDINGS: {
    name: "RECORDINGS",
    subjects: ["surf.recording.>"],
    description: "Recording lifecycle events",
    retention: "limits",
    maxAge: 90 * 24 * 60 * 60 * 1000000000, // 90 days
    storage: "file",
  },
  AI_EVENTS: {
    name: "AI_EVENTS",
    subjects: ["surf.ai.>"],
    description: "AI processing events",
    retention: "workqueue",
    storage: "file",
  },
  SCHEDULE: {
    name: "SCHEDULE",
    subjects: ["surf.schedule.>"],
    description: "Schedule and meeting events",
    retention: "limits",
    maxAge: 30 * 24 * 60 * 60 * 1000000000, // 30 days
    storage: "file",
  },
  CACHE: {
    name: "CACHE",
    subjects: ["surf.cache.>"],
    description: "Cache invalidation events",
    retention: "limits",
    maxAge: 60 * 1000000000, // 1 minute
    maxMsgs: 10000,
    storage: "memory",
  },
  WEBSOCKET: {
    name: "WEBSOCKET",
    subjects: ["surf.ws.>"],
    description: "WebSocket broadcast events",
    retention: "limits",
    maxAge: 60 * 1000000000, // 1 minute
    maxMsgs: 10000,
    storage: "memory",
  },
};

/**
 * JetStream service for persistent messaging
 */
export class JetStreamService {
  private jsm: JetStreamManager | null = null;
  private js: JetStreamClient | null = null;
  private readonly source: string;

  constructor(
    private client: NatsClient,
    source = "shonen-service"
  ) {
    this.source = source;
  }

  /**
   * Initialize JetStream
   */
  private async ensureInitialized(): Promise<void> {
    if (!this.jsm || !this.js) {
      this.jsm = this.client.getJetStreamManager();
      this.js = this.client.getJetStream();
    }
  }

  /**
   * Create or update a stream
   */
  async createStream(options: StreamOptions): Promise<void> {
    await this.ensureInitialized();

    const config: Partial<StreamConfig> = {
      name: options.name,
      subjects: options.subjects,
      description: options.description,
      retention: this.mapRetention(options.retention),
      max_age: options.maxAge,
      max_msgs: options.maxMsgs,
      max_bytes: options.maxBytes,
      storage: options.storage === "memory" ? StorageType.Memory : StorageType.File,
      num_replicas: options.replicas ?? 1,
      discard: options.discard === "new" ? DiscardPolicy.New : DiscardPolicy.Old,
      allow_direct: options.allowDirect ?? true,
    };

    try {
      // Try to add stream
      await this.jsm!.streams.add(config as StreamConfig);
    } catch (err) {
      const error = err as Error;
      // If stream exists, update it
      if (error.message.includes("already in use")) {
        await this.jsm!.streams.update(options.name, config as StreamConfig);
      } else {
        throw err;
      }
    }
  }

  /**
   * Map retention string to enum
   */
  private mapRetention(retention?: string): RetentionPolicy {
    switch (retention) {
      case "interest":
        return RetentionPolicy.Interest;
      case "workqueue":
        return RetentionPolicy.Workqueue;
      default:
        return RetentionPolicy.Limits;
    }
  }

  /**
   * Delete a stream
   */
  async deleteStream(name: string): Promise<void> {
    await this.ensureInitialized();
    await this.jsm!.streams.delete(name);
  }

  /**
   * Get stream info
   */
  async getStreamInfo(name: string): Promise<{
    messages: number;
    bytes: number;
    firstSeq: number;
    lastSeq: number;
  } | null> {
    await this.ensureInitialized();

    try {
      const info = await this.jsm!.streams.info(name);
      return {
        messages: info.state.messages,
        bytes: info.state.bytes,
        firstSeq: info.state.first_seq,
        lastSeq: info.state.last_seq,
      };
    } catch {
      return null;
    }
  }

  /**
   * Publish a persistent message
   */
  async publish<T extends SurfEvent>(
    subject: string,
    event: Omit<T, "id" | "timestamp" | "source">,
    options?: { msgId?: string }
  ): Promise<PublishResult> {
    await this.ensureInitialized();

    const fullEvent = {
      id: options?.msgId || crypto.randomUUID(),
      timestamp: Date.now(),
      source: this.source,
      ...event,
    } as T;

    const data = this.client.codec.encode(JSON.stringify(fullEvent));

    const ack = await this.js!.publish(subject, data, {
      msgID: fullEvent.id,
    });

    return {
      seq: ack.seq,
      duplicate: ack.duplicate,
      stream: ack.stream,
    };
  }

  /**
   * Create a durable consumer
   */
  async createConsumer(
    stream: string,
    options: ConsumerOptions
  ): Promise<void> {
    await this.ensureInitialized();

    const config: Partial<ConsumerConfig> = {
      durable_name: options.durable || options.name,
      filter_subject: options.filterSubject,
      deliver_policy: this.mapDeliverPolicy(options.deliverPolicy),
      opt_start_seq: options.optStartSeq,
      opt_start_time: options.optStartTime?.toISOString(),
      ack_policy: this.mapAckPolicy(options.ackPolicy),
      ack_wait: options.ackWait,
      max_deliver: options.maxDeliver ?? 3,
      replay_policy: options.replayPolicy === "original"
        ? ReplayPolicy.Original
        : ReplayPolicy.Instant,
      max_ack_pending: options.maxAckPending ?? 1000,
    };

    await this.jsm!.consumers.add(stream, config as ConsumerConfig);
  }

  /**
   * Map deliver policy string to enum
   */
  private mapDeliverPolicy(policy?: string): DeliverPolicy {
    switch (policy) {
      case "last":
        return DeliverPolicy.Last;
      case "new":
        return DeliverPolicy.New;
      case "byStartSequence":
        return DeliverPolicy.StartSequence;
      case "byStartTime":
        return DeliverPolicy.StartTime;
      default:
        return DeliverPolicy.All;
    }
  }

  /**
   * Map ack policy string to enum
   */
  private mapAckPolicy(policy?: string): AckPolicy {
    switch (policy) {
      case "none":
        return AckPolicy.None;
      case "all":
        return AckPolicy.All;
      default:
        return AckPolicy.Explicit;
    }
  }

  /**
   * Delete a consumer
   */
  async deleteConsumer(stream: string, consumer: string): Promise<void> {
    await this.ensureInitialized();
    await this.jsm!.consumers.delete(stream, consumer);
  }

  /**
   * Get consumer info
   */
  async getConsumerInfo(
    stream: string,
    consumer: string
  ): Promise<{
    pending: number;
    waiting: number;
    delivered: number;
    ackPending: number;
  } | null> {
    await this.ensureInitialized();

    try {
      const info = await this.jsm!.consumers.info(stream, consumer);
      return {
        pending: info.num_pending,
        waiting: info.num_waiting,
        delivered: info.delivered.stream_seq,
        ackPending: info.num_ack_pending,
      };
    } catch {
      return null;
    }
  }

  /**
   * Subscribe to a consumer (pull-based)
   */
  async subscribe<T extends BaseEvent>(
    stream: string,
    consumer: string,
    handler: JetStreamHandler<T>,
    options?: { batchSize?: number; expires?: number }
  ): Promise<{ stop: () => void }> {
    await this.ensureInitialized();

    const consumerInfo = await this.js!.consumers.get(stream, consumer);
    let running = true;

    const processMessages = async () => {
      while (running) {
        try {
          const messages = await consumerInfo.fetch({
            max_messages: options?.batchSize ?? 10,
            expires: options?.expires ?? 5000,
          });

          for await (const msg of messages) {
            try {
              const data = this.client.codec.decode(msg.data);
              const event = JSON.parse(data) as T;
              await handler(event, msg);
              msg.ack();
            } catch (err) {
              console.error("Error processing JetStream message:", err);
              msg.nak();
            }
          }
        } catch (err) {
          // Timeout or other fetch error, continue
          if (running) {
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
        }
      }
    };

    // Start processing
    processMessages().catch(console.error);

    return {
      stop: () => {
        running = false;
      },
    };
  }

  /**
   * Get a message by sequence number
   */
  async getMessage(
    stream: string,
    seq: number
  ): Promise<{ data: string; subject: string; time: Date } | null> {
    await this.ensureInitialized();

    try {
      const streamObj = await this.jsm!.streams.get(stream);
      const msg = await streamObj.getMessage({ seq });

      return {
        data: this.client.codec.decode(msg.data),
        subject: msg.subject,
        time: msg.time,
      };
    } catch {
      return null;
    }
  }

  /**
   * Purge all messages from a stream
   */
  async purgeStream(stream: string, options?: { subject?: string }): Promise<number> {
    await this.ensureInitialized();
    const purgeOpts = options?.subject ? { filter: options.subject } : undefined;
    const result = await this.jsm!.streams.purge(stream, purgeOpts);
    return result.purged;
  }

  /**
   * Setup all predefined streams
   */
  async setupStreams(): Promise<void> {
    for (const [name, config] of Object.entries(STREAMS)) {
      try {
        await this.createStream(config);
        console.log(`Stream ${name} created/updated`);
      } catch (err) {
        console.error(`Failed to create stream ${name}:`, err);
      }
    }
  }
}

/**
 * Create a JetStream service instance
 */
export function createJetStreamService(
  client: NatsClient,
  source = "shonen-service"
): JetStreamService {
  return new JetStreamService(client, source);
}
