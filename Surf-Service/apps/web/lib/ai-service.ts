/**
 * AI Service Client
 * Connects to the Surf AI Service for AI-powered features
 */

const AI_SERVICE_URL = process.env.NEXT_PUBLIC_AI_SERVICE_URL || "http://localhost:3001";

interface APIResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// ============================================================================
// Notes API
// ============================================================================

export interface Topic {
  name: string;
  duration: number;
  summary: string;
}

export interface Highlight {
  type: "decision" | "announcement" | "action" | "insight" | "question";
  title: string;
  description: string;
  importance: "high" | "medium" | "low";
}

export interface ActionItem {
  task: string;
  assignee?: string;
  dueDate?: string;
  priority: "high" | "medium" | "low";
}

export interface MeetingNotes {
  id: string;
  meetingId?: string;
  title: string;
  summary: string;
  keyPoints: string[];
  actionItems: ActionItem[];
  decisions: string[];
  nextSteps: string[];
  topics: Topic[];
  highlights: Highlight[];
  sentiment: "positive" | "neutral" | "negative";
  createdAt: string;
}

export interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
}

export const notesApi = {
  /**
   * Generate comprehensive meeting notes from a plain text transcript.
   * Returns summary, key points, action items, decisions, next steps, topics, highlights, and sentiment.
   */
  async generate(params: {
    transcript: string;
    meetingId?: string;
    title?: string;
    participants?: string[];
  }): Promise<MeetingNotes> {
    const response = await fetch(`${AI_SERVICE_URL}/api/notes/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const json: APIResponse<MeetingNotes> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Failed to generate notes");
    return json.data;
  },

  /**
   * Generate meeting notes from a structured transcript with speaker diarization.
   * Converts the structured transcript to plain text with speaker labels before generating.
   */
  async generateFromStructured(params: {
    structuredTranscript: TranscriptEntry[];
    meetingId?: string;
    title?: string;
    participants?: string[];
  }): Promise<MeetingNotes> {
    // Convert structured transcript to plain text with speaker labels
    const plainTextTranscript = params.structuredTranscript
      .map((entry) => `${entry.speaker}: ${entry.text}`)
      .join("\n");

    return this.generate({
      transcript: plainTextTranscript,
      meetingId: params.meetingId,
      title: params.title,
      participants: params.participants,
    });
  },

  /**
   * Generate a quick 2-3 sentence summary from transcript.
   */
  async getSummary(transcript: string): Promise<string> {
    const response = await fetch(`${AI_SERVICE_URL}/api/notes/summary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript }),
    });
    const json: APIResponse<{ summary: string }> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Failed to generate summary");
    return json.data.summary;
  },

  /**
   * Extract action items from text with task, assignee, due date, and priority.
   */
  async extractActions(text: string): Promise<ActionItem[]> {
    const response = await fetch(`${AI_SERVICE_URL}/api/notes/action-items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const json: APIResponse<{ actionItems: ActionItem[] }> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Failed to extract actions");
    return json.data.actionItems;
  },
};

// ============================================================================
// Recordings API
// ============================================================================

export interface Recording {
  id: string;
  meetingId: string;
  userId: string;
  title: string;
  duration: number;
  fileUrl: string;
  fileSize: number;
  thumbnailUrl?: string;
  transcript?: string;
  aiSummary?: string;
  createdAt: Date;
}

export const recordingsApi = {
  async create(params: {
    meetingId: string;
    userId: string;
    title: string;
    duration: number;
    fileUrl: string;
    fileSize: number;
    thumbnailUrl?: string;
    transcript?: string;
  }): Promise<Recording> {
    const response = await fetch(`${AI_SERVICE_URL}/api/recordings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const json: APIResponse<Recording> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Failed to create recording");
    return json.data;
  },

  async getById(recordingId: string): Promise<Recording> {
    const response = await fetch(`${AI_SERVICE_URL}/api/recordings/${recordingId}`);
    const json: APIResponse<Recording> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Recording not found");
    return json.data;
  },

  async getByUser(userId: string): Promise<Recording[]> {
    const response = await fetch(`${AI_SERVICE_URL}/api/recordings/user/${userId}`);
    const json: APIResponse<Recording[]> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Failed to get recordings");
    return json.data;
  },

  async getByMeeting(meetingId: string): Promise<Recording> {
    const response = await fetch(`${AI_SERVICE_URL}/api/recordings/meeting/${meetingId}`);
    const json: APIResponse<Recording> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Recording not found");
    return json.data;
  },

  async update(
    recordingId: string,
    updates: { title?: string; transcript?: string }
  ): Promise<Recording> {
    const response = await fetch(`${AI_SERVICE_URL}/api/recordings/${recordingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    const json: APIResponse<Recording> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Failed to update recording");
    return json.data;
  },

  async delete(recordingId: string): Promise<void> {
    const response = await fetch(`${AI_SERVICE_URL}/api/recordings/${recordingId}`, {
      method: "DELETE",
    });
    const json: APIResponse<void> = await response.json();
    if (!json.success) throw new Error(json.error || "Failed to delete recording");
  },

  async summarize(recordingId: string): Promise<Recording> {
    const response = await fetch(`${AI_SERVICE_URL}/api/recordings/${recordingId}/summarize`, {
      method: "POST",
    });
    const json: APIResponse<Recording> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Failed to generate summary");
    return json.data;
  },

  /**
   * Ask a question about a transcript and get an AI-powered answer.
   */
  async askQuestion(transcript: string, question: string): Promise<{ question: string; answer: string }> {
    const response = await fetch(`${AI_SERVICE_URL}/api/recordings/qna`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript, question }),
    });
    const json: APIResponse<{ question: string; answer: string }> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Failed to answer question");
    return json.data;
  },
};

// ============================================================================
// Chat API
// ============================================================================

export const chatApi = {
  async send(
    message: string,
    context?: { previousMessages?: { role: "user" | "assistant"; content: string }[] }
  ): Promise<string> {
    const response = await fetch(`${AI_SERVICE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, context }),
    });
    const json: APIResponse<{ response: string }> = await response.json();
    if (!json.success || !json.data) throw new Error(json.error || "Failed to get response");
    return json.data.response;
  },

  async *stream(
    message: string,
    context?: { previousMessages?: { role: "user" | "assistant"; content: string }[] }
  ): AsyncGenerator<string> {
    const response = await fetch(`${AI_SERVICE_URL}/api/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, context }),
    });

    if (!response.body) throw new Error("No response body");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.chunk) {
              yield data.chunk;
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }
  },
};

// ============================================================================
// WebSocket Connection
// ============================================================================

type WSMessageType =
  | "transcription:chunk"
  | "ai:processing"
  | "ai:complete"
  | "ai:error";

interface WSMessage {
  type: WSMessageType;
  payload: unknown;
  timestamp: number;
}

export class AIServiceWebSocket {
  private ws: WebSocket | null = null;
  private listeners: Map<WSMessageType, ((payload: unknown) => void)[]> = new Map();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const wsUrl = AI_SERVICE_URL.replace(/^http/, "ws");
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log("Connected to AI Service WebSocket");
        this.reconnectAttempts = 0;
        resolve();
      };

      this.ws.onmessage = (event) => {
        try {
          const message: WSMessage = JSON.parse(event.data);
          const listeners = this.listeners.get(message.type) || [];
          for (const listener of listeners) {
            listener(message.payload);
          }
        } catch (error) {
          console.error("Failed to parse WebSocket message:", error);
        }
      };

      this.ws.onclose = () => {
        console.log("Disconnected from AI Service WebSocket");
        this.tryReconnect();
      };

      this.ws.onerror = (error) => {
        console.error("WebSocket error:", error);
        reject(error);
      };
    });
  }

  private tryReconnect(): void {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
      console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})...`);
      setTimeout(() => this.connect(), delay);
    }
  }

  on(type: WSMessageType, callback: (payload: unknown) => void): () => void {
    const listeners = this.listeners.get(type) || [];
    listeners.push(callback);
    this.listeners.set(type, listeners);

    // Return unsubscribe function
    return () => {
      const currentListeners = this.listeners.get(type) || [];
      const index = currentListeners.indexOf(callback);
      if (index > -1) {
        currentListeners.splice(index, 1);
      }
    };
  }

  send(type: WSMessageType, payload: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type,
          payload,
          timestamp: Date.now(),
        })
      );
    } else {
      console.error("WebSocket is not connected");
    }
  }

  disconnect(): void {
    this.maxReconnectAttempts = 0; // Prevent reconnection
    this.ws?.close();
    this.ws = null;
  }
}

// Singleton instance
export const aiWebSocket = new AIServiceWebSocket();
