/**
 * Signaling Client
 * WebSocket client compatible with Shonen-Media server's signaling protocol
 */

/**
 * Signaling message types matching Shonen-Media's Rust enum
 */
export type SignalingMessageType =
  // Client -> Server
  | "offer"
  | "ice_candidate"
  | "leave"
  | "mute"
  | "start_recording"
  | "stop_recording"
  | "renegotiate_answer"
  // Server -> Client
  | "answer"
  | "renegotiate"
  | "server_ice_candidate"
  | "participant_joined"
  | "participant_left"
  | "track_added"
  | "track_removed"
  | "participant_muted"
  | "transcription"
  | "room_info"
  | "recording_started"
  | "recording_stopped"
  | "error"
  | "ping"
  | "pong";

/**
 * Participant info from media server
 */
export interface ParticipantInfo {
  user_id: string;
  display_name?: string;
  has_audio: boolean;
  has_video: boolean;
  audio_muted: boolean;
  video_muted: boolean;
}

/**
 * Signaling messages - Client to Server
 */
export interface OfferMessage {
  type: "offer";
  sdp: string;
}

export interface IceCandidateMessage {
  type: "ice_candidate";
  candidate: string;
  sdpMid?: string;
  sdpMLineIndex?: number;
}

export interface LeaveMessage {
  type: "leave";
}

export interface MuteMessage {
  type: "mute";
  track_type: "audio" | "video";
  muted: boolean;
}

export interface StartRecordingMessage {
  type: "start_recording";
}

export interface StopRecordingMessage {
  type: "stop_recording";
  recording_id: string;
}

export interface PingMessage {
  type: "ping";
}

export interface RenegotiateAnswerMessage {
  type: "renegotiate_answer";
  sdp: string;
}

/**
 * Signaling messages - Server to Client
 */
export interface AnswerMessage {
  type: "answer";
  sdp: string;
}

export interface RenegotiateMessage {
  type: "renegotiate";
  sdp: string;
}

export interface ServerIceCandidateMessage {
  type: "server_ice_candidate";
  candidate: string;
  sdpMid?: string;
  sdpMLineIndex?: number;
}

export interface ParticipantJoinedMessage {
  type: "participant_joined";
  user_id: string;
  display_name?: string;
}

export interface ParticipantLeftMessage {
  type: "participant_left";
  user_id: string;
}

export interface TrackAddedMessage {
  type: "track_added";
  user_id: string;
  track_id: string;
  track_type: string;
}

export interface TrackRemovedMessage {
  type: "track_removed";
  user_id: string;
  track_id: string;
}

export interface ParticipantMutedMessage {
  type: "participant_muted";
  user_id: string;
  track_type: string;
  muted: boolean;
}

export interface TranscriptionMessage {
  type: "transcription";
  user_id: string;
  text: string;
  timestamp: number;
  is_final: boolean;
}

export interface RoomInfoMessage {
  type: "room_info";
  room_id: string;
  participants: ParticipantInfo[];
}

export interface RecordingStartedMessage {
  type: "recording_started";
  recording_id: string;
}

export interface RecordingStoppedMessage {
  type: "recording_stopped";
  recording_id: string;
}

export interface SignalingErrorMessage {
  type: "error";
  code: string;
  message: string;
}

export interface PongMessage {
  type: "pong";
}

/**
 * Union type of all signaling messages
 */
export type SignalingMessage =
  | OfferMessage
  | IceCandidateMessage
  | LeaveMessage
  | MuteMessage
  | StartRecordingMessage
  | StopRecordingMessage
  | PingMessage
  | RenegotiateAnswerMessage
  | AnswerMessage
  | RenegotiateMessage
  | ServerIceCandidateMessage
  | ParticipantJoinedMessage
  | ParticipantLeftMessage
  | TrackAddedMessage
  | TrackRemovedMessage
  | ParticipantMutedMessage
  | TranscriptionMessage
  | RoomInfoMessage
  | RecordingStartedMessage
  | RecordingStoppedMessage
  | SignalingErrorMessage
  | PongMessage;

/**
 * Signaling client configuration
 */
export interface SignalingClientConfig {
  /** Media server URL (e.g., wss://media.meet.surf/ws) */
  url: string;
  /** Room ID to join */
  roomId: string;
  /** User ID */
  userId: string;
  /** Display name (optional) */
  displayName?: string;
  /** Auto-reconnect on disconnect */
  autoReconnect?: boolean;
  /** Reconnect delay in ms */
  reconnectDelay?: number;
  /** Max reconnect attempts */
  maxReconnectAttempts?: number;
  /** Heartbeat interval in ms */
  heartbeatInterval?: number;
  /** Debug mode */
  debug?: boolean;
}

/**
 * Event handlers for signaling client
 */
export interface SignalingEventHandlers {
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: Error) => void;
  onAnswer?: (sdp: string) => void;
  /** Called when server sends a renegotiation offer (new tracks added) */
  onRenegotiate?: (sdp: string) => void;
  onServerIceCandidate?: (candidate: string, sdpMid?: string, sdpMLineIndex?: number) => void;
  onParticipantJoined?: (userId: string, displayName?: string) => void;
  onParticipantLeft?: (userId: string) => void;
  onTrackAdded?: (userId: string, trackId: string, trackType: string) => void;
  onTrackRemoved?: (userId: string, trackId: string) => void;
  onParticipantMuted?: (userId: string, trackType: string, muted: boolean) => void;
  onTranscription?: (userId: string, text: string, timestamp: number, isFinal: boolean) => void;
  onRoomInfo?: (roomId: string, participants: ParticipantInfo[]) => void;
  onRecordingStarted?: (recordingId: string) => void;
  onRecordingStopped?: (recordingId: string) => void;
  onSignalingError?: (code: string, message: string) => void;
}

const DEFAULT_CONFIG = {
  autoReconnect: true,
  reconnectDelay: 1000,
  maxReconnectAttempts: 10,
  heartbeatInterval: 25000,
  debug: false,
};

/**
 * Signaling Client for Shonen-Media server
 */
export class SignalingClient {
  private ws: WebSocket | null = null;
  private config: Required<SignalingClientConfig>;
  private handlers: SignalingEventHandlers = {};
  private reconnectAttempts = 0;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private isConnecting = false;

  constructor(config: SignalingClientConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config } as Required<SignalingClientConfig>;
  }

  /**
   * Set event handlers
   */
  setHandlers(handlers: SignalingEventHandlers): void {
    this.handlers = { ...this.handlers, ...handlers };
  }

  /**
   * Connect to media server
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
        // Build WebSocket URL with query params matching Shonen-Media's WsParams
        const url = new URL(this.config.url);
        url.searchParams.set("roomId", this.config.roomId);
        url.searchParams.set("userId", this.config.userId);
        if (this.config.displayName) {
          url.searchParams.set("displayName", this.config.displayName);
        }

        this.log(`Connecting to ${url.toString()}`);
        this.ws = new WebSocket(url.toString());

        this.ws.onopen = () => {
          this.isConnecting = false;
          this.reconnectAttempts = 0;
          this.log("Connected to media server");

          // Start heartbeat
          this.startHeartbeat();

          this.handlers.onOpen?.();
          resolve();
        };

        this.ws.onclose = () => {
          this.isConnecting = false;
          this.log("Disconnected from media server");
          this.stopHeartbeat();

          this.handlers.onClose?.();

          // Auto-reconnect
          if (this.config.autoReconnect && this.reconnectAttempts < this.config.maxReconnectAttempts) {
            this.scheduleReconnect();
          }
        };

        this.ws.onerror = (event) => {
          this.isConnecting = false;
          const error = new Error("WebSocket error");
          this.log("WebSocket error", event);

          this.handlers.onError?.(error);
          reject(error);
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data as string);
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
    // Send leave message first
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendLeave();
    }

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
  }

  /**
   * Send SDP offer
   */
  sendOffer(sdp: string): void {
    this.send({ type: "offer", sdp });
  }

  /**
   * Send ICE candidate
   */
  sendIceCandidate(candidate: string, sdpMid?: string, sdpMLineIndex?: number): void {
    this.send({
      type: "ice_candidate",
      candidate,
      sdpMid,
      sdpMLineIndex,
    });
  }

  /**
   * Send renegotiation answer (response to server's renegotiate offer)
   */
  sendRenegotiateAnswer(sdp: string): void {
    this.send({ type: "renegotiate_answer", sdp });
  }

  /**
   * Send leave message
   */
  sendLeave(): void {
    this.send({ type: "leave" });
  }

  /**
   * Send mute/unmute message
   */
  sendMute(trackType: "audio" | "video", muted: boolean): void {
    this.send({
      type: "mute",
      track_type: trackType,
      muted,
    });
  }

  /**
   * Start recording
   */
  startRecording(): void {
    this.send({ type: "start_recording" });
  }

  /**
   * Stop recording
   */
  stopRecording(recordingId: string): void {
    this.send({
      type: "stop_recording",
      recording_id: recordingId,
    });
  }

  /**
   * Send ping
   */
  ping(): void {
    this.send({ type: "ping" });
  }

  /**
   * Get connection state
   */
  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * Handle incoming message
   */
  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data) as SignalingMessage;
      this.log("Received message", message);

      switch (message.type) {
        case "answer":
          this.handlers.onAnswer?.(message.sdp);
          break;

        case "renegotiate":
          this.handlers.onRenegotiate?.(message.sdp);
          break;

        case "server_ice_candidate":
          this.handlers.onServerIceCandidate?.(
            message.candidate,
            message.sdpMid,
            message.sdpMLineIndex
          );
          break;

        case "participant_joined":
          this.handlers.onParticipantJoined?.(message.user_id, message.display_name);
          break;

        case "participant_left":
          this.handlers.onParticipantLeft?.(message.user_id);
          break;

        case "track_added":
          this.handlers.onTrackAdded?.(message.user_id, message.track_id, message.track_type);
          break;

        case "track_removed":
          this.handlers.onTrackRemoved?.(message.user_id, message.track_id);
          break;

        case "participant_muted":
          this.handlers.onParticipantMuted?.(message.user_id, message.track_type, message.muted);
          break;

        case "transcription":
          this.handlers.onTranscription?.(
            message.user_id,
            message.text,
            message.timestamp,
            message.is_final
          );
          break;

        case "room_info":
          this.handlers.onRoomInfo?.(message.room_id, message.participants);
          break;

        case "recording_started":
          this.handlers.onRecordingStarted?.(message.recording_id);
          break;

        case "recording_stopped":
          this.handlers.onRecordingStopped?.(message.recording_id);
          break;

        case "error":
          this.handlers.onSignalingError?.(message.code, message.message);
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
   * Send message to server
   */
  private send(message: SignalingMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
      this.log("Sent message", message);
    } else {
      this.log("Cannot send message, not connected");
    }
  }

  /**
   * Start heartbeat
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      this.ping();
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
      console.log(`[SignalingClient] ${message}`, data ?? "");
    }
  }
}

/**
 * Create a signaling client instance
 */
export function createSignalingClient(config: SignalingClientConfig): SignalingClient {
  return new SignalingClient(config);
}
