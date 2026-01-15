import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import { z } from "zod"
import { aiService } from "../services/ai"
import { transcriptionService } from "../services/transcription"
import type { Recording, TrackMeta } from "../types"

const recordings = new Map<string, Recording>()

const createRecordingSchema = z.object({
  meetingId: z.string(),
  teamId: z.string(),
  userId: z.string(),
  title: z.string(),
  duration: z.number(),
  fileUrl: z.string().optional(),
  transcript: z.string().optional(),
})

const updateRecordingSchema = z.object({
  title: z.string().optional(),
  transcript: z.string().optional(),
  summary: z.string().optional(),
})

const qnaSchema = z.object({
  recordingId: z.string(),
  question: z.string().min(1, "question is required"),
  transcript: z.string().min(1, "transcript is required"),
})

const emailSummarySchema = z.object({
  recordingId: z.string(),
  transcript: z.string().min(1, "transcript is required"),
  recipientName: z.string().optional(),
  senderName: z.string().optional(),
})

export const recordingsRoutes = new Hono()
  // Create recording
  .post("/", zValidator("json", createRecordingSchema), async (c) => {
    const body = c.req.valid("json")
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const recording: Recording = {
      id,
      meetingId: body.meetingId,
      teamId: body.teamId,
      userId: body.userId,
      title: body.title,
      duration: body.duration,
      fileUrl: body.fileUrl,
      transcript: body.transcript,
      createdAt: now,
      updatedAt: now,
    }
    recordings.set(id, recording)
    return c.json({ success: true, data: recording }, 201)
  })
  // Get recording by ID
  .get("/:id", async (c) => {
    const id = c.req.param("id")
    const recording = recordings.get(id)
    if (!recording) {
      return c.json({ success: false, error: "Recording not found" }, 404)
    }
    return c.json({ success: true, data: recording })
  })
  // Update recording
  .patch("/:id", zValidator("json", updateRecordingSchema), async (c) => {
    const id = c.req.param("id")
    const recording = recordings.get(id)
    if (!recording) {
      return c.json({ success: false, error: "Recording not found" }, 404)
    }
    const body = c.req.valid("json")
    if (body.title !== undefined) recording.title = body.title
    if (body.transcript !== undefined) recording.transcript = body.transcript
    if (body.summary !== undefined) recording.summary = body.summary
    recording.updatedAt = new Date().toISOString()
    return c.json({ success: true, data: recording })
  })
  // Delete recording
  .delete("/:id", async (c) => {
    const id = c.req.param("id")
    if (!recordings.delete(id)) {
      return c.json({ success: false, error: "Recording not found" }, 404)
    }
    return c.json({ success: true, data: { deleted: true } })
  })
  // Summarize recording
  .post("/:id/summarize", async (c) => {
    const id = c.req.param("id")
    const recording = recordings.get(id)
    if (!recording) {
      return c.json({ success: false, error: "Recording not found" }, 404)
    }
    if (!recording.transcript) {
      return c.json({ success: false, error: "Recording has no transcript" }, 400)
    }
    const summary = await aiService.generateQuickSummary(recording.transcript)
    recording.summary = summary
    recording.updatedAt = new Date().toISOString()
    return c.json({ success: true, data: { summary } })
  })
  // Get recordings by user
  .get("/user/:userId", async (c) => {
    const userId = c.req.param("userId")
    const userRecordings = Array.from(recordings.values()).filter((r) => r.userId === userId)
    return c.json({ success: true, data: userRecordings })
  })
  // Get recordings by team
  .get("/team/:teamId", async (c) => {
    const teamId = c.req.param("teamId")
    const teamRecordings = Array.from(recordings.values()).filter((r) => r.teamId === teamId)
    return c.json({ success: true, data: teamRecordings })
  })
  // Get recording by meeting
  .get("/meeting/:meetingId", async (c) => {
    const meetingId = c.req.param("meetingId")
    const meetingRecording = Array.from(recordings.values()).find((r) => r.meetingId === meetingId)
    if (!meetingRecording) {
      return c.json({ success: false, error: "Recording not found" }, 404)
    }
    return c.json({ success: true, data: meetingRecording })
  })
  // Q&A
  .post("/qna", zValidator("json", qnaSchema), async (c) => {
    const { question, transcript } = c.req.valid("json")
    const answer = await aiService.answerQuestion(transcript, question)
    return c.json({ success: true, data: { answer } })
  })
  // Email summary
  .post("/email-summary", zValidator("json", emailSummarySchema), async (c) => {
    const { transcript, recipientName, senderName } = c.req.valid("json")
    const email = await aiService.generateEmailSummary(transcript, recipientName, senderName)
    return c.json({ success: true, data: email })
  })
  // Transcribe tracks
  .post("/transcribe-tracks", async (c) => {
    const formData = await c.req.formData()
    const callId = formData.get("callId") as string
    const recordingStartTime = Number(formData.get("recordingStartTime")) || Date.now()
    const tracksJson = formData.get("tracks") as string

    if (!callId || !tracksJson) {
      return c.json({ success: false, error: "callId and tracks are required" }, 400)
    }

    const tracks: TrackMeta[] = JSON.parse(tracksJson)
    const audioFiles = new Map<string, Uint8Array>()

    for (const track of tracks) {
      const audioFile = formData.get(`audio_${track.participantId}`) as File | null
      if (audioFile) {
        const buffer = await audioFile.arrayBuffer()
        audioFiles.set(track.participantId, new Uint8Array(buffer))
      }
    }

    const result = await transcriptionService.transcribeMultipleTracks(
      callId,
      recordingStartTime,
      tracks,
      audioFiles
    )

    await transcriptionService.postTranscriptToBackend(callId, result)

    return c.json({ success: true, data: result })
  })
