import { spawn } from "child_process"
import { calculateStats } from "../utils/stats"
import type { ComparisonResult, BenchmarkResult } from "../types"

async function measureStartup(
  command: string,
  args: string[],
  cwd: string,
  iterations: number = 10
): Promise<BenchmarkResult> {
  const times: number[] = []

  for (let i = 0; i < 3; i++) {
    await new Promise<void>((resolve) => {
      const proc = spawn(command, args, { cwd, stdio: "ignore" })
      setTimeout(() => {
        proc.kill()
        resolve()
      }, 2000)
    })
  }

  for (let i = 0; i < iterations; i++) {
    const start = performance.now()
    await new Promise<void>((resolve, reject) => {
      const proc = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "ignore"] })
      let output = ""

      proc.stdout.on("data", (data) => {
        output += data.toString()
        if (output.includes("running at") || output.includes("Uvicorn running")) {
          const duration = performance.now() - start
          times.push(duration)
          proc.kill()
          resolve()
        }
      })

      setTimeout(() => {
        proc.kill()
        reject(new Error("Startup timeout"))
      }, 10000)
    }).catch(() => {})
  }

  const stats = calculateStats(times)
  const totalMs = times.reduce((a, b) => a + b, 0)

  return {
    name: `${command} startup`,
    target: command === "bun" ? "ts" : "py",
    iterations: times.length,
    totalMs,
    avgMs: stats.avg,
    minMs: stats.min,
    maxMs: stats.max,
    p50Ms: stats.p50,
    p95Ms: stats.p95,
    p99Ms: stats.p99,
    opsPerSec: (times.length / totalMs) * 1000,
  }
}

export async function runStartupBenchmarks(): Promise<ComparisonResult[]> {
  const results: ComparisonResult[] = []

  const tsStartup = await measureStartup(
    "bun",
    ["run", "src/index.ts"],
    "/Users/admin/Documents/Surf-Meet/Surf-AI",
    5
  )

  const pyStartup = await measureStartup(
    "python3",
    ["-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "9999"],
    "/Users/admin/Documents/Surf-Meet/Surf-AI-Python",
    5
  )

  results.push({
    benchmark: "Server Startup",
    tsResult: tsStartup,
    pyResult: pyStartup,
    winner: tsStartup.avgMs < pyStartup.avgMs ? "ts" : "py",
    speedupFactor: pyStartup.avgMs / tsStartup.avgMs,
  })

  return results
}

