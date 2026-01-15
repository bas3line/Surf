export interface ChatMessage {
  role: "user" | "assistant" | "system"
  content: string
}

export interface ChatContext {
  meetingId?: string
  teamId?: string
  userId?: string
  previousMessages?: ChatMessage[]
  /** Whether to use supermemory for context enrichment */
  useMemory?: boolean
  /** Whether to store this conversation in memory */
  storeInMemory?: boolean
}

export interface ChatRequest {
  message: string
  context?: ChatContext
}

export interface ChatResponse {
  message: string
  usage?: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
  /** Whether memory context was used */
  memoryEnriched?: boolean
}
