import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import { z } from "zod"
import { aiService } from "../services/ai"

const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string(),
})

const chatContextSchema = z.object({
  meetingId: z.string().optional(),
  teamId: z.string().optional(),
  userId: z.string().optional(),
  previousMessages: z.array(chatMessageSchema).optional(),
  useMemory: z.boolean().optional(),
  storeInMemory: z.boolean().optional(),
})

const chatRequestSchema = z.object({
  message: z.string().min(1, "message is required"),
  context: chatContextSchema.optional(),
})

export const chatRoutes = new Hono()
  .post("/", zValidator("json", chatRequestSchema), async (c) => {
    const { message, context } = c.req.valid("json")
    const response = await aiService.chat(message, context)
    return c.json({
      success: true,
      data: {
        message: response.message,
        usage: response.usage
          ? {
              promptTokens: response.usage.prompt_tokens,
              completionTokens: response.usage.completion_tokens,
              totalTokens: response.usage.total_tokens,
            }
          : undefined,
        memoryEnriched: response.memoryEnriched,
      },
    })
  })
  .post("/stream", zValidator("json", chatRequestSchema), async (c) => {
    const { message, context } = c.req.valid("json")

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()
        for await (const chunk of aiService.streamChat(message, context)) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: chunk })}\n\n`))
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"))
        controller.close()
      },
    })

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    })
  })
