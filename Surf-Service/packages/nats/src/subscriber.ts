/**
 * NATS Event Subscriber
 * Utilities for subscribing to events from NATS
 */

import type { Subscription, Msg } from "nats";
import { NatsClient } from "./client";
import type {
  BaseEvent,
  SurfEvent,
  EventHandler,
  SubscriptionOptions,
} from "./types";

/**
 * Active subscription with metadata
 */
interface ActiveSubscription {
  subject: string;
  subscription: Subscription;
  queue?: string;
  handler: EventHandler<BaseEvent>;
}

/**
 * Subscription result with controls
 */
export interface SubscriptionHandle {
  /** Subject being subscribed to */
  subject: string;
  /** Queue group name if any */
  queue?: string;
  /** Unsubscribe from the subject */
  unsubscribe(): void;
  /** Check if subscription is active */
  isActive(): boolean;
  /** Get pending message count */
  getPending(): number;
}

/**
 * Error handler for subscription errors
 */
export type SubscriptionErrorHandler = (
  error: Error,
  event: unknown,
  subject: string
) => void | Promise<void>;

/**
 * Event subscriber for NATS messaging
 */
export class EventSubscriber {
  private subscriptions = new Map<string, ActiveSubscription>();
  private errorHandler: SubscriptionErrorHandler | null = null;

  constructor(private client: NatsClient) {}

  /**
   * Set a global error handler for subscription errors
   */
  onError(handler: SubscriptionErrorHandler): void {
    this.errorHandler = handler;
  }

  /**
   * Subscribe to a specific event type
   */
  async subscribe<T extends SurfEvent>(
    subject: string,
    handler: EventHandler<T>,
    options?: SubscriptionOptions
  ): Promise<SubscriptionHandle> {
    const nc = this.client.getConnection();

    const sub = nc.subscribe(subject, {
      queue: options?.queue,
    });

    // Create subscription key
    const key = options?.queue ? `${subject}:${options.queue}` : subject;

    // Store subscription
    this.subscriptions.set(key, {
      subject,
      subscription: sub,
      queue: options?.queue,
      handler: handler as EventHandler<BaseEvent>,
    });

    // Process messages with concurrency control
    const maxConcurrent = options?.maxConcurrent ?? 10;
    this.processMessages(sub, handler, subject, maxConcurrent);

    return {
      subject,
      queue: options?.queue,
      unsubscribe: () => {
        sub.unsubscribe();
        this.subscriptions.delete(key);
      },
      isActive: () => !sub.isClosed(),
      getPending: () => sub.getPending(),
    };
  }

  /**
   * Process messages from subscription with concurrency control
   */
  private async processMessages<T extends SurfEvent>(
    subscription: Subscription,
    handler: EventHandler<T>,
    subject: string,
    maxConcurrent: number
  ): Promise<void> {
    const semaphore = new Semaphore(maxConcurrent);

    try {
      for await (const msg of subscription) {
        // Acquire semaphore slot
        await semaphore.acquire();

        // Process message without blocking iterator
        this.handleMessage(msg, handler, subject)
          .finally(() => semaphore.release())
          .catch(() => {
            // Error already handled
          });
      }
    } catch (err) {
      // Subscription closed
    }
  }

  /**
   * Handle a single message
   */
  private async handleMessage<T extends SurfEvent>(
    msg: Msg,
    handler: EventHandler<T>,
    subject: string
  ): Promise<void> {
    try {
      const data = this.client.codec.decode(msg.data);
      const event = JSON.parse(data) as T;

      await handler(event);
    } catch (err) {
      const error = err as Error;

      if (this.errorHandler) {
        try {
          let eventData: unknown;
          try {
            eventData = JSON.parse(this.client.codec.decode(msg.data));
          } catch {
            eventData = msg.data;
          }
          await this.errorHandler(error, eventData, subject);
        } catch {
          // Error handler failed, log to console
          console.error("Error in subscription error handler:", err);
        }
      } else {
        console.error(`Error processing message on ${subject}:`, error);
      }
    }
  }

  /**
   * Subscribe to multiple subjects with a single handler
   */
  async subscribeMany<T extends SurfEvent>(
    subjects: string[],
    handler: EventHandler<T>,
    options?: SubscriptionOptions
  ): Promise<SubscriptionHandle[]> {
    const handles: SubscriptionHandle[] = [];

    for (const subject of subjects) {
      const handle = await this.subscribe(subject, handler, options);
      handles.push(handle);
    }

    return handles;
  }

  /**
   * Subscribe to a wildcard pattern
   * Example: "surf.call.>" subscribes to all call events
   */
  async subscribePattern<T extends SurfEvent>(
    pattern: string,
    handler: EventHandler<T>,
    options?: SubscriptionOptions
  ): Promise<SubscriptionHandle> {
    return this.subscribe(pattern, handler, options);
  }

  /**
   * Subscribe with type-safe event routing
   */
  async subscribeWithRouter(
    subject: string,
    router: EventRouter,
    options?: SubscriptionOptions
  ): Promise<SubscriptionHandle> {
    return this.subscribe(
      subject,
      async (event: SurfEvent) => {
        const eventType = (event as { type?: string }).type;
        if (eventType && router[eventType]) {
          await router[eventType](event);
        }
      },
      options
    );
  }

  /**
   * Unsubscribe from a subject
   */
  async unsubscribe(subject: string, queue?: string): Promise<void> {
    const key = queue ? `${subject}:${queue}` : subject;
    const sub = this.subscriptions.get(key);

    if (sub) {
      sub.subscription.unsubscribe();
      this.subscriptions.delete(key);
    }
  }

  /**
   * Unsubscribe from all subjects
   */
  async unsubscribeAll(): Promise<void> {
    for (const [key, sub] of this.subscriptions) {
      sub.subscription.unsubscribe();
      this.subscriptions.delete(key);
    }
  }

  /**
   * Get all active subscriptions
   */
  getActiveSubscriptions(): Array<{ subject: string; queue?: string }> {
    return Array.from(this.subscriptions.values()).map((sub) => ({
      subject: sub.subject,
      queue: sub.queue,
    }));
  }

  /**
   * Check if subscribed to a subject
   */
  isSubscribed(subject: string, queue?: string): boolean {
    const key = queue ? `${subject}:${queue}` : subject;
    return this.subscriptions.has(key);
  }
}

/**
 * Event router for type-safe event handling
 */
export interface EventRouter {
  [eventType: string]: EventHandler<SurfEvent>;
}

/**
 * Simple semaphore for concurrency control
 */
class Semaphore {
  private permits: number;
  private waiting: Array<() => void> = [];

  constructor(permits: number) {
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return;
    }

    return new Promise<void>((resolve) => {
      this.waiting.push(resolve);
    });
  }

  release(): void {
    const next = this.waiting.shift();
    if (next) {
      next();
    } else {
      this.permits++;
    }
  }
}

/**
 * Create an event subscriber instance
 */
export function createSubscriber(client: NatsClient): EventSubscriber {
  return new EventSubscriber(client);
}

/**
 * Create a typed event handler
 */
export function createHandler<T extends SurfEvent>(
  handler: EventHandler<T>
): EventHandler<T> {
  return handler;
}
