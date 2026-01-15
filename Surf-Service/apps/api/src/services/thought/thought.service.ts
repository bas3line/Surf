import { sendToDiscordWebhook } from "@/lib/discord";
import { env } from "@/config/env";
import { BaseService } from "../base.service";

/**
 * Thought Service
 * Handles user feedback submission to Discord
 * Uses BaseService for base infrastructure
 */
export class ThoughtService extends BaseService {
  /**
   * Create a new thought/feedback
   */
  async createThought(data: {
    description: string;
    type: "thoughts" | "bug" | "feature" | "improvement" | "other";
    user: {
      id: string;
      email: string;
      name?: string;
    };
  }) {
    const { description, type, user } = data;

    sendToDiscordWebhook(
      type,
      description,
      user,
      env.DISCORD_URL
    );

    return { message: "Feedback submitted successfully" };
  }
}

export const thoughtService = new ThoughtService();
