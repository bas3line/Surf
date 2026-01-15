import { config } from "../config"
import { getHttpClient } from "../core"
import type { ChatMessage, SimpleMeetingNotes } from "../types"

interface MemoryResult {
  id?: string
  status: "success" | "pending" | "failed"
  message?: string
}

interface SearchResult {
  memories: Array<{
    id: string
    content: string
    score: number
    metadata?: Record<string, unknown>
  }>
  profile?: {
    summary?: string
    interests?: string[]
  }
}

interface MemoryOptions {
  containerTags?: string[]
  userId?: string
  metadata?: Record<string, unknown>
}

interface SearchOptions {
  limit?: number
  containerTag?: string
  rerank?: boolean
  includeProfile?: boolean
}

interface ContextOptions {
  userId?: string
  meetingId?: string
  teamId?: string
  limit?: number
}

const http = getHttpClient("supermemory", {
  baseUrl: config.supermemory.baseUrl,
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.supermemory.apiKey}`,
  },
  timeout: 30_000,
})

class SupermemoryService {
  private isConfigured(): boolean {
    return Boolean(config.supermemory.apiKey)
  }

  async addMemory(content: string, options: MemoryOptions = {}): Promise<MemoryResult> {
    if (!this.isConfigured()) {
      return { status: "failed", message: "Supermemory not configured" }
    }

    try {
      const result = await http.post<MemoryResult>("/v3/memories", {
        content,
        containerTags: options.containerTags,
        metadata: {
          ...options.metadata,
          userId: options.userId,
          source: "surf-ai",
          timestamp: new Date().toISOString(),
        },
      })
      return result
    } catch (error) {
      console.error("[Supermemory] Add memory error:", error)
      return { status: "failed", message: error instanceof Error ? error.message : "Unknown error" }
    }
  }

  async searchMemories(query: string, options: SearchOptions = {}): Promise<SearchResult> {
    if (!this.isConfigured()) {
      return { memories: [] }
    }

    try {
      const params = new URLSearchParams({
        q: query,
        limit: String(options.limit ?? 10),
      })
      if (options.containerTag) params.set("containerTag", options.containerTag)
      if (options.rerank) params.set("rerank", "true")
      if (options.includeProfile) params.set("includeProfile", "true")

      return await http.get<SearchResult>(`/v3/memories/search?${params}`)
    } catch (error) {
      console.error("[Supermemory] Search error:", error)
      return { memories: [] }
    }
  }

  async getEnrichedContext(query: string, options: ContextOptions = {}): Promise<string | null> {
    if (!this.isConfigured()) return null

    const containerTag = options.userId
      ? `user_${options.userId}`
      : options.teamId
        ? `team_${options.teamId}`
        : undefined

    try {
      const result = await this.searchMemories(query, {
        limit: options.limit ?? 5,
        containerTag,
        rerank: true,
        includeProfile: true,
      })

      if (!result.memories.length && !result.profile) return null

      const parts: string[] = []

      if (result.profile?.summary) {
        parts.push(`User Profile:\n${result.profile.summary}`)
      }

      if (result.memories.length > 0) {
        const relevantMemories = result.memories
          .filter((m) => m.score > 0.5)
          .slice(0, 5)
          .map((m) => `- ${m.content.slice(0, 500)}`)
          .join("\n")

        if (relevantMemories) {
          parts.push(`Relevant Context from Previous Conversations:\n${relevantMemories}`)
        }
      }

      return parts.length > 0 ? parts.join("\n\n") : null
    } catch (error) {
      console.error("[Supermemory] Get context error:", error)
      return null
    }
  }

  async storeConversation(
    messages: ChatMessage[] | Array<{ role: string; content: string }>,
    options: ContextOptions = {}
  ): Promise<MemoryResult> {
    if (!this.isConfigured() || messages.length === 0) {
      return { status: "failed", message: "Not configured or empty messages" }
    }

    const containerTags: string[] = []
    if (options.userId) containerTags.push(`user_${options.userId}`)
    if (options.meetingId) containerTags.push(`meeting_${options.meetingId}`)
    if (options.teamId) containerTags.push(`team_${options.teamId}`)

    const conversationText = messages
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
      .join("\n\n")

    return this.addMemory(conversationText, {
      containerTags,
      userId: options.userId,
      metadata: {
        type: "conversation",
        meetingId: options.meetingId,
        teamId: options.teamId,
        messageCount: messages.length,
      },
    })
  }

  async storeMeetingNotes(
    notes: SimpleMeetingNotes,
    options: ContextOptions = {}
  ): Promise<MemoryResult> {
    if (!this.isConfigured()) {
      return { status: "failed", message: "Supermemory not configured" }
    }

    const containerTags: string[] = []
    if (options.userId) containerTags.push(`user_${options.userId}`)
    if (options.meetingId) containerTags.push(`meeting_${options.meetingId}`)
    if (options.teamId) containerTags.push(`team_${options.teamId}`)

    const notesContent = this.formatNotesForStorage(notes)

    return this.addMemory(notesContent, {
      containerTags,
      userId: options.userId,
      metadata: {
        type: "meeting_notes",
        meetingId: options.meetingId,
        teamId: options.teamId,
        title: notes.title,
        sentiment: notes.sentiment,
        actionItemCount: notes.actionItems?.length ?? 0,
      },
    })
  }

  private formatNotesForStorage(notes: SimpleMeetingNotes): string {
    const parts: string[] = []

    if (notes.title) parts.push(`Meeting: ${notes.title}`)
    if (notes.summary) parts.push(`Summary: ${notes.summary}`)

    if (notes.keyPoints?.length) {
      parts.push(`Key Points:\n${notes.keyPoints.map((p) => `- ${p}`).join("\n")}`)
    }

    if (notes.decisions?.length) {
      parts.push(`Decisions:\n${notes.decisions.map((d) => `- ${d}`).join("\n")}`)
    }

    if (notes.actionItems?.length) {
      const items = notes.actionItems.map((a) => {
        const assignee = a.assignee ? ` (assigned to ${a.assignee})` : ""
        return `- ${a.task}${assignee}`
      })
      parts.push(`Action Items:\n${items.join("\n")}`)
    }

    if (notes.nextSteps?.length) {
      parts.push(`Next Steps:\n${notes.nextSteps.map((s) => `- ${s}`).join("\n")}`)
    }

    return parts.join("\n\n")
  }

  async deleteMemory(id: string): Promise<boolean> {
    if (!this.isConfigured()) return false

    try {
      await http.request(`/v3/memories/${id}`, { method: "DELETE" })
      return true
    } catch (error) {
      console.error("[Supermemory] Delete error:", error)
      return false
    }
  }

  async getMemoryStats(containerTag?: string): Promise<{ count: number; lastUpdated?: string }> {
    if (!this.isConfigured()) {
      return { count: 0 }
    }

    try {
      const params = containerTag ? `?containerTag=${containerTag}` : ""
      return await http.get<{ count: number; lastUpdated?: string }>(`/v3/memories/stats${params}`)
    } catch (error) {
      console.error("[Supermemory] Stats error:", error)
      return { count: 0 }
    }
  }
}

export const supermemoryService = new SupermemoryService()
