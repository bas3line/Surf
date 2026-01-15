type TaskFn<T> = () => Promise<T>

interface QueuedTask<T> {
  fn: TaskFn<T>
  resolve: (value: T) => void
  reject: (error: Error) => void
  priority: number
  added: number
}

const MAX_CONCURRENT = 100
const activeTasks = new Set<Promise<unknown>>()
const taskQueue: QueuedTask<unknown>[] = []

function processQueue(): void {
  while (taskQueue.length > 0 && activeTasks.size < MAX_CONCURRENT) {
    taskQueue.sort((a, b) => b.priority - a.priority || a.added - b.added)
    const task = taskQueue.shift()!
    const promise = task
      .fn()
      .then(task.resolve)
      .catch(task.reject)
      .finally(() => {
        activeTasks.delete(promise)
        processQueue()
      })
    activeTasks.add(promise)
  }
}

export function runTask<T>(fn: TaskFn<T>, priority = 0): Promise<T> {
  return new Promise((resolve, reject) => {
    taskQueue.push({ fn, resolve: resolve as (v: unknown) => void, reject, priority, added: Date.now() })
    processQueue()
  })
}

export function runBackground<T>(fn: TaskFn<T>): void {
  runTask(fn, -1).catch((err) => console.error("[Background Task Error]", err))
}

export async function runConcurrent<T>(fns: TaskFn<T>[], maxConcurrent = 10): Promise<T[]> {
  const results: T[] = []
  const executing: Promise<void>[] = []

  for (const fn of fns) {
    const p = fn().then((result) => {
      results.push(result)
    })
    executing.push(p)

    if (executing.length >= maxConcurrent) {
      await Promise.race(executing)
      executing.splice(
        executing.findIndex((e) => e === p),
        1
      )
    }
  }

  await Promise.all(executing)
  return results
}

export async function withTimeout<T>(fn: TaskFn<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener("abort", () => reject(new Error("Task timeout")))
      }),
    ])
  } finally {
    clearTimeout(timeout)
  }
}

export function getTaskStats() {
  return {
    active: activeTasks.size,
    queued: taskQueue.length,
    maxConcurrent: MAX_CONCURRENT,
  }
}

