export interface BenchmarkResult {
  name: string
  target: "ts" | "py" | "both"
  iterations: number
  totalMs: number
  avgMs: number
  minMs: number
  maxMs: number
  p50Ms: number
  p95Ms: number
  p99Ms: number
  opsPerSec: number
  memoryMb?: number
}

export interface BenchmarkSuite {
  name: string
  description: string
  run: (iterations: number) => Promise<BenchmarkResult>
}

export interface ComparisonResult {
  benchmark: string
  tsResult: BenchmarkResult | null
  pyResult: BenchmarkResult | null
  winner: "ts" | "py" | "tie"
  speedupFactor: number
}

export interface HttpBenchConfig {
  url: string
  method: "GET" | "POST" | "PATCH" | "DELETE"
  headers?: Record<string, string>
  body?: unknown
  warmupRequests?: number
  concurrency?: number
}

export interface HttpBenchResult extends BenchmarkResult {
  successCount: number
  errorCount: number
  bytesReceived: number
  requestsPerSec: number
}

