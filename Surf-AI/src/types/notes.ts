export interface TranscriptEntry {
  speaker: string
  text: string
  timestamp?: number
}

export interface MeetingTranscript {
  entries: TranscriptEntry[]
  meetingId?: string
  title?: string
  duration?: number
}

export interface ActionItem {
  task: string
  assignee?: string
  dueDate?: string
  priority?: "low" | "medium" | "high"
  completed?: boolean
}

export interface Topic {
  name: string
  duration?: number
  summary?: string
}

export interface MeetingNotes {
  title: string
  summary: string
  keyPoints: string[]
  actionItems: ActionItem[]
  decisions: string[]
  topics: Topic[]
  sentiment?: string
  createdAt: string
}

export interface SimpleMeetingNotes {
  title: string
  summary: string
  keyPoints: string[]
  actionItems: ActionItem[]
  decisions: string[]
  nextSteps: string[]
  topics: Topic[]
  highlights: string[]
  sentiment: string
  createdAt: string
}

export interface SimpleTranscriptRequest {
  transcript: string
  meetingId?: string
}

export interface StructuredTranscriptRequest {
  transcript: MeetingTranscript
  meetingId?: string
}

export interface SummaryRequest {
  text: string
}

export interface ActionItemsRequest {
  text: string
}

export interface ActionItemsOutput {
  actionItems: ActionItem[]
}
