import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import { z } from "zod"
import { aiService } from "../services/ai"
import { supermemoryService } from "../services/supermemory"

const addMemorySchema = z.object({
  content: z.string().min(1, "content is required"),
  userId: z.string().optional(),
  meetingId: z.string().optional(),
  teamId: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
})

const searchMemorySchema = z.object({
  query: z.string().min(1, "query is required"),
  userId: z.string().optional(),
  teamId: z.string().optional(),
  limit: z.number().int().positive().optional(),
})

export const memoryRoutes = new Hono()
  .post("/", zValidator("json", addMemorySchema), async (c) => {
    const body = c.req.valid("json")
    const result = await aiService.addToMemory(body.content, {
      userId: body.userId,
      meetingId: body.meetingId,
      teamId: body.teamId,
      metadata: body.metadata,
    })
    return c.json({ success: true, data: result })
  })
  .post("/search", zValidator("json", searchMemorySchema), async (c) => {
    const body = c.req.valid("json")
    const results = await aiService.searchMemories(body.query, {
      userId: body.userId,
      teamId: body.teamId,
      limit: body.limit,
    })
    return c.json({
      success: true,
      data: {
        results: results.results.map((r) => ({
          id: r.id,
          content: r.content,
          score: r.score,
          title: r.title,
          metadata: r.metadata,
        })),
        total: results.total,
      },
    })
  })
  .post("/context", zValidator("json", searchMemorySchema), async (c) => {
    const body = c.req.valid("json")
    const context = await supermemoryService.getEnrichedContext(body.query, {
      userId: body.userId,
      teamId: body.teamId,
      limit: body.limit ?? 5,
    })
    return c.json({
      success: true,
      data: {
        context,
        hasContext: !!context,
      },
    })
  })
