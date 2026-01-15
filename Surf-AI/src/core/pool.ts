type PooledResource<T> = {
  resource: T
  inUse: boolean
  lastUsed: number
  created: number
}

interface PoolOptions {
  min?: number
  max?: number
  idleTimeoutMs?: number
  acquireTimeoutMs?: number
}

export class ResourcePool<T> {
  private pool: PooledResource<T>[] = []
  private waiting: Array<{ resolve: (r: T) => void; reject: (e: Error) => void; timer: Timer }> = []
  private readonly create: () => T | Promise<T>
  private readonly destroy: (r: T) => void | Promise<void>
  private readonly validate: (r: T) => boolean
  private readonly min: number
  private readonly max: number
  private readonly idleTimeoutMs: number
  private readonly acquireTimeoutMs: number
  private cleanupInterval: Timer | null = null

  constructor(
    create: () => T | Promise<T>,
    destroy: (r: T) => void | Promise<void>,
    validate: (r: T) => boolean = () => true,
    options: PoolOptions = {}
  ) {
    this.create = create
    this.destroy = destroy
    this.validate = validate
    this.min = options.min ?? 2
    this.max = options.max ?? 10
    this.idleTimeoutMs = options.idleTimeoutMs ?? 30_000
    this.acquireTimeoutMs = options.acquireTimeoutMs ?? 5_000
    this.init()
  }

  private async init(): Promise<void> {
    for (let i = 0; i < this.min; i++) {
      const resource = await this.create()
      this.pool.push({
        resource,
        inUse: false,
        lastUsed: Date.now(),
        created: Date.now(),
      })
    }
    this.cleanupInterval = setInterval(() => this.cleanup(), this.idleTimeoutMs / 2)
  }

  async acquire(): Promise<T> {
    const available = this.pool.find((p) => !p.inUse && this.validate(p.resource))
    if (available) {
      available.inUse = true
      available.lastUsed = Date.now()
      return available.resource
    }

    if (this.pool.length < this.max) {
      const resource = await this.create()
      const pooled: PooledResource<T> = {
        resource,
        inUse: true,
        lastUsed: Date.now(),
        created: Date.now(),
      }
      this.pool.push(pooled)
      return resource
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiting.findIndex((w) => w.resolve === resolve)
        if (idx !== -1) this.waiting.splice(idx, 1)
        reject(new Error("Pool acquire timeout"))
      }, this.acquireTimeoutMs)
      this.waiting.push({ resolve, reject, timer })
    })
  }

  release(resource: T): void {
    const pooled = this.pool.find((p) => p.resource === resource)
    if (!pooled) return

    pooled.inUse = false
    pooled.lastUsed = Date.now()

    if (this.waiting.length > 0) {
      const waiter = this.waiting.shift()!
      clearTimeout(waiter.timer)
      pooled.inUse = true
      waiter.resolve(resource)
    }
  }

  private async cleanup(): Promise<void> {
    const now = Date.now()
    const toRemove: PooledResource<T>[] = []

    for (const pooled of this.pool) {
      if (!pooled.inUse && this.pool.length > this.min) {
        if (now - pooled.lastUsed > this.idleTimeoutMs || !this.validate(pooled.resource)) {
          toRemove.push(pooled)
        }
      }
    }

    for (const pooled of toRemove) {
      const idx = this.pool.indexOf(pooled)
      if (idx !== -1) {
        this.pool.splice(idx, 1)
        await this.destroy(pooled.resource)
      }
    }
  }

  async close(): Promise<void> {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval)
    }
    for (const waiter of this.waiting) {
      clearTimeout(waiter.timer)
      waiter.reject(new Error("Pool closed"))
    }
    this.waiting = []
    for (const pooled of this.pool) {
      await this.destroy(pooled.resource)
    }
    this.pool = []
  }

  get stats() {
    return {
      total: this.pool.length,
      inUse: this.pool.filter((p) => p.inUse).length,
      available: this.pool.filter((p) => !p.inUse).length,
      waiting: this.waiting.length,
    }
  }
}

