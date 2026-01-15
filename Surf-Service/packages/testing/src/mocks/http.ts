/**
 * Mock HTTP
 * HTTP request/response mocks for testing Hono routes
 */

import { Hono } from "hono";
import type { MockRequestOptions, MockResponse, MockUser, MockSession } from "../types.js";

/**
 * Create a mock request for Hono
 */
export function createMockRequest(options: MockRequestOptions = {}): Request {
  const {
    method = "GET",
    path = "/",
    headers = {},
    body,
    query = {},
  } = options;

  // Build URL with query params
  const url = new URL(path, "http://localhost");
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }

  // Build headers
  const requestHeaders = new Headers(headers);
  if (body && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  // Build request init
  const init: RequestInit = {
    method,
    headers: requestHeaders,
  };

  if (body && method !== "GET" && method !== "HEAD") {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
  }

  return new Request(url.toString(), init);
}

/**
 * Create a mock response wrapper
 */
export function createMockResponse<T = unknown>(response: Response): MockResponse<T> {
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    headers[key] = value;
  });

  let bodyCache: T | null = null;
  let textCache: string | null = null;

  return {
    status: response.status,
    headers,
    get body(): T {
      if (bodyCache !== null) return bodyCache;
      throw new Error("Body not yet read. Call json() or text() first.");
    },
    async json(): Promise<T> {
      if (bodyCache !== null) return bodyCache;
      const text = await response.text();
      textCache = text;
      bodyCache = JSON.parse(text) as T;
      return bodyCache;
    },
    async text(): Promise<string> {
      if (textCache !== null) return textCache;
      textCache = await response.text();
      return textCache;
    },
  };
}

/**
 * Test client for making requests to Hono apps
 */
export class TestClient<T extends Hono> {
  private app: T;
  private defaultHeaders: Record<string, string> = {};
  private user: MockUser | null = null;
  private session: MockSession | null = null;

  constructor(app: T) {
    this.app = app;
  }

  /**
   * Set default headers for all requests
   */
  setDefaultHeaders(headers: Record<string, string>): this {
    this.defaultHeaders = { ...this.defaultHeaders, ...headers };
    return this;
  }

  /**
   * Set authenticated user for requests
   */
  setUser(user: MockUser | null): this {
    this.user = user;
    return this;
  }

  /**
   * Set session for requests
   */
  setSession(session: MockSession | null): this {
    this.session = session;
    return this;
  }

  /**
   * Set authorization header
   */
  setAuth(token: string): this {
    this.defaultHeaders["Authorization"] = `Bearer ${token}`;
    return this;
  }

  /**
   * Clear authentication
   */
  clearAuth(): this {
    delete this.defaultHeaders["Authorization"];
    this.user = null;
    this.session = null;
    return this;
  }

  /**
   * Make a request to the app
   */
  async request<R = unknown>(options: MockRequestOptions): Promise<MockResponse<R>> {
    const mergedHeaders = { ...this.defaultHeaders, ...options.headers };

    // Add user/session to headers for middleware to pick up
    if (this.user) {
      mergedHeaders["X-Test-User"] = JSON.stringify(this.user);
    }
    if (this.session) {
      mergedHeaders["X-Test-Session"] = JSON.stringify(this.session);
    }

    const request = createMockRequest({
      ...options,
      headers: mergedHeaders,
    });

    const response = await this.app.fetch(request);
    return createMockResponse<R>(response);
  }

  /**
   * GET request
   */
  async get<R = unknown>(
    path: string,
    options: Omit<MockRequestOptions, "method" | "path"> = {}
  ): Promise<MockResponse<R>> {
    return this.request<R>({ ...options, method: "GET", path });
  }

  /**
   * POST request
   */
  async post<R = unknown>(
    path: string,
    body?: unknown,
    options: Omit<MockRequestOptions, "method" | "path" | "body"> = {}
  ): Promise<MockResponse<R>> {
    return this.request<R>({ ...options, method: "POST", path, body });
  }

  /**
   * PUT request
   */
  async put<R = unknown>(
    path: string,
    body?: unknown,
    options: Omit<MockRequestOptions, "method" | "path" | "body"> = {}
  ): Promise<MockResponse<R>> {
    return this.request<R>({ ...options, method: "PUT", path, body });
  }

  /**
   * PATCH request
   */
  async patch<R = unknown>(
    path: string,
    body?: unknown,
    options: Omit<MockRequestOptions, "method" | "path" | "body"> = {}
  ): Promise<MockResponse<R>> {
    return this.request<R>({ ...options, method: "PATCH", path, body });
  }

  /**
   * DELETE request
   */
  async delete<R = unknown>(
    path: string,
    options: Omit<MockRequestOptions, "method" | "path"> = {}
  ): Promise<MockResponse<R>> {
    return this.request<R>({ ...options, method: "DELETE", path });
  }
}

/**
 * Create a test client for a Hono app
 */
export function createTestClient<T extends Hono>(app: T): TestClient<T> {
  return new TestClient(app);
}

/**
 * Middleware to inject test user from headers
 */
export function testAuthMiddleware() {
  return async (c: { req: { header: (name: string) => string | undefined }; set: (key: string, value: unknown) => void }, next: () => Promise<void>) => {
    const userHeader = c.req.header("X-Test-User");
    const sessionHeader = c.req.header("X-Test-Session");

    if (userHeader) {
      try {
        c.set("user", JSON.parse(userHeader));
      } catch {
        // Invalid JSON, ignore
      }
    }

    if (sessionHeader) {
      try {
        c.set("session", JSON.parse(sessionHeader));
      } catch {
        // Invalid JSON, ignore
      }
    }

    await next();
  };
}
