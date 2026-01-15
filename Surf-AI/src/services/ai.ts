import { config } from "../config"
import { supermemoryService } from "./supermemory"
import { getHttpClient, runBackground } from "../core"
import type {
  ChatMessage,
  ChatContext,
  SimpleMeetingNotes,
  MeetingTranscript,
  ActionItem,
} from "../types"

const NOTES_SYSTEM_PROMPT = `You are an AI assistant that generates structured meeting notes.
Analyze the transcript and return a JSON object with these fields:
- title: A concise meeting title
- summary: 2-3 paragraph summary
- keyPoints: Array of key discussion points
- actionItems: Array of {task, assignee, dueDate, priority}
- decisions: Array of decisions made
- nextSteps: Array of next steps
- topics: Array of {name, summary}
- highlights: Array of notable moments
- sentiment: Overall meeting sentiment (positive/neutral/negative)

Return ONLY valid JSON, no markdown.`

const COMPREHENSIVE_NOTES_PROMPT = `You are an AI assistant that generates comprehensive meeting notes.
Given a meeting transcript, create detailed notes including:
- A descriptive title based on the meeting content
- An executive summary (2-3 paragraphs)
- Key discussion points as bullet points
- Action items with assignees if mentioned
- Decisions that were made
- Next steps to follow up on
- Main topics discussed with brief summaries
- Notable highlights or important moments
- Overall sentiment of the meeting

Return the response as a valid JSON object with these exact fields:
{
  "title": string,
  "summary": string,
  "keyPoints": string[],
  "actionItems": [{task: string, assignee?: string, dueDate?: string, priority?: string}],
  "decisions": string[],
  "nextSteps": string[],
  "topics": [{name: string, summary?: string}],
  "highlights": string[],
  "sentiment": string
}

Return ONLY the JSON object, no markdown code blocks.`

const ACTION_ITEMS_SYSTEM_PROMPT = `You are an AI assistant that extracts action items from text.
Identify all tasks, to-dos, and action items mentioned.
For each item, determine:
- The task description
- Who it's assigned to (if mentioned)
- Due date (if mentioned)
- Priority (low/medium/high based on context)

Return a JSON object with an "actionItems" array.
Return ONLY valid JSON, no markdown.`

const CHAT_SYSTEM_PROMPT = `You are Surf AI, a helpful assistant for the Surf video conferencing platform (meet.surf).
You help users with meeting-related tasks, answer questions about their meetings, and provide general assistance.
Be concise, helpful, and professional.

When provided with context from previous conversations or meetings, use that information to give more personalized and relevant responses.
Reference specific details from the context when applicable.`

const QNA_SYSTEM_PROMPT = `You are an AI assistant that answers questions about meeting transcripts.
Given a transcript and a question, provide a clear and accurate answer based on the content.
If the information isn't in the transcript, say so.
Be specific and cite relevant parts of the transcript when possible.`

const EMAIL_SUMMARY_PROMPT = `You are an AI assistant that generates professional email summaries of meetings.
Create an email that includes:
- A clear subject line
- A professional greeting
- Meeting highlights and key points
- Action items and next steps
- A professional closing

Return a JSON object with "subject" and "body" fields.
Return ONLY valid JSON, no markdown.`

interface LLMResponse {
  choices: Array<{
    message: {
      content: string
    }
    delta?: {
      content?: string
    }
  }>
  usage?: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
}

const http = getHttpClient("ai", {
  baseUrl: config.ai.baseUrl,
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.ai.apiKey}`,
  },
  timeout: 120_000,
})

class AIService {
  private model = "deepseek-ai/DeepSeek-V3-0324"

  private async chatCompletion(
    messages: ChatMessage[],
    options: { temperature?: number; maxTokens?: number } = {}
  ): Promise<LLMResponse> {
    return http.post<LLMResponse>("", {
      model: this.model,
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 4096,
    })
  }

  async *streamChatCompletion(
    messages: ChatMessage[],
    options: { temperature?: number; maxTokens?: number } = {}
  ): AsyncGenerator<string> {
    for await (const data of http.stream("", {
      model: this.model,
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 4096,
      stream: true,
    })) {
      try {
        const parsed = JSON.parse(data) as LLMResponse
        const content = parsed.choices?.[0]?.delta?.content
        if (content) yield content
      } catch {
        continue
      }
    }
  }

  private parseJSON<T>(content: string): T {
    let cleaned = content.trim()
    if (cleaned.startsWith("```json")) {
      cleaned = cleaned.slice(7)
    } else if (cleaned.startsWith("```")) {
      cleaned = cleaned.slice(3)
    }
    if (cleaned.endsWith("```")) {
      cleaned = cleaned.slice(0, -3)
    }
    return JSON.parse(cleaned.trim())
  }

  async generateMeetingNotes(transcript: MeetingTranscript): Promise<SimpleMeetingNotes> {
    const formattedTranscript = transcript.entries
      .map((e) => `${e.speaker}: ${e.text}`)
      .join("\n")

    const messages: ChatMessage[] = [
      { role: "system", content: NOTES_SYSTEM_PROMPT },
      { role: "user", content: `Generate meeting notes for this transcript:\n\n${formattedTranscript}` },
    ]

    const response = await this.chatCompletion(messages)
    const content = response.choices[0]?.message?.content || "{}"
    const notes = this.parseJSON<Omit<SimpleMeetingNotes, "createdAt">>(content)

    return {
      ...notes,
      createdAt: new Date().toISOString(),
    }
  }

  async generateComprehensiveNotes(transcript: string): Promise<SimpleMeetingNotes> {
    const messages: ChatMessage[] = [
      { role: "system", content: COMPREHENSIVE_NOTES_PROMPT },
      { role: "user", content: `Generate comprehensive meeting notes for this transcript:\n\n${transcript}` },
    ]

    const response = await this.chatCompletion(messages)
    const content = response.choices[0]?.message?.content || "{}"
    const notes = this.parseJSON<Omit<SimpleMeetingNotes, "createdAt">>(content)

    return {
      ...notes,
      createdAt: new Date().toISOString(),
    }
  }

  async generateQuickSummary(text: string): Promise<string> {
    const messages: ChatMessage[] = [
      {
        role: "system",
        content: "You are an AI that generates concise 2-3 sentence summaries. Be brief and capture the essence.",
      },
      { role: "user", content: `Summarize this in 2-3 sentences:\n\n${text}` },
    ]

    const response = await this.chatCompletion(messages, { maxTokens: 256 })
    return response.choices[0]?.message?.content || ""
  }

  async extractActionItems(text: string): Promise<ActionItem[]> {
    const messages: ChatMessage[] = [
      { role: "system", content: ACTION_ITEMS_SYSTEM_PROMPT },
      { role: "user", content: `Extract action items from this text:\n\n${text}` },
    ]

    const response = await this.chatCompletion(messages)
    const content = response.choices[0]?.message?.content || '{"actionItems":[]}'
    const result = this.parseJSON<{ actionItems: ActionItem[] }>(content)
    return result.actionItems || []
  }

  async chat(
    message: string,
    context?: ChatContext
  ): Promise<{ message: string; usage?: LLMResponse["usage"]; memoryEnriched?: boolean }> {
    let systemPrompt = CHAT_SYSTEM_PROMPT
    let memoryEnriched = false

    if (context?.useMemory !== false) {
      const memoryContext = await supermemoryService.getEnrichedContext(message, {
        userId: context?.userId,
        meetingId: context?.meetingId,
        teamId: context?.teamId,
        limit: 5,
      })

      if (memoryContext) {
        systemPrompt = `${CHAT_SYSTEM_PROMPT}\n\n${memoryContext}`
        memoryEnriched = true
      }
    }

    const messages: ChatMessage[] = [{ role: "system", content: systemPrompt }]

    if (context?.previousMessages) {
      messages.push(...context.previousMessages)
    }

    messages.push({ role: "user", content: message })

    const response = await this.chatCompletion(messages)
    const assistantMessage = response.choices[0]?.message?.content || ""

    if (context?.storeInMemory !== false && (context?.userId || context?.teamId)) {
      const conversationToStore = [
        ...(context?.previousMessages || []),
        { role: "user", content: message },
        { role: "assistant", content: assistantMessage },
      ]

      runBackground(async () => {
        await supermemoryService.storeConversation(conversationToStore, {
          userId: context?.userId,
          meetingId: context?.meetingId,
          teamId: context?.teamId,
        })
      })
    }

    return {
      message: assistantMessage,
      usage: response.usage,
      memoryEnriched,
    }
  }

  async *streamChat(message: string, context?: ChatContext): AsyncGenerator<string> {
    let systemPrompt = CHAT_SYSTEM_PROMPT

    if (context?.useMemory !== false) {
      const memoryContext = await supermemoryService.getEnrichedContext(message, {
        userId: context?.userId,
        meetingId: context?.meetingId,
        teamId: context?.teamId,
        limit: 5,
      })

      if (memoryContext) {
        systemPrompt = `${CHAT_SYSTEM_PROMPT}\n\n${memoryContext}`
      }
    }

    const messages: ChatMessage[] = [{ role: "system", content: systemPrompt }]

    if (context?.previousMessages) {
      messages.push(...context.previousMessages)
    }

    messages.push({ role: "user", content: message })

    let fullResponse = ""
    for await (const chunk of this.streamChatCompletion(messages)) {
      fullResponse += chunk
      yield chunk
    }

    if (context?.storeInMemory !== false && (context?.userId || context?.teamId)) {
      const conversationToStore = [
        ...(context?.previousMessages || []),
        { role: "user", content: message },
        { role: "assistant", content: fullResponse },
      ]

      runBackground(async () => {
        await supermemoryService.storeConversation(conversationToStore, {
          userId: context?.userId,
          meetingId: context?.meetingId,
          teamId: context?.teamId,
        })
      })
    }
  }

  async answerQuestion(transcript: string, question: string): Promise<string> {
    const messages: ChatMessage[] = [
      { role: "system", content: QNA_SYSTEM_PROMPT },
      {
        role: "user",
        content: `Transcript:\n${transcript}\n\nQuestion: ${question}`,
      },
    ]

    const response = await this.chatCompletion(messages)
    return response.choices[0]?.message?.content || ""
  }

  async generateEmailSummary(
    transcript: string,
    recipientName?: string,
    senderName?: string
  ): Promise<{ subject: string; body: string }> {
    const messages: ChatMessage[] = [
      { role: "system", content: EMAIL_SUMMARY_PROMPT },
      {
        role: "user",
        content: `Generate an email summary for this meeting transcript.
${recipientName ? `Recipient: ${recipientName}` : ""}
${senderName ? `Sender: ${senderName}` : ""}

Transcript:
${transcript}`,
      },
    ]

    const response = await this.chatCompletion(messages)
    const content = response.choices[0]?.message?.content || '{"subject":"Meeting Summary","body":""}'
    return this.parseJSON<{ subject: string; body: string }>(content)
  }

  async generateMeetingTitle(transcript: string): Promise<string> {
    const messages: ChatMessage[] = [
      {
        role: "system",
        content: "Generate a concise meeting title (5-10 words) based on the transcript. Return only the title.",
      },
      { role: "user", content: transcript.slice(0, 2000) },
    ]

    const response = await this.chatCompletion(messages, { maxTokens: 64 })
    return response.choices[0]?.message?.content?.trim() || "Meeting"
  }

  async generateAndStoreMeetingNotes(
    transcript: MeetingTranscript,
    options: {
      userId?: string
      meetingId?: string
      teamId?: string
    } = {}
  ): Promise<SimpleMeetingNotes> {
    const notes = await this.generateMeetingNotes(transcript)

    if (options.userId || options.teamId) {
      runBackground(async () => {
        await supermemoryService.storeMeetingNotes(notes, options)
      })
    }

    return notes
  }

  async answerQuestionWithMemory(
    question: string,
    options: {
      transcript?: string
      userId?: string
      meetingId?: string
      teamId?: string
    } = {}
  ): Promise<string> {
    const memoryContext = await supermemoryService.getEnrichedContext(question, {
      userId: options.userId,
      meetingId: options.meetingId,
      teamId: options.teamId,
      limit: 5,
    })

    let fullContext = ""
    if (options.transcript) {
      fullContext += `Current Transcript:\n${options.transcript}\n\n`
    }
    if (memoryContext) {
      fullContext += `${memoryContext}\n\n`
    }

    const messages: ChatMessage[] = [
      { role: "system", content: QNA_SYSTEM_PROMPT },
      {
        role: "user",
        content: fullContext
          ? `Context:\n${fullContext}\nQuestion: ${question}`
          : `Question: ${question}`,
      },
    ]

    const response = await this.chatCompletion(messages)
    return response.choices[0]?.message?.content || ""
  }

  async addToMemory(
    content: string,
    options: {
      userId?: string
      meetingId?: string
      teamId?: string
      metadata?: Record<string, unknown>
    } = {}
  ): Promise<{ success: boolean; id?: string }> {
    const containerTags: string[] = []
    if (options.userId) containerTags.push(`user_${options.userId}`)
    if (options.meetingId) containerTags.push(`meeting_${options.meetingId}`)
    if (options.teamId) containerTags.push(`team_${options.teamId}`)

    const result = await supermemoryService.addMemory(content, {
      containerTags,
      userId: options.userId,
      metadata: options.metadata,
    })

    return {
      success: result.status !== "failed",
      id: result.id || undefined,
    }
  }

  async searchMemories(
    query: string,
    options: {
      userId?: string
      teamId?: string
      limit?: number
    } = {}
  ) {
    const containerTag = options.userId
      ? `user_${options.userId}`
      : options.teamId
        ? `team_${options.teamId}`
        : undefined

    return supermemoryService.searchMemories(query, {
      limit: options.limit ?? 10,
      containerTag,
      rerank: true,
    })
  }
}

export const aiService = new AIService()
