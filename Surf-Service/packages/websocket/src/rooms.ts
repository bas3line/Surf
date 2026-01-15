/**
 * Room Manager
 * High-level abstraction for managing rooms with WebSocket
 */

import type { WSServer } from "./server.js";
import type { WSMessage, WSClientInfo } from "./types.js";

/**
 * Room state
 */
export interface RoomState<T = unknown> {
  id: string;
  name: string;
  createdAt: Date;
  createdBy?: string;
  maxParticipants?: number;
  isLocked: boolean;
  metadata: T;
}

/**
 * Room participant
 */
export interface RoomParticipant {
  clientId: string;
  userId?: string;
  joinedAt: Date;
  role: "host" | "moderator" | "participant" | "viewer";
  metadata: Record<string, unknown>;
}

/**
 * Room events
 */
export interface RoomEvents<T = unknown> {
  onJoin?: (room: Room<T>, participant: RoomParticipant) => void;
  onLeave?: (room: Room<T>, participant: RoomParticipant) => void;
  onStateChange?: (room: Room<T>, oldState: RoomState<T>, newState: RoomState<T>) => void;
  onMessage?: (room: Room<T>, participant: RoomParticipant, message: unknown) => void;
}

/**
 * Room class
 */
export class Room<T = unknown> {
  private participants = new Map<string, RoomParticipant>();
  private events: RoomEvents<T>;
  private wsServer: WSServer;
  state: RoomState<T>;

  constructor(
    wsServer: WSServer,
    state: RoomState<T>,
    events: RoomEvents<T> = {}
  ) {
    this.wsServer = wsServer;
    this.state = state;
    this.events = events;
  }

  /**
   * Get room channel name
   */
  get channel(): string {
    return `room:${this.state.id}`;
  }

  /**
   * Get all participants
   */
  getParticipants(): RoomParticipant[] {
    return Array.from(this.participants.values());
  }

  /**
   * Get participant by client ID
   */
  getParticipant(clientId: string): RoomParticipant | undefined {
    return this.participants.get(clientId);
  }

  /**
   * Get participant count
   */
  get participantCount(): number {
    return this.participants.size;
  }

  /**
   * Check if room is full
   */
  get isFull(): boolean {
    return this.state.maxParticipants !== undefined &&
      this.participants.size >= this.state.maxParticipants;
  }

  /**
   * Add participant to room
   */
  join(clientInfo: WSClientInfo, role: RoomParticipant["role"] = "participant", metadata: Record<string, unknown> = {}): RoomParticipant | null {
    // Check if room is locked
    if (this.state.isLocked && role !== "host") {
      this.sendToClient(clientInfo.id, {
        type: "error",
        payload: { code: "ROOM_LOCKED", message: "Room is locked" },
      });
      return null;
    }

    // Check if room is full
    if (this.isFull && role !== "host") {
      this.sendToClient(clientInfo.id, {
        type: "error",
        payload: { code: "ROOM_FULL", message: "Room is full" },
      });
      return null;
    }

    const participant: RoomParticipant = {
      clientId: clientInfo.id,
      userId: clientInfo.userId,
      joinedAt: new Date(),
      role,
      metadata,
    };

    this.participants.set(clientInfo.id, participant);

    // Notify room
    this.broadcast({
      type: "presence",
      channel: this.channel,
      payload: {
        action: "join",
        userId: clientInfo.userId || clientInfo.id,
        role,
        metadata,
      },
    }, clientInfo.id);

    // Send current state to new participant
    this.sendToClient(clientInfo.id, {
      type: "message",
      channel: this.channel,
      payload: {
        type: "room:state",
        state: this.state,
        participants: this.getParticipants(),
      },
    });

    this.events.onJoin?.(this, participant);
    return participant;
  }

  /**
   * Remove participant from room
   */
  leave(clientId: string): void {
    const participant = this.participants.get(clientId);
    if (!participant) return;

    this.participants.delete(clientId);

    // Notify room
    this.broadcast({
      type: "presence",
      channel: this.channel,
      payload: {
        action: "leave",
        userId: participant.userId || clientId,
      },
    });

    this.events.onLeave?.(this, participant);
  }

  /**
   * Update room state
   */
  updateState(updates: Partial<RoomState<T>>): void {
    const oldState = { ...this.state };
    this.state = { ...this.state, ...updates };

    // Notify room
    this.broadcast({
      type: "message",
      channel: this.channel,
      payload: {
        type: "room:state:update",
        updates,
        state: this.state,
      },
    });

    this.events.onStateChange?.(this, oldState, this.state);
  }

  /**
   * Lock room
   */
  lock(): void {
    this.updateState({ isLocked: true });
  }

  /**
   * Unlock room
   */
  unlock(): void {
    this.updateState({ isLocked: false });
  }

  /**
   * Set participant role
   */
  setRole(clientId: string, role: RoomParticipant["role"]): boolean {
    const participant = this.participants.get(clientId);
    if (!participant) return false;

    participant.role = role;

    // Notify room
    this.broadcast({
      type: "message",
      channel: this.channel,
      payload: {
        type: "room:role:change",
        userId: participant.userId || clientId,
        role,
      },
    });

    return true;
  }

  /**
   * Kick participant
   */
  kick(clientId: string, reason?: string): boolean {
    const participant = this.participants.get(clientId);
    if (!participant) return false;

    // Notify kicked participant
    this.sendToClient(clientId, {
      type: "message",
      channel: this.channel,
      payload: {
        type: "room:kicked",
        reason,
      },
    });

    this.leave(clientId);
    return true;
  }

  /**
   * Broadcast message to room
   */
  broadcast(message: WSMessage, excludeClientId?: string): void {
    for (const participant of this.participants.values()) {
      if (participant.clientId === excludeClientId) continue;
      this.sendToClient(participant.clientId, message);
    }
  }

  /**
   * Send message to specific participant
   */
  sendToClient(clientId: string, message: WSMessage): boolean {
    return this.wsServer.sendToClient(clientId, message);
  }

  /**
   * Send message to specific user (all their connections)
   */
  sendToUser(userId: string, message: WSMessage): boolean {
    return this.wsServer.sendToUser(userId, message);
  }

  /**
   * Handle incoming message
   */
  handleMessage(clientId: string, message: unknown): void {
    const participant = this.participants.get(clientId);
    if (!participant) return;

    this.events.onMessage?.(this, participant, message);
  }
}

/**
 * Room Manager class
 */
export class RoomManager<T = unknown> {
  private rooms = new Map<string, Room<T>>();
  private wsServer: WSServer;
  private defaultEvents: RoomEvents<T>;

  constructor(wsServer: WSServer, defaultEvents: RoomEvents<T> = {}) {
    this.wsServer = wsServer;
    this.defaultEvents = defaultEvents;

    // Set up WebSocket handlers
    wsServer.setHandlers({
      onSubscribe: (client, channel) => {
        if (channel.startsWith("room:")) {
          const roomId = channel.replace("room:", "");
          const room = this.rooms.get(roomId);
          if (room) {
            room.join(client);
          }
        }
      },
      onUnsubscribe: (client, channel) => {
        if (channel.startsWith("room:")) {
          const roomId = channel.replace("room:", "");
          const room = this.rooms.get(roomId);
          if (room) {
            room.leave(client.id);
          }
        }
      },
      onDisconnect: (client) => {
        // Remove from all rooms
        for (const room of this.rooms.values()) {
          room.leave(client.id);
        }
      },
      onMessage: (client, message) => {
        if (message.channel?.startsWith("room:")) {
          const roomId = message.channel.replace("room:", "");
          const room = this.rooms.get(roomId);
          if (room) {
            room.handleMessage(client.id, message.payload);
          }
        }
      },
    });
  }

  /**
   * Create a new room
   */
  create(
    id: string,
    options: {
      name?: string;
      createdBy?: string;
      maxParticipants?: number;
      metadata?: T;
    } = {},
    events?: RoomEvents<T>
  ): Room<T> {
    const state: RoomState<T> = {
      id,
      name: options.name || id,
      createdAt: new Date(),
      createdBy: options.createdBy,
      maxParticipants: options.maxParticipants,
      isLocked: false,
      metadata: options.metadata || ({} as T),
    };

    const room = new Room<T>(this.wsServer, state, {
      ...this.defaultEvents,
      ...events,
    });

    this.rooms.set(id, room);
    return room;
  }

  /**
   * Get a room by ID
   */
  get(id: string): Room<T> | undefined {
    return this.rooms.get(id);
  }

  /**
   * Delete a room
   */
  delete(id: string): boolean {
    const room = this.rooms.get(id);
    if (!room) return false;

    // Kick all participants
    for (const participant of room.getParticipants()) {
      room.kick(participant.clientId, "Room closed");
    }

    this.rooms.delete(id);
    return true;
  }

  /**
   * Get all rooms
   */
  getAll(): Room<T>[] {
    return Array.from(this.rooms.values());
  }

  /**
   * Get room count
   */
  get count(): number {
    return this.rooms.size;
  }

  /**
   * Find rooms by predicate
   */
  find(predicate: (room: Room<T>) => boolean): Room<T>[] {
    return this.getAll().filter(predicate);
  }
}
