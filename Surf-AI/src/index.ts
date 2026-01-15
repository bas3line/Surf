import { Hono } from "hono"
import { cors } from "hono/cors"
import { timingSafeEqual } from "crypto"
import { config } from "./config"
import { notesRoutes, chatRoutes, memoryRoutes, recordingsRoutes } from "./routes"
import { connectionManager, type ClientData } from "./websocket/manager"
import { getTaskStats } from "./core"

const WORKER_ID = Number(Bun.env.WORKER_ID ?? 0)
const PID = process.pid

const app = new Hono()

app.use(
  "*",
  cors({
    origin: config.corsOrigins,
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "x-api-key"],
  })
)

function secureCompare(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false
  const maxLength = Math.max(a.length, b.length)
  const aPadded = a.padEnd(maxLength, "\0")
  const bPadded = b.padEnd(maxLength, "\0")
  try {
    return timingSafeEqual(Buffer.from(aPadded), Buffer.from(bPadded)) && a.length === b.length
  } catch {
    return false
  }
}

app.use("*", async (c, next) => {
  const start = Bun.nanoseconds()
  await next()
  const elapsed = (Bun.nanoseconds() - start) / 1_000_000
  c.res.headers.set("X-Process-Time", `${elapsed.toFixed(3)}ms`)
  c.res.headers.set("X-Worker-ID", String(WORKER_ID))
  c.res.headers.set("X-Worker-PID", String(PID))
})

app.get("/", (c) =>
  c.json({
    status: "healthy",
    version: "2.0.0",
    service: "surf-ai",
    worker: WORKER_ID,
    pid: PID,
    tasks: getTaskStats(),
    connections: connectionManager.getClientCount(),
  })
)

app.get("/health", (c) =>
  c.json({
    status: "healthy",
    version: "2.0.0",
    service: "surf-ai",
    worker: WORKER_ID,
    pid: PID,
    tasks: getTaskStats(),
    connections: connectionManager.getClientCount(),
  })
)

app.use("/api/*", async (c, next) => {
  const apiKey = c.req.header("x-api-key") || c.req.header("authorization")?.replace("Bearer ", "")

  if (!config.adminApiKey) {
    console.error(`[W${WORKER_ID}] ADMIN_API_KEY not configured`)
    return c.json({ success: false, error: "Service not configured" }, 500)
  }

  if (!apiKey || !secureCompare(apiKey, config.adminApiKey)) {
    return c.json({ success: false, error: "Unauthorized - API key required" }, 401)
  }

  await next()
})

app.onError((err, c) => {
  console.error(`[W${WORKER_ID}] Request error:`, err)
  return c.json(
    {
      success: false,
      error: err instanceof Error ? err.message : "Internal server error",
    },
    500
  )
})

app.route("/api/notes", notesRoutes)
app.route("/api/chat", chatRoutes)
app.route("/api/memory", memoryRoutes)
app.route("/api/recordings", recordingsRoutes)

app.notFound((c) => c.json({ success: false, error: "Not found" }, 404))

const server = Bun.serve<ClientData>({
  port: config.port,
  hostname: config.host,
  reusePort: true,

  fetch(req, server) {
    const url = new URL(req.url)

    if (url.pathname === "/ws") {
      const apiKey = url.searchParams.get("api_key") || req.headers.get("x-api-key")

      if (!config.adminApiKey) {
        return new Response("Service not configured", { status: 500 })
      }

      if (!apiKey || !secureCompare(apiKey, config.adminApiKey)) {
        return new Response("Unauthorized - API key required", { status: 401 })
      }

      const userId = url.searchParams.get("user_id")
      const teamId = url.searchParams.get("team_id")
      const meetingId = url.searchParams.get("meeting_id")

      if (!userId || !/^[a-zA-Z0-9_-]{1,64}$/.test(userId)) {
        return new Response("Invalid or missing user_id", { status: 400 })
      }

      const upgraded = server.upgrade(req, {
        data: {
          id: crypto.randomUUID(),
          userId: userId,
          teamId: teamId ?? undefined,
          meetingId: meetingId ?? undefined,
        },
      })

      if (upgraded) return undefined
      return new Response("WebSocket upgrade failed", { status: 400 })
    }

    return app.fetch(req)
  },

  websocket: {
    open(ws) {
      connectionManager.addClient(ws, ws.data.id, ws.data)
      console.log(`[W${WORKER_ID}] WebSocket connected: ${ws.data.id}`)
    },

    message(ws, message) {
      try {
        const data = JSON.parse(message.toString())

        if (data.type === "ping") {
          ws.send(JSON.stringify({ type: "pong", timestamp: Date.now(), worker: WORKER_ID }))
        }
      } catch (error) {
        console.error(`[W${WORKER_ID}] WebSocket message error:`, error)
      }
    },

    close(ws) {
      connectionManager.removeClient(ws.data.id)
      console.log(`[W${WORKER_ID}] WebSocket disconnected: ${ws.data.id}`)
    },
  },
})

console.log(`[W${WORKER_ID}] Surf AI running at http://${config.host}:${config.port} (PID: ${PID})`)

export { server, app }
