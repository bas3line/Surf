import { compareHttpEndpoints } from "../runners/http"
import { displayComparison } from "../utils/display"
import type { ComparisonResult } from "../types"

const TS_BASE = "http://localhost:3001"
const PY_BASE = "http://localhost:3002"

export async function runHttpBenchmarks(apiKey: string): Promise<ComparisonResult[]> {
  const results: ComparisonResult[] = []
  const headers = { "x-api-key": apiKey }

  const health = await compareHttpEndpoints(
    "Health Check",
    `${TS_BASE}/health`,
    `${PY_BASE}/health`,
    { method: "GET" },
    500
  )
  results.push({
    benchmark: "GET /health",
    tsResult: health.ts,
    pyResult: health.py,
    winner: health.ts.avgMs < health.py.avgMs ? "ts" : "py",
    speedupFactor: health.py.avgMs / health.ts.avgMs,
  })

  const chatBody = { message: "Hello, how are you?" }
  try {
    const chat = await compareHttpEndpoints(
      "Chat API",
      `${TS_BASE}/api/chat`,
      `${PY_BASE}/api/chat`,
      { method: "POST", headers, body: chatBody },
      50
    )
    results.push({
      benchmark: "POST /api/chat",
      tsResult: chat.ts,
      pyResult: chat.py,
      winner: chat.ts.avgMs < chat.py.avgMs ? "ts" : "py",
      speedupFactor: chat.py.avgMs / chat.ts.avgMs,
    })
  } catch {
    console.log("  Skipping chat benchmark (requires AI API key)")
  }

  const summaryBody = { text: "This is a test meeting transcript. We discussed the roadmap for Q1 and assigned tasks to team members. John will handle the frontend, Jane will work on backend, and Bob will do testing." }
  try {
    const summary = await compareHttpEndpoints(
      "Summary API",
      `${TS_BASE}/api/notes/summary`,
      `${PY_BASE}/api/notes/summary`,
      { method: "POST", headers, body: summaryBody },
      20
    )
    results.push({
      benchmark: "POST /api/notes/summary",
      tsResult: summary.ts,
      pyResult: summary.py,
      winner: summary.ts.avgMs < summary.py.avgMs ? "ts" : "py",
      speedupFactor: summary.py.avgMs / summary.ts.avgMs,
    })
  } catch {
    console.log("  Skipping summary benchmark (requires AI API key)")
  }

  return results
}

