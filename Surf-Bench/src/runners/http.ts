import type { HttpBenchConfig, HttpBenchResult } from "../types"
import { calculateStats } from "../utils/stats"

export async function runHttpBenchmark(
  name: string,
  config: HttpBenchConfig,
  iterations: number = 1000
): Promise<HttpBenchResult> {
  const { url, method, headers = {}, body, warmupRequests = 50, concurrency = 10 } = config

  for (let i = 0; i < warmupRequests; i++) {
    await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => {})
  }

  const times: number[] = []
  let successCount = 0
  let errorCount = 0
  let bytesReceived = 0

  const runRequest = async (): Promise<number> => {
    const start = performance.now()
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...headers },
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await response.text()
      bytesReceived += data.length
      if (response.ok) successCount++
      else errorCount++
    } catch {
      errorCount++
    }
    return performance.now() - start
  }

  const totalStart = performance.now()

  for (let i = 0; i < iterations; i += concurrency) {
    const batch = Math.min(concurrency, iterations - i)
    const results = await Promise.all(Array.from({ length: batch }, runRequest))
    times.push(...results)
  }

  const totalMs = performance.now() - totalStart
  const stats = calculateStats(times)

  return {
    name,
    target: "both",
    iterations,
    totalMs,
    avgMs: stats.avg,
    minMs: stats.min,
    maxMs: stats.max,
    p50Ms: stats.p50,
    p95Ms: stats.p95,
    p99Ms: stats.p99,
    opsPerSec: (iterations / totalMs) * 1000,
    successCount,
    errorCount,
    bytesReceived,
    requestsPerSec: (iterations / totalMs) * 1000,
  }
}

export async function compareHttpEndpoints(
  name: string,
  tsUrl: string,
  pyUrl: string,
  config: Omit<HttpBenchConfig, "url">,
  iterations: number = 500
): Promise<{ ts: HttpBenchResult; py: HttpBenchResult }> {
  const ts = await runHttpBenchmark(`${name} (TS)`, { ...config, url: tsUrl }, iterations)
  const py = await runHttpBenchmark(`${name} (PY)`, { ...config, url: pyUrl }, iterations)
  return { ts, py }
}

