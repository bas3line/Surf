import { cpus } from "os"

const WORKER_COUNT = Number(Bun.env.WORKERS) || cpus().length
const isMainProcess = !Bun.env.WORKER_ID

interface WorkerState {
  id: number
  pid: number
  proc: ReturnType<typeof Bun.spawn>
  restarts: number
  lastRestart: number
}

const workers = new Map<number, WorkerState>()
const MAX_RESTARTS = 10
const RESTART_WINDOW_MS = 60_000

function spawnWorker(id: number): WorkerState {
  const proc = Bun.spawn(["bun", "run", "src/index.ts"], {
    env: { ...process.env, WORKER_ID: String(id) },
    stdout: "inherit",
    stderr: "inherit",
    onExit: (_proc, code) => {
      const worker = workers.get(id)
      if (!worker) return

      const now = Date.now()
      if (now - worker.lastRestart > RESTART_WINDOW_MS) {
        worker.restarts = 0
      }

      if (worker.restarts < MAX_RESTARTS) {
        console.log(`[Cluster] Worker ${id} exited with code ${code}, restarting...`)
        worker.restarts++
        worker.lastRestart = now
        const newWorker = spawnWorker(id)
        workers.set(id, newWorker)
      } else {
        console.error(`[Cluster] Worker ${id} exceeded max restarts, not restarting`)
      }
    },
  })

  return {
    id,
    pid: proc.pid,
    proc,
    restarts: 0,
    lastRestart: Date.now(),
  }
}

function shutdown(): void {
  console.log("\n[Cluster] Shutting down all workers...")
  for (const worker of workers.values()) {
    worker.proc.kill()
  }
  process.exit(0)
}

if (isMainProcess) {
  console.log(`[Cluster] Starting ${WORKER_COUNT} workers...`)

  for (let i = 0; i < WORKER_COUNT; i++) {
    const worker = spawnWorker(i)
    workers.set(i, worker)
    console.log(`[Cluster] Worker ${i} started (PID: ${worker.pid})`)
  }

  process.on("SIGINT", shutdown)
  process.on("SIGTERM", shutdown)

  console.log(`[Cluster] All ${WORKER_COUNT} workers running`)
}

export { isMainProcess, WORKER_COUNT }

