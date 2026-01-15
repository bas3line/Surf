/**
 * WebSocket Server
 * High-performance WebSocket server with channel support
 */

import { WebSocketServer, WebSocket, type RawData } from "ws";
import type { IncomingMessage } from "http";
import type {
  WSServerConfig,
  WSEventHandlers,
  WSClientInfo,
  ChannelInfo,
  WSMessage,
  WSMetrics,
} from "./types.js";

const DEFAULT_CONFIG: Required<WSServerConfig> = {
  port: 3001,
  path: "/ws",
  pingInterval: 30000,
  pingTimeout: 10000,
  maxMessageSize: 1024 * 1024, // 1MB
  maxClientsPerChannel: 1000,
  maxSubscriptionsPerClient: 100,
  authenticate: async () => null,
  authorize: async () => true,
  logger: console.log.bind(console),
};

/**
 * WebSocket Server class
 */
export class WSServer {
  private wss: WebSocketServer | null = null;
  private config: Required<WSServerConfig>;
  private handlers: WSEventHandlers = {};
  private clients = new Map<string, { ws: WebSocket; info: WSClientInfo }>();
  private channels = new Map<string, ChannelInfo>();
  private pingIntervals = new Map<string, NodeJS.Timeout>();
  private metrics: WSMetrics = {
    totalConnections: 0,
    activeConnections: 0,
    totalMessages: 0,
    messagesPerSecond: 0,
    totalChannels: 0,
    peakConnections: 0,
    uptime: 0,
    errors: 0,
  };
  private startTime = Date.now();
  private messageCount = 0;
  private messageCountInterval: NodeJS.Timeout | null = null;

  constructor(config: WSServerConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Start the WebSocket server
   */
  start(): void {
    this.wss = new WebSocketServer({
      port: this.config.port,
      path: this.config.path,
      maxPayload: this.config.maxMessageSize,
    });

    this.wss.on("connection", this.handleConnection.bind(this));
    this.wss.on("error", (error: Error) => {
      this.config.logger("error", "WebSocket server error", error);
      this.metrics.errors++;
    });

    // Track messages per second
    this.messageCountInterval = setInterval(() => {
      this.metrics.messagesPerSecond = this.messageCount;
      this.messageCount = 0;
    }, 1000);

    this.config.logger("info", `WebSocket server started on port ${this.config.port}`);
  }

  /**
   * Stop the WebSocket server
   */
  async stop(): Promise<void> {
    if (this.messageCountInterval) {
      clearInterval(this.messageCountInterval);
    }

    // Clear all ping intervals
    for (const interval of this.pingIntervals.values()) {
      clearInterval(interval);
    }
    this.pingIntervals.clear();

    // Close all client connections
    for (const { ws } of this.clients.values()) {
      ws.close(1000, "Server shutting down");
    }
    this.clients.clear();
    this.channels.clear();

    return new Promise((resolve) => {
      if (this.wss) {
        this.wss.close(() => {
          this.config.logger("info", "WebSocket server stopped");
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  /**
   * Set event handlers
   */
  setHandlers(handlers: WSEventHandlers): void {
    this.handlers = { ...this.handlers, ...handlers };
  }

  /**
   * Handle new connection
   */
  private async handleConnection(ws: WebSocket, request: IncomingMessage): Promise<void> {
    const clientId = this.generateClientId();

    // Extract token from query string or headers
    const url = new URL(request.url || "", `http://localhost:${this.config.port}`);
    const token = url.searchParams.get("token") || request.headers.authorization?.replace("Bearer ", "");

    // Authenticate
    let authResult: { userId: string; metadata?: Record<string, unknown> } | null = null;
    if (token) {
      try {
        authResult = await this.config.authenticate(token);
      } catch (error) {
        this.config.logger("warn", "Authentication failed", error);
      }
    }

    const clientInfo: WSClientInfo = {
      id: clientId,
      userId: authResult?.userId,
      connectedAt: new Date(),
      subscriptions: new Set(),
      metadata: authResult?.metadata || {},
    };

    this.clients.set(clientId, { ws, info: clientInfo });
    this.metrics.totalConnections++;
    this.metrics.activeConnections = this.clients.size;
    this.metrics.peakConnections = Math.max(this.metrics.peakConnections, this.clients.size);

    // Set up ping/pong
    this.setupPing(clientId, ws);

    // Handle messages
    ws.on("message", async (data: RawData) => {
      try {
        await this.handleMessage(clientId, data);
      } catch (error) {
        this.config.logger("error", `Error handling message from ${clientId}`, error);
        this.sendError(ws, "INVALID_MESSAGE", "Failed to process message");
        this.metrics.errors++;
      }
    });

    // Handle close
    ws.on("close", () => {
      this.handleDisconnect(clientId);
    });

    // Handle errors
    ws.on("error", (error: Error) => {
      this.config.logger("error", `Client ${clientId} error`, error);
      this.metrics.errors++;
      this.handlers.onError?.(clientInfo, error);
    });

    // Notify handlers
    this.handlers.onConnect?.(clientInfo);

    // Send welcome message
    this.send(ws, {
      type: "ack",
      id: "connect",
      success: true,
      payload: { clientId, userId: clientInfo.userId },
    });
  }

  /**
   * Set up ping/pong for connection
   */
  private setupPing(clientId: string, ws: WebSocket): void {
    let isAlive = true;

    ws.on("pong", () => {
      isAlive = true;
      const client = this.clients.get(clientId);
      if (client) {
        client.info.lastPingAt = new Date();
      }
    });

    const interval = setInterval(() => {
      if (!isAlive) {
        this.config.logger("debug", `Client ${clientId} ping timeout`);
        clearInterval(interval);
        ws.terminate();
        return;
      }

      isAlive = false;
      ws.ping();
    }, this.config.pingInterval);

    this.pingIntervals.set(clientId, interval);
  }

  /**
   * Handle incoming message
   */
  private async handleMessage(clientId: string, data: RawData): Promise<void> {
    const client = this.clients.get(clientId);
    if (!client) return;

    this.metrics.totalMessages++;
    this.messageCount++;

    const message = JSON.parse(data.toString()) as WSMessage;

    this.handlers.onMessage?.(client.info, message);

    switch (message.type) {
      case "ping":
        this.send(client.ws, { type: "pong", id: message.id });
        break;

      case "subscribe":
        await this.handleSubscribe(clientId, message.channel!);
        break;

      case "unsubscribe":
        this.handleUnsubscribe(clientId, message.channel!);
        break;

      case "publish":
        await this.handlePublish(clientId, message.channel!, message.payload);
        break;

      case "broadcast":
        this.handleBroadcast(clientId, message.payload);
        break;

      default:
        this.config.logger("debug", `Unknown message type: ${message.type}`);
    }
  }

  /**
   * Handle subscribe request
   */
  private async handleSubscribe(clientId: string, channel: string): Promise<void> {
    const client = this.clients.get(clientId);
    if (!client) return;

    // Check max subscriptions
    if (client.info.subscriptions.size >= this.config.maxSubscriptionsPerClient) {
      this.sendError(client.ws, "MAX_SUBSCRIPTIONS", "Maximum subscriptions reached");
      return;
    }

    // Authorize
    if (client.info.userId) {
      const authorized = await this.config.authorize(client.info.userId, channel);
      if (!authorized) {
        this.sendError(client.ws, "UNAUTHORIZED", `Not authorized to join channel: ${channel}`);
        return;
      }
    }

    // Get or create channel
    let channelInfo = this.channels.get(channel);
    if (!channelInfo) {
      channelInfo = {
        name: channel,
        clients: new Set(),
        metadata: {},
        createdAt: new Date(),
      };
      this.channels.set(channel, channelInfo);
      this.metrics.totalChannels = this.channels.size;
    }

    // Check max clients per channel
    if (channelInfo.clients.size >= this.config.maxClientsPerChannel) {
      this.sendError(client.ws, "CHANNEL_FULL", `Channel ${channel} is full`);
      return;
    }

    // Add to channel
    channelInfo.clients.add(clientId);
    client.info.subscriptions.add(channel);

    // Send ack
    this.send(client.ws, {
      type: "ack",
      id: `subscribe:${channel}`,
      success: true,
    });

    // Notify presence
    this.broadcastToChannel(channel, {
      type: "presence",
      channel,
      payload: {
        action: "join",
        userId: client.info.userId || clientId,
        metadata: client.info.metadata,
      },
    }, clientId);

    this.handlers.onSubscribe?.(client.info, channel);
    this.config.logger("debug", `Client ${clientId} subscribed to ${channel}`);
  }

  /**
   * Handle unsubscribe request
   */
  private handleUnsubscribe(clientId: string, channel: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    const channelInfo = this.channels.get(channel);
    if (channelInfo) {
      channelInfo.clients.delete(clientId);
      client.info.subscriptions.delete(channel);

      // Notify presence
      this.broadcastToChannel(channel, {
        type: "presence",
        channel,
        payload: {
          action: "leave",
          userId: client.info.userId || clientId,
        },
      });

      // Clean up empty channels
      if (channelInfo.clients.size === 0) {
        this.channels.delete(channel);
        this.metrics.totalChannels = this.channels.size;
      }
    }

    this.send(client.ws, {
      type: "ack",
      id: `unsubscribe:${channel}`,
      success: true,
    });

    this.handlers.onUnsubscribe?.(client.info, channel);
    this.config.logger("debug", `Client ${clientId} unsubscribed from ${channel}`);
  }

  /**
   * Handle publish request
   */
  private async handlePublish(clientId: string, channel: string, payload: unknown): Promise<void> {
    const client = this.clients.get(clientId);
    if (!client) return;

    // Check if client is subscribed
    if (!client.info.subscriptions.has(channel)) {
      this.sendError(client.ws, "NOT_SUBSCRIBED", `Not subscribed to channel: ${channel}`);
      return;
    }

    // Broadcast to channel
    this.broadcastToChannel(channel, {
      type: "message",
      channel,
      payload,
      sender: client.info.userId || clientId,
      timestamp: Date.now(),
    }, clientId);

    // Send ack
    this.send(client.ws, {
      type: "ack",
      id: `publish:${channel}`,
      success: true,
    });
  }

  /**
   * Handle broadcast to all clients
   */
  private handleBroadcast(clientId: string, payload: unknown): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    const message: WSMessage = {
      type: "broadcast",
      payload,
      sender: client.info.userId || clientId,
      timestamp: Date.now(),
    };

    for (const [id, { ws }] of this.clients) {
      if (id !== clientId) {
        this.send(ws, message);
      }
    }
  }

  /**
   * Handle client disconnect
   */
  private handleDisconnect(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    // Clear ping interval
    const pingInterval = this.pingIntervals.get(clientId);
    if (pingInterval) {
      clearInterval(pingInterval);
      this.pingIntervals.delete(clientId);
    }

    // Remove from all channels
    for (const channel of client.info.subscriptions) {
      const channelInfo = this.channels.get(channel);
      if (channelInfo) {
        channelInfo.clients.delete(clientId);

        // Notify presence
        this.broadcastToChannel(channel, {
          type: "presence",
          channel,
          payload: {
            action: "leave",
            userId: client.info.userId || clientId,
          },
        });

        // Clean up empty channels
        if (channelInfo.clients.size === 0) {
          this.channels.delete(channel);
        }
      }
    }

    this.metrics.totalChannels = this.channels.size;
    this.clients.delete(clientId);
    this.metrics.activeConnections = this.clients.size;

    this.handlers.onDisconnect?.(client.info);
    this.config.logger("debug", `Client ${clientId} disconnected`);
  }

  /**
   * Broadcast message to channel
   */
  broadcastToChannel(channel: string, message: WSMessage, excludeClientId?: string): void {
    const channelInfo = this.channels.get(channel);
    if (!channelInfo) return;

    for (const clientId of channelInfo.clients) {
      if (clientId === excludeClientId) continue;

      const client = this.clients.get(clientId);
      if (client) {
        this.send(client.ws, message);
      }
    }
  }

  /**
   * Send message to a specific user
   */
  sendToUser(userId: string, message: WSMessage): boolean {
    let sent = false;
    for (const { ws, info } of this.clients.values()) {
      if (info.userId === userId) {
        this.send(ws, message);
        sent = true;
      }
    }
    return sent;
  }

  /**
   * Send message to a specific client
   */
  sendToClient(clientId: string, message: WSMessage): boolean {
    const client = this.clients.get(clientId);
    if (client) {
      this.send(client.ws, message);
      return true;
    }
    return false;
  }

  /**
   * Send message to WebSocket
   */
  private send(ws: WebSocket, message: WSMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * Send error message
   */
  private sendError(ws: WebSocket, code: string, message: string): void {
    this.send(ws, {
      type: "error",
      payload: { code, message },
    });
  }

  /**
   * Generate unique client ID
   */
  private generateClientId(): string {
    return `ws_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
  }

  /**
   * Get server metrics
   */
  getMetrics(): WSMetrics {
    return {
      ...this.metrics,
      uptime: Date.now() - this.startTime,
    };
  }

  /**
   * Get channel info
   */
  getChannel(name: string): ChannelInfo | undefined {
    return this.channels.get(name);
  }

  /**
   * Get all channels
   */
  getChannels(): Map<string, ChannelInfo> {
    return new Map(this.channels);
  }

  /**
   * Get client info
   */
  getClient(clientId: string): WSClientInfo | undefined {
    return this.clients.get(clientId)?.info;
  }

  /**
   * Get clients in channel
   */
  getChannelClients(channel: string): WSClientInfo[] {
    const channelInfo = this.channels.get(channel);
    if (!channelInfo) return [];

    return Array.from(channelInfo.clients)
      .map((id) => this.clients.get(id)?.info)
      .filter((info): info is WSClientInfo => !!info);
  }
}
