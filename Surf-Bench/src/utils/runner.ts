import type { BenchmarkResult } from "../types"
import { calculateStats } from "./stats"

export async function runBenchmark(
  name: string,
  target: "ts" | "py" | "both",
  fn: () => Promise<void> | void,
  iterations: number = 1000,
  warmup: number = 100
): Promise<BenchmarkResult> {
  for (let i = 0; i < warmup; i++) {
    await fn()
  }

  if (typeof globalThis.gc === "function") {
    globalThis.gc()
  }

  const times: number[] = []
  const startMemory = process.memoryUsage().heapUsed

  const totalStart = performance.now()

  for (let i = 0; i < iterations; i++) {
    const start = performance.now()
    await fn()
    times.push(performance.now() - start)
  }

  const totalMs = performance.now() - totalStart
  const endMemory = process.memoryUsage().heapUsed
  const stats = calculateStats(times)

  return {
    name,
    target,
    iterations,
    totalMs,
    avgMs: stats.avg,
    minMs: stats.min,
    maxMs: stats.max,
    p50Ms: stats.p50,
    p95Ms: stats.p95,
    p99Ms: stats.p99,
    opsPerSec: (iterations / totalMs) * 1000,
    memoryMb: (endMemory - startMemory) / 1_048_576,
  }
}

export async function runAsyncBenchmark(
  name: string,
  target: "ts" | "py" | "both",
  fn: () => Promise<void>,
  iterations: number = 1000,
  concurrency: number = 10,
  warmup: number = 50
): Promise<BenchmarkResult> {
  for (let i = 0; i < warmup; i++) {
    await fn()
  }

  const times: number[] = []
  const totalStart = performance.now()

  const runOne = async (): Promise<number> => {
    const start = performance.now()
    await fn()
    return performance.now() - start
  }

  for (let i = 0; i < iterations; i += concurrency) {
    const batch = Math.min(concurrency, iterations - i)
    const results = await Promise.all(Array.from({ length: batch }, runOne))
    times.push(...results)
  }

  const totalMs = performance.now() - totalStart
  const stats = calculateStats(times)

  return {
    name,
    target,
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

