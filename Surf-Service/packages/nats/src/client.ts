/**
 * NATS Client
 * Connection management for NATS messaging
 */

import type {
  NatsConnection,
  JetStreamManager,
  JetStreamClient,
  NatsError,
} from "nats";
import { connect, StringCodec } from "nats";

/**
 * NATS connection configuration
 */
export interface NatsConfig {
  /** NATS server URL(s) */
  servers: string | string[];
  /** Authentication token */
  token?: string;
  /** Username for authentication */
  user?: string;
  /** Password for authentication */
  pass?: string;
  /** Client name for identification */
  name?: string;
  /** Enable automatic reconnection */
  reconnect?: boolean;
  /** Maximum reconnection attempts (-1 for unlimited) */
  maxReconnectAttempts?: number;
  /** Wait time between reconnection attempts (ms) */
  reconnectTimeWait?: number;
  /** Connection timeout (ms) */
  timeout?: number;
  /** Ping interval (ms) */
  pingInterval?: number;
  /** Maximum ping outstanding before disconnect */
  maxPingOut?: number;
}

/**
 * Health check result
 */
export interface HealthCheckResult {
  healthy: boolean;
  latency: number;
  connected: boolean;
  server?: string;
  error?: string;
}

/**
 * Connection status
 */
export interface ConnectionStatus {
  connected: boolean;
  reconnecting: boolean;
  server?: string;
  lastError?: string;
}

/**
 * NATS Client - Singleton pattern for managing NATS connections
 */
export class NatsClient {
  private static instance: NatsClient;
  private connection: NatsConnection | null = null;
  private jsm: JetStreamManager | null = null;
  private js: JetStreamClient | null = null;
  private config: NatsConfig | null = null;
  private reconnecting = false;
  private lastError: string | null = null;

  /** String codec for encoding/decoding messages */
  public readonly codec = StringCodec();

  private constructor() {}

  /**
   * Get the singleton instance
   */
  static getInstance(): NatsClient {
    if (!NatsClient.instance) {
      NatsClient.instance = new NatsClient();
    }
    return NatsClient.instance;
  }

  /**
   * Create a new non-singleton instance (useful for testing)
   */
  static createInstance(): NatsClient {
    return new NatsClient();
  }

  /**
   * Connect to NATS server(s)
   */
  async connect(config: NatsConfig): Promise<void> {
    if (this.connection) {
      throw new Error("Already connected to NATS");
    }

    this.config = config;

    try {
      this.connection = await connect({
        servers: config.servers,
        token: config.token,
        user: config.user,
        pass: config.pass,
        name: config.name || "shonen-service",
        reconnect: config.reconnect ?? true,
        maxReconnectAttempts: config.maxReconnectAttempts ?? -1,
        reconnectTimeWait: config.reconnectTimeWait ?? 2000,
        timeout: config.timeout ?? 10000,
        pingInterval: config.pingInterval ?? 30000,
        maxPingOut: config.maxPingOut ?? 3,
      });

      // Setup status monitoring
      this.monitorConnection();

      // Initialize JetStream (optional feature)
      try {
        this.jsm = await this.connection.jetstreamManager();
        this.js = this.connection.jetstream();
        console.log("[NATS] JetStream enabled");
      } catch (err) {
        // JetStream not available - this is OK, core NATS pub/sub still works
        const error = err as NatsError;
        if (error.code === '503') {
          console.log("[NATS] JetStream not enabled on server (this is OK - using core NATS)");
        } else {
          console.warn("[NATS] JetStream initialization failed:", error.message);
        }
        this.jsm = null;
        this.js = null;
      }
    } catch (err) {
      const error = err as NatsError;
      this.lastError = error.message;
      throw new Error(`Failed to connect to NATS: ${error.message}`);
    }
  }

  /**
   * Monitor connection status
   */
  private async monitorConnection(): Promise<void> {
    if (!this.connection) return;

    const statusIterator = this.connection.status();

    (async () => {
      for await (const status of statusIterator) {
        switch (status.type) {
          case "disconnect":
            this.reconnecting = true;
            this.lastError = "Disconnected from NATS";
            break;
          case "reconnect":
            this.reconnecting = false;
            this.lastError = null;
            break;
          case "error":
            this.lastError = String(status.data);
            break;
          case "pingTimer":
            // Connection is healthy
            break;
          case "reconnecting":
            this.reconnecting = true;
            break;
        }
      }
    })().catch(() => {
      // Iterator closed, connection is closing
    });
  }

  /**
   * Disconnect from NATS server
   */
  async disconnect(): Promise<void> {
    if (!this.connection) {
      return;
    }

    try {
      // Drain ensures all pending messages are processed
      await this.connection.drain();
    } catch (err) {
      // Force close if drain fails
      await this.connection.close();
    }

    this.connection = null;
    this.jsm = null;
    this.js = null;
    this.config = null;
    this.reconnecting = false;
    this.lastError = null;
  }

  /**
   * Get the active NATS connection
   * @throws Error if not connected
   */
  getConnection(): NatsConnection {
    if (!this.connection) {
      throw new Error("Not connected to NATS");
    }
    return this.connection;
  }

  /**
   * Get JetStream client
   * @throws Error if JetStream is not available
   */
  getJetStream(): JetStreamClient {
    if (!this.js) {
      throw new Error("JetStream is not available");
    }
    return this.js;
  }

  /**
   * Get JetStream manager
   * @throws Error if JetStream is not available
   */
  getJetStreamManager(): JetStreamManager {
    if (!this.jsm) {
      throw new Error("JetStream is not available");
    }
    return this.jsm;
  }

  /**
   * Check if connected to NATS
   */
  isConnected(): boolean {
    return this.connection !== null && !this.connection.isClosed();
  }

  /**
   * Check if JetStream is available
   */
  isJetStreamAvailable(): boolean {
    return this.js !== null;
  }

  /**
   * Get current connection status
   */
  getStatus(): ConnectionStatus {
    return {
      connected: this.isConnected(),
      reconnecting: this.reconnecting,
      server: this.connection?.getServer(),
      lastError: this.lastError ?? undefined,
    };
  }

  /**
   * Perform health check
   */
  async healthCheck(): Promise<HealthCheckResult> {
    if (!this.connection || this.connection.isClosed()) {
      return {
        healthy: false,
        latency: -1,
        connected: false,
        error: "Not connected to NATS",
      };
    }

    const start = Date.now();

    try {
      // Flush to ensure round-trip
      await this.connection.flush();
      const latency = Date.now() - start;

      return {
        healthy: true,
        latency,
        connected: true,
        server: this.connection.getServer(),
      };
    } catch (err) {
      const error = err as Error;
      return {
        healthy: false,
        latency: Date.now() - start,
        connected: false,
        error: error.message,
      };
    }
  }

  /**
   * Publish a message to a subject (fire and forget)
   */
  async publish(subject: string, data: string | Uint8Array): Promise<void> {
    const nc = this.getConnection();
    const payload =
      typeof data === "string" ? this.codec.encode(data) : data;
    nc.publish(subject, payload);
  }

  /**
   * Request-reply pattern
   */
  async request(
    subject: string,
    data: string | Uint8Array,
    timeout = 5000
  ): Promise<string> {
    const nc = this.getConnection();
    const payload =
      typeof data === "string" ? this.codec.encode(data) : data;
    const response = await nc.request(subject, payload, { timeout });
    return this.codec.decode(response.data);
  }

  /**
   * Subscribe to a subject
   */
  subscribe(
    subject: string,
    callback: (data: string, subject: string) => void | Promise<void>,
    options?: { queue?: string }
  ): { unsubscribe: () => void } {
    const nc = this.getConnection();
    const sub = nc.subscribe(subject, { queue: options?.queue });

    (async () => {
      for await (const msg of sub) {
        try {
          await callback(this.codec.decode(msg.data), msg.subject);
        } catch (err) {
          console.error("Error in subscription handler:", err);
        }
      }
    })().catch(() => {
      // Subscription closed
    });

    return {
      unsubscribe: () => sub.unsubscribe(),
    };
  }
}

/**
 * Get the singleton NATS client instance
 */
export function getNatsClient(): NatsClient {
  return NatsClient.getInstance();
}
