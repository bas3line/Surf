export interface Recording {
  id: string
  meetingId: string
  teamId: string
  userId: string
  title: string
  duration: number
  fileUrl?: string
  transcript?: string
  summary?: string
  createdAt: string
  updatedAt: string
}

export interface CreateRecordingRequest {
  meetingId: string
  teamId: string
  userId: string
  title: string
  duration: number
  fileUrl?: string
  transcript?: string
}

export interface UpdateRecordingRequest {
  title?: string
  transcript?: string
  summary?: string
}

export interface QnARequest {
  recordingId: string
  question: string
  transcript: string
}

export interface QnAResponse {
  answer: string
  sources?: string[]
}

export interface EmailSummaryRequest {
  recordingId: string
  transcript: string
  recipientName?: string
  senderName?: string
}

export interface EmailSummaryResponse {
  subject: string
  body: string
}

export interface AudioSegment {
  startTime: number
  endTime?: number
}

export interface TrackMeta {
  participantId: string
  displayName: string
  hasAudio: boolean
  segments: AudioSegment[]
}

export interface TranscribeTracksRequest {
  callId: string
  recordingStartTime: number
  tracks: TrackMeta[]
}

export interface TranscriptSegment {
  speaker: string
  text: string
  timestamp?: number
  startTime?: number
  endTime?: number
}

export interface TranscribeTracksResponse {
  callId: string
  structuredTranscript: TranscriptSegment[]
  rawTranscripts: Record<string, string>
}
