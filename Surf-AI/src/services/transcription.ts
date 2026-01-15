import { config } from "../config"
import { getHttpClient, runConcurrent } from "../core"
import type { TrackMeta, TranscriptSegment, TranscribeTracksResponse } from "../types"

interface WhisperResponse {
  text: string
  segments?: Array<{
    start: number
    end: number
    text: string
  }>
}

const whisperHttp = getHttpClient("whisper", {
  baseUrl: config.ai.whisperEndpoint,
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.ai.apiKey}`,
  },
  timeout: 300_000,
})

const backendHttp = getHttpClient("backend", {
  baseUrl: config.meetBackendUrl,
  headers: {
    "Content-Type": "application/json",
    "x-api-key": config.adminApiKey,
  },
  timeout: 30_000,
})

class TranscriptionService {
  async transcribeAudio(audioUrl: string): Promise<string> {
    const response = await fetch(audioUrl)
    if (!response.ok) {
      throw new Error(`Failed to fetch audio: ${response.status}`)
    }
    const audioData = await response.arrayBuffer()
    return this.transcribeAudioBytes(new Uint8Array(audioData))
  }

  async transcribeAudioBytes(audioData: Uint8Array, format = "webm"): Promise<string> {
    const base64Audio = Buffer.from(audioData).toString("base64")

    const result = await whisperHttp.post<WhisperResponse>("", {
      audio: base64Audio,
      format,
      language: "en",
    })

    return result.text || ""
  }

  async transcribeMultipleTracks(
    callId: string,
    recordingStartTime: number,
    tracks: TrackMeta[],
    audioFiles: Map<string, Uint8Array>
  ): Promise<TranscribeTracksResponse> {
    const tracksToProcess = tracks.filter(
      (track) => track.hasAudio && audioFiles.has(track.participantId)
    )

    const results = await runConcurrent(
      tracksToProcess.map((track) => async () => {
        const audioData = audioFiles.get(track.participantId)!
        const transcript = await this.transcribeAudioBytes(audioData)
        return {
          participantId: track.participantId,
          displayName: track.displayName,
          transcript,
          segments: track.segments,
        }
      }),
      5
    )

    const structuredTranscript: TranscriptSegment[] = []
    const rawTranscripts: Record<string, string> = {}

    for (const result of results) {
      rawTranscripts[result.participantId] = result.transcript

      if (result.transcript.trim()) {
        structuredTranscript.push({
          speaker: result.displayName,
          text: result.transcript,
          timestamp: result.segments[0]?.startTime ?? 0,
        })
      }
    }

    structuredTranscript.sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0))

    return {
      callId,
      structuredTranscript,
      rawTranscripts,
    }
  }

  async postTranscriptToBackend(
    callId: string,
    transcript: TranscribeTracksResponse
  ): Promise<void> {
    try {
      await backendHttp.post(`/api/calls/${callId}/transcript`, transcript)
    } catch (error) {
      console.error(`[Transcription] Failed to post transcript: ${error}`)
    }
  }
}

export const transcriptionService = new TranscriptionService()
