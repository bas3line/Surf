import { spawn } from "child_process"
import type { BenchmarkResult } from "../types"
import { calculateStats } from "../utils/stats"

interface CodeBenchConfig {
  code: string
  iterations?: number
  timeout?: number
}

async function executeCode(
  runtime: "bun" | "python",
  code: string,
  timeout: number = 30000
): Promise<{ stdout: string; stderr: string; exitCode: number; durationMs: number }> {
  return new Promise((resolve) => {
    const start = performance.now()
    const args = runtime === "bun" ? ["-e", code] : ["-c", code]
    const proc = spawn(runtime === "bun" ? "bun" : "python3", args, {
      timeout,
      stdio: ["ignore", "pipe", "pipe"],
    })

    let stdout = ""
    let stderr = ""

    proc.stdout.on("data", (data) => (stdout += data.toString()))
    proc.stderr.on("data", (data) => (stderr += data.toString()))

    proc.on("close", (exitCode) => {
      resolve({
        stdout,
        stderr,
        exitCode: exitCode ?? 1,
        durationMs: performance.now() - start,
      })
    })

    proc.on("error", () => {
      resolve({
        stdout,
        stderr,
        exitCode: 1,
        durationMs: performance.now() - start,
      })
    })
  })
}

export async function benchmarkTsCode(
  name: string,
  config: CodeBenchConfig
): Promise<BenchmarkResult> {
  const { code, iterations = 100, timeout = 30000 } = config
  const times: number[] = []

  for (let i = 0; i < 5; i++) {
    await executeCode("bun", code, timeout)
  }

  const totalStart = performance.now()

  for (let i = 0; i < iterations; i++) {
    const result = await executeCode("bun", code, timeout)
    times.push(result.durationMs)
  }

  const totalMs = performance.now() - totalStart
  const stats = calculateStats(times)

  return {
    name,
    target: "ts",
    iterations,
    totalMs,
    avgMs: stats.avg,
    minMs: stats.min,
    maxMs: stats.max,
    p50Ms: stats.p50,
    p95Ms: stats.p95,
    p99Ms: stats.p99,
    opsPerSec: (iterations / totalMs) * 1000,
  }
}

export async function benchmarkPyCode(
  name: string,
  config: CodeBenchConfig
): Promise<BenchmarkResult> {
  const { code, iterations = 100, timeout = 30000 } = config
  const times: number[] = []

  for (let i = 0; i < 5; i++) {
    await executeCode("python", code, timeout)
  }

  const totalStart = performance.now()

  for (let i = 0; i < iterations; i++) {
    const result = await executeCode("python", code, timeout)
    times.push(result.durationMs)
  }

  const totalMs = performance.now() - totalStart
  const stats = calculateStats(times)

  return {
    name,
    target: "py",
    iterations,
    totalMs,
    avgMs: stats.avg,
    minMs: stats.min,
    maxMs: stats.max,
    p50Ms: stats.p50,
    p95Ms: stats.p95,
    p99Ms: stats.p99,
    opsPerSec: (iterations / totalMs) * 1000,
  }
}

export async function compareCode(
  name: string,
  tsCode: string,
  pyCode: string,
  iterations: number = 50
): Promise<{ ts: BenchmarkResult; py: BenchmarkResult }> {
  const ts = await benchmarkTsCode(`${name} (TS)`, { code: tsCode, iterations })
  const py = await benchmarkPyCode(`${name} (PY)`, { code: pyCode, iterations })
  return { ts, py }
}

