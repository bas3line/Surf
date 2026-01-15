/**
 * WebSocket Types
 * Type definitions for WebSocket communication
 */

/**
 * WebSocket message types
 */
export type MessageType =
  | "ping"
  | "pong"
  | "subscribe"
  | "unsubscribe"
  | "publish"
  | "message"
  | "error"
  | "ack"
  | "join"
  | "leave"
  | "presence"
  | "broadcast";

/**
 * Base WebSocket message
 */
export interface WSMessage<T = unknown> {
  type: MessageType;
  id?: string;
  channel?: string;
  payload?: T;
  timestamp?: number;
  sender?: string;
  success?: boolean;
}

/**
 * Subscribe message
 */
export interface SubscribeMessage extends WSMessage {
  type: "subscribe";
  channel: string;
}

/**
 * Unsubscribe message
 */
export interface UnsubscribeMessage extends WSMessage {
  type: "unsubscribe";
  channel: string;
}

/**
 * Publish message
 */
export interface PublishMessage<T = unknown> extends WSMessage<T> {
  type: "publish";
  channel: string;
  payload: T;
}

/**
 * Channel message (received from subscription)
 */
export interface ChannelMessage<T = unknown> extends WSMessage<T> {
  type: "message";
  channel: string;
  payload: T;
  sender?: string;
}

/**
 * Error message
 */
export interface ErrorMessage extends WSMessage {
  type: "error";
  payload: {
    code: string;
    message: string;
  };
}

/**
 * Acknowledgement message
 */
export interface AckMessage extends WSMessage {
  type: "ack";
  id: string;
  success: boolean;
}

/**
 * Presence message
 */
export interface PresenceMessage extends WSMessage {
  type: "presence";
  channel: string;
  payload: {
    action: "join" | "leave";
    userId: string;
    metadata?: Record<string, unknown>;
  };
}

/**
 * Broadcast message
 */
export interface BroadcastMessage<T = unknown> extends WSMessage<T> {
  type: "broadcast";
  payload: T;
  excludeSender?: boolean;
}

/**
 * WebSocket client info
 */
export interface WSClientInfo {
  id: string;
  userId?: string;
  connectedAt: Date;
  lastPingAt?: Date;
  subscriptions: Set<string>;
  metadata: Record<string, unknown>;
}

/**
 * Channel info
 */
export interface ChannelInfo {
  name: string;
  clients: Set<string>;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

/**
 * WebSocket server configuration
 */
export interface WSServerConfig {
  /** Port to listen on (default: 3001) */
  port?: number;
  /** Path for WebSocket connections (default: /ws) */
  path?: string;
  /** Ping interval in ms (default: 30000) */
  pingInterval?: number;
  /** Ping timeout in ms (default: 10000) */
  pingTimeout?: number;
  /** Max message size in bytes (default: 1MB) */
  maxMessageSize?: number;
  /** Max clients per channel (default: 1000) */
  maxClientsPerChannel?: number;
  /** Max subscriptions per client (default: 100) */
  maxSubscriptionsPerClient?: number;
  /** Authentication function */
  authenticate?: (token: string) => Promise<{ userId: string; metadata?: Record<string, unknown> } | null>;
  /** Authorization function for channel access */
  authorize?: (userId: string, channel: string) => Promise<boolean>;
  /** Logger */
  logger?: (level: "debug" | "info" | "warn" | "error", message: string, meta?: unknown) => void;
}

/**
 * WebSocket event handlers
 */
export interface WSEventHandlers {
  onConnect?: (client: WSClientInfo) => void;
  onDisconnect?: (client: WSClientInfo) => void;
  onMessage?: (client: WSClientInfo, message: WSMessage) => void;
  onSubscribe?: (client: WSClientInfo, channel: string) => void;
  onUnsubscribe?: (client: WSClientInfo, channel: string) => void;
  onError?: (client: WSClientInfo, error: Error) => void;
}

/**
 * WebSocket metrics
 */
export interface WSMetrics {
  totalConnections: number;
  activeConnections: number;
  totalMessages: number;
  messagesPerSecond: number;
  totalChannels: number;
  peakConnections: number;
  uptime: number;
  errors: number;
}
