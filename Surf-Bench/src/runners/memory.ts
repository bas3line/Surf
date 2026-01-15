import { spawn } from "child_process"

interface MemoryBenchResult {
  name: string
  runtime: "bun" | "python"
  peakMemoryMb: number
  heapUsedMb: number
  executionMs: number
}

const TS_MEMORY_WRAPPER = `
const start = process.memoryUsage()
const startTime = performance.now()
%CODE%
const end = process.memoryUsage()
const endTime = performance.now()
console.log(JSON.stringify({
  heapUsed: end.heapUsed,
  heapTotal: end.heapTotal,
  rss: end.rss,
  duration: endTime - startTime
}))
`

const PY_MEMORY_WRAPPER = `
import tracemalloc
import time
import json
tracemalloc.start()
start_time = time.perf_counter()
%CODE%
end_time = time.perf_counter()
current, peak = tracemalloc.get_traced_memory()
tracemalloc.stop()
print(json.dumps({
    "current": current,
    "peak": peak,
    "duration": (end_time - start_time) * 1000
}))
`

async function runWithMemoryTracking(
  runtime: "bun" | "python",
  code: string
): Promise<{ peakMb: number; heapMb: number; durationMs: number }> {
  const wrapper = runtime === "bun" ? TS_MEMORY_WRAPPER : PY_MEMORY_WRAPPER
  const fullCode = wrapper.replace("%CODE%", code)

  return new Promise((resolve, reject) => {
    const proc = spawn(runtime === "bun" ? "bun" : "python3", ["-c", fullCode], {
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60000,
    })

    let stdout = ""
    proc.stdout.on("data", (data) => (stdout += data.toString()))
    proc.stderr.on("data", () => {})

    proc.on("close", (exitCode) => {
      if (exitCode !== 0) {
        reject(new Error(`Process exited with code ${exitCode}`))
        return
      }
      try {
        const result = JSON.parse(stdout.trim())
        if (runtime === "bun") {
          resolve({
            peakMb: result.rss / 1_048_576,
            heapMb: result.heapUsed / 1_048_576,
            durationMs: result.duration,
          })
        } else {
          resolve({
            peakMb: result.peak / 1_048_576,
            heapMb: result.current / 1_048_576,
            durationMs: result.duration,
          })
        }
      } catch {
        reject(new Error("Failed to parse output"))
      }
    })
  })
}

export async function benchmarkTsMemory(
  name: string,
  code: string
): Promise<MemoryBenchResult> {
  const result = await runWithMemoryTracking("bun", code)
  return {
    name,
    runtime: "bun",
    peakMemoryMb: result.peakMb,
    heapUsedMb: result.heapMb,
    executionMs: result.durationMs,
  }
}

export async function benchmarkPyMemory(
  name: string,
  code: string
): Promise<MemoryBenchResult> {
  const result = await runWithMemoryTracking("python", code)
  return {
    name,
    runtime: "python",
    peakMemoryMb: result.peakMb,
    heapUsedMb: result.heapMb,
    executionMs: result.durationMs,
  }
}

export async function compareMemory(
  name: string,
  tsCode: string,
  pyCode: string
): Promise<{ ts: MemoryBenchResult; py: MemoryBenchResult }> {
  const ts = await benchmarkTsMemory(name, tsCode)
  const py = await benchmarkPyMemory(name, pyCode)
  return { ts, py }
}

