import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import { z } from "zod"
import { aiService } from "../services/ai"

const transcriptEntrySchema = z.object({
  speaker: z.string(),
  text: z.string(),
  timestamp: z.number().optional(),
})

const meetingTranscriptSchema = z.object({
  entries: z.array(transcriptEntrySchema),
  meetingId: z.string().optional(),
  title: z.string().optional(),
  duration: z.number().optional(),
})

const simpleTranscriptSchema = z.object({
  transcript: z.string().min(1, "transcript is required"),
  meetingId: z.string().optional(),
})

const structuredTranscriptSchema = z.object({
  transcript: meetingTranscriptSchema,
  meetingId: z.string().optional(),
})

const summarySchema = z.object({
  text: z.string().min(1, "text is required"),
})

const actionItemsSchema = z.object({
  text: z.string().min(1, "text is required"),
})

export const notesRoutes = new Hono()
  .post("/generate", zValidator("json", simpleTranscriptSchema), async (c) => {
    const { transcript } = c.req.valid("json")
    const notes = await aiService.generateComprehensiveNotes(transcript)
    return c.json({ success: true, data: notes })
  })
  .post("/generate-structured", zValidator("json", structuredTranscriptSchema), async (c) => {
    const { transcript } = c.req.valid("json")
    const notes = await aiService.generateMeetingNotes(transcript)
    return c.json({ success: true, data: notes })
  })
  .post("/summary", zValidator("json", summarySchema), async (c) => {
    const { text } = c.req.valid("json")
    const summary = await aiService.generateQuickSummary(text)
    return c.json({ success: true, data: { summary } })
  })
  .post("/action-items", zValidator("json", actionItemsSchema), async (c) => {
    const { text } = c.req.valid("json")
    const actionItems = await aiService.extractActionItems(text)
    return c.json({ success: true, data: { actionItems } })
  })
