interface HttpClientOptions {
  baseUrl?: string
  headers?: Record<string, string>
  timeout?: number
}

interface RequestOptions extends RequestInit {
  timeout?: number
}

class HttpClient {
  private baseUrl: string
  private defaultHeaders: Record<string, string>
  private defaultTimeout: number

  constructor(options: HttpClientOptions = {}) {
    this.baseUrl = options.baseUrl ?? ""
    this.defaultHeaders = options.headers ?? {}
    this.defaultTimeout = options.timeout ?? 30_000
  }

  private buildUrl(path: string): string {
    if (path.startsWith("http")) return path
    return `${this.baseUrl}${path}`
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = this.buildUrl(path)
    const timeout = options.timeout ?? this.defaultTimeout

    const response = await fetch(url, {
      ...options,
      headers: { ...this.defaultHeaders, ...options.headers },
      signal: AbortSignal.timeout(timeout),
    })

    if (!response.ok) {
      const text = await response.text().catch(() => "Unknown error")
      throw new Error(`HTTP ${response.status}: ${text}`)
    }

    const contentType = response.headers.get("content-type")
    if (contentType?.includes("application/json")) {
      return response.json()
    }
    return response.text() as T
  }

  async get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: "GET" })
  }

  async post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, {
      ...options,
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
      headers: { "Content-Type": "application/json", ...options?.headers },
    })
  }

  async postForm<T>(path: string, form: FormData, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, {
      ...options,
      method: "POST",
      body: form,
    })
  }

  async *stream(path: string, body?: unknown, options?: RequestOptions): AsyncGenerator<string> {
    const url = this.buildUrl(path)
    const timeout = options?.timeout ?? this.defaultTimeout

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.defaultHeaders, ...options?.headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    })

    if (!response.ok) {
      const text = await response.text().catch(() => "Unknown error")
      throw new Error(`HTTP ${response.status}: ${text}`)
    }

    const reader = response.body?.getReader()
    if (!reader) throw new Error("No response body")

    const decoder = new TextDecoder()
    let buffer = ""

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() ?? ""

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6)
          if (data === "[DONE]") return
          yield data
        }
      }
    }
  }
}

const clients = new Map<string, HttpClient>()

export function getHttpClient(name: string, options?: HttpClientOptions): HttpClient {
  let client = clients.get(name)
  if (!client) {
    client = new HttpClient(options)
    clients.set(name, client)
  }
  return client
}

export function createHttpClient(options?: HttpClientOptions): HttpClient {
  return new HttpClient(options)
}

export { HttpClient }

