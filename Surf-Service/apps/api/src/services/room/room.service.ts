import { FullService } from "../base.service";

/**
 * Room Service
 * Manages room operations with full infrastructure capabilities
 * Uses FullService for events, caching, and circuit breaker support
 */
export class RoomService extends FullService {
  /**
   * Create a new room
   */
  async createRoom(name: string) {
    // Placeholder for future room creation logic
    // Emit room created event
    await this.emit("surf.room.created", { name }, {});

    return {
      success: true,
      message: "Room created successfully",
    };
  }
}

export const roomService = new RoomService();
