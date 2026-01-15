/**
 * WebSocket Client
 * Browser/Node.js WebSocket client with automatic reconnection
 */

import type {
  WSMessage,
  MessageType,
  WSClientInfo,
} from "./types.js";

/**
 * Client configuration
 */
export interface WSClientConfig {
  /** WebSocket URL */
  url: string;
  /** Authentication token */
  token?: string;
  /** Auto-reconnect on disconnect */
  autoReconnect?: boolean;
  /** Reconnect delay in ms */
  reconnectDelay?: number;
  /** Max reconnect attempts */
  maxReconnectAttempts?: number;
  /** Heartbeat interval in ms */
  heartbeatInterval?: number;
  /** Message timeout in ms */
  messageTimeout?: number;
  /** Debug mode */
  debug?: boolean;
}

/**
 * Event callback types
 */
export type MessageCallback<T = unknown> = (message: T, channel?: string) => void;
export type ErrorCallback = (error: Error) => void;
export type StatusCallback = () => void;

const DEFAULT_CONFIG: Omit<Required<WSClientConfig>, "url" | "token"> = {
  autoReconnect: true,
  reconnectDelay: 1000,
  maxReconnectAttempts: 10,
  heartbeatInterval: 25000,
  messageTimeout: 30000,
  debug: false,
};

/**
 * WebSocket Client class
 */
export class WSClient {
  private ws: WebSocket | null = null;
  private config: Required<WSClientConfig>;
  private reconnectAttempts = 0;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private pendingMessages = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timeout: NodeJS.Timeout }>();
  private subscriptions = new Set<string>();
  private messageHandlers = new Map<string, Set<MessageCallback>>();
  private eventHandlers = {
    open: new Set<StatusCallback>(),
    close: new Set<StatusCallback>(),
    error: new Set<ErrorCallback>(),
  };
  private messageId = 0;
  private isConnecting = false;
  private clientInfo: WSClientInfo | null = null;

  constructor(config: WSClientConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config } as Required<WSClientConfig>;
  }

  /**
   * Connect to WebSocket server
   */
  async connect(): Promise<void> {
    if (this.ws?.readyState === WebSocket.OPEN) {
      return;
    }

    if (this.isConnecting) {
      return;
    }

    this.isConnecting = true;

    return new Promise((resolve, reject) => {
      try {
        const url = new URL(this.config.url);
        if (this.config.token) {
          url.searchParams.set("token", this.config.token);
        }

        this.ws = new WebSocket(url.toString());

        this.ws.onopen = () => {
          this.isConnecting = false;
          this.reconnectAttempts = 0;
          this.log("Connected to WebSocket server");

          // Start heartbeat
          this.startHeartbeat();

          // Resubscribe to channels
          for (const channel of this.subscriptions) {
            this.sendSubscribe(channel);
          }

          // Notify handlers
          for (const handler of this.eventHandlers.open) {
            handler();
          }

          resolve();
        };

        this.ws.onclose = () => {
          this.isConnecting = false;
          this.log("Disconnected from WebSocket server");
          this.stopHeartbeat();

          // Notify handlers
          for (const handler of this.eventHandlers.close) {
            handler();
          }

          // Auto-reconnect
          if (this.config.autoReconnect && this.reconnectAttempts < this.config.maxReconnectAttempts) {
            this.scheduleReconnect();
          }
        };

        this.ws.onerror = (event) => {
          this.isConnecting = false;
          const error = new Error("WebSocket error");
          this.log("WebSocket error", event);

          for (const handler of this.eventHandlers.error) {
            handler(error);
          }

          reject(error);
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data);
        };
      } catch (error) {
        this.isConnecting = false;
        reject(error);
      }
    });
  }

  /**
   * Disconnect from server
   */
  disconnect(): void {
    this.config.autoReconnect = false;

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    this.stopHeartbeat();

    if (this.ws) {
      this.ws.close(1000, "Client disconnect");
      this.ws = null;
    }

    // Reject all pending messages
    for (const { reject, timeout } of this.pendingMessages.values()) {
      clearTimeout(timeout);
      reject(new Error("Connection closed"));
    }
    this.pendingMessages.clear();
  }

  /**
   * Subscribe to a channel
   */
  async subscribe<T = unknown>(channel: string, handler: MessageCallback<T>): Promise<void> {
    // Add to local subscriptions
    this.subscriptions.add(channel);

    // Add handler
    if (!this.messageHandlers.has(channel)) {
      this.messageHandlers.set(channel, new Set());
    }
    this.messageHandlers.get(channel)!.add(handler as MessageCallback);

    // Send subscribe message if connected
    if (this.ws?.readyState === WebSocket.OPEN) {
      await this.sendSubscribe(channel);
    }
  }

  /**
   * Unsubscribe from a channel
   */
  async unsubscribe(channel: string, handler?: MessageCallback): Promise<void> {
    if (handler) {
      this.messageHandlers.get(channel)?.delete(handler);
    } else {
      this.messageHandlers.delete(channel);
    }

    // Only unsubscribe if no more handlers
    if (!this.messageHandlers.has(channel) || this.messageHandlers.get(channel)!.size === 0) {
      this.subscriptions.delete(channel);

      if (this.ws?.readyState === WebSocket.OPEN) {
        await this.sendWithAck({
          type: "unsubscribe",
          channel,
        });
      }
    }
  }

  /**
   * Publish message to a channel
   */
  async publish<T = unknown>(channel: string, payload: T): Promise<void> {
    await this.sendWithAck({
      type: "publish",
      channel,
      payload,
    });
  }

  /**
   * Broadcast message to all clients
   */
  broadcast<T = unknown>(payload: T): void {
    this.send({
      type: "broadcast",
      payload,
    });
  }

  /**
   * Add event listener
   */
  on(event: "open" | "close", handler: StatusCallback): void;
  on(event: "error", handler: ErrorCallback): void;
  on(event: "open" | "close" | "error", handler: StatusCallback | ErrorCallback): void {
    if (event === "error") {
      this.eventHandlers.error.add(handler as ErrorCallback);
    } else {
      this.eventHandlers[event].add(handler as StatusCallback);
    }
  }

  /**
   * Remove event listener
   */
  off(event: "open" | "close", handler: StatusCallback): void;
  off(event: "error", handler: ErrorCallback): void;
  off(event: "open" | "close" | "error", handler: StatusCallback | ErrorCallback): void {
    if (event === "error") {
      this.eventHandlers.error.delete(handler as ErrorCallback);
    } else {
      this.eventHandlers[event].delete(handler as StatusCallback);
    }
  }

  /**
   * Get connection state
   */
  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * Get client info
   */
  get info(): WSClientInfo | null {
    return this.clientInfo;
  }

  /**
   * Get subscribed channels
   */
  get channels(): string[] {
    return Array.from(this.subscriptions);
  }

  /**
   * Send subscribe message
   */
  private async sendSubscribe(channel: string): Promise<void> {
    await this.sendWithAck({
      type: "subscribe",
      channel,
    });
  }

  /**
   * Send message with acknowledgement
   */
  private async sendWithAck(message: Partial<WSMessage>): Promise<unknown> {
    const id = `${++this.messageId}`;
    const fullMessage: WSMessage = {
      ...message,
      id,
      type: message.type as MessageType,
    };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingMessages.delete(id);
        reject(new Error(`Message timeout: ${message.type}`));
      }, this.config.messageTimeout);

      this.pendingMessages.set(id, { resolve, reject, timeout });
      this.send(fullMessage);
    });
  }

  /**
   * Send message
   */
  private send(message: WSMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  /**
   * Handle incoming message
   */
  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data) as WSMessage;
      this.log("Received message", message);

      switch (message.type) {
        case "ack":
          this.handleAck(message);
          break;

        case "message":
          this.handleChannelMessage(message);
          break;

        case "presence":
          this.handlePresence(message);
          break;

        case "broadcast":
          this.handleBroadcast(message);
          break;

        case "error":
          this.handleError(message);
          break;

        case "pong":
          // Heartbeat response, no action needed
          break;

        default:
          this.log("Unknown message type", message);
      }
    } catch (error) {
      this.log("Failed to parse message", error);
    }
  }

  /**
   * Handle acknowledgement
   */
  private handleAck(message: WSMessage): void {
    const id = message.id?.replace(/^(subscribe|unsubscribe|publish):/, "");
    const pending = this.pendingMessages.get(message.id!);

    if (pending) {
      clearTimeout(pending.timeout);
      this.pendingMessages.delete(message.id!);

      if ((message as { success?: boolean }).success) {
        pending.resolve(message.payload);
      } else {
        pending.reject(new Error("Message failed"));
      }
    }

    // Handle connect ack
    if (message.id === "connect") {
      this.clientInfo = message.payload as WSClientInfo;
    }
  }

  /**
   * Handle channel message
   */
  private handleChannelMessage(message: WSMessage): void {
    const channel = message.channel;
    if (!channel) return;

    const handlers = this.messageHandlers.get(channel);
    if (handlers) {
      for (const handler of handlers) {
        handler(message.payload, channel);
      }
    }
  }

  /**
   * Handle presence message
   */
  private handlePresence(message: WSMessage): void {
    const channel = message.channel;
    if (!channel) return;

    const handlers = this.messageHandlers.get(channel);
    if (handlers) {
      for (const handler of handlers) {
        handler({ type: "presence", ...message.payload as object }, channel);
      }
    }
  }

  /**
   * Handle broadcast message
   */
  private handleBroadcast(message: WSMessage): void {
    const handlers = this.messageHandlers.get("*");
    if (handlers) {
      for (const handler of handlers) {
        handler(message.payload);
      }
    }
  }

  /**
   * Handle error message
   */
  private handleError(message: WSMessage): void {
    const error = message.payload as { code: string; message: string };
    const err = new Error(`${error.code}: ${error.message}`);

    for (const handler of this.eventHandlers.error) {
      handler(err);
    }
  }

  /**
   * Start heartbeat
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      this.send({ type: "ping" });
    }, this.config.heartbeatInterval);
  }

  /**
   * Stop heartbeat
   */
  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Schedule reconnect
   */
  private scheduleReconnect(): void {
    this.reconnectAttempts++;
    const delay = this.config.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

    this.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.config.maxReconnectAttempts})`);

    this.reconnectTimeout = setTimeout(() => {
      this.connect().catch(() => {
        // Error handled in connect
      });
    }, delay);
  }

  /**
   * Log message if debug mode
   */
  private log(message: string, data?: unknown): void {
    if (this.config.debug) {
      console.log(`[WSClient] ${message}`, data ?? "");
    }
  }
}
