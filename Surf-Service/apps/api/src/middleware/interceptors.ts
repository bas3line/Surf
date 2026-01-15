/**
 * Request/Response Interceptors
 * Middleware for intercepting and transforming requests and responses
 */

import type { Context, Next, MiddlewareHandler } from "hono";

// ============ Types ============

/**
 * Request interceptor function
 */
export type RequestInterceptor = (
  c: Context
) => Promise<void | Response> | void | Response;

/**
 * Response interceptor function
 */
export type ResponseInterceptor = (
  c: Context,
  response: Response
) => Promise<Response> | Response;

/**
 * Interceptor configuration
 */
export interface InterceptorConfig {
  /** Name for debugging */
  name?: string;
  /** Run order priority (lower runs first) */
  priority?: number;
  /** Skip if condition is met */
  skip?: (c: Context) => boolean | Promise<boolean>;
  /** Only run for specific paths */
  paths?: string[] | RegExp;
  /** Exclude specific paths */
  excludePaths?: string[] | RegExp;
  /** Only run for specific methods */
  methods?: string[];
}

/**
 * Request interceptor with config
 */
export interface RequestInterceptorDef {
  interceptor: RequestInterceptor;
  config: InterceptorConfig;
}

/**
 * Response interceptor with config
 */
export interface ResponseInterceptorDef {
  interceptor: ResponseInterceptor;
  config: InterceptorConfig;
}

// ============ Interceptor Registry ============

const requestInterceptors: RequestInterceptorDef[] = [];
const responseInterceptors: ResponseInterceptorDef[] = [];

/**
 * Register a request interceptor
 */
export function registerRequestInterceptor(
  interceptor: RequestInterceptor,
  config: InterceptorConfig = {}
): void {
  requestInterceptors.push({ interceptor, config });
  // Sort by priority
  requestInterceptors.sort((a, b) => (a.config.priority ?? 100) - (b.config.priority ?? 100));
}

/**
 * Register a response interceptor
 */
export function registerResponseInterceptor(
  interceptor: ResponseInterceptor,
  config: InterceptorConfig = {}
): void {
  responseInterceptors.push({ interceptor, config });
  // Sort by priority
  responseInterceptors.sort((a, b) => (a.config.priority ?? 100) - (b.config.priority ?? 100));
}

/**
 * Clear all interceptors (useful for testing)
 */
export function clearInterceptors(): void {
  requestInterceptors.length = 0;
  responseInterceptors.length = 0;
}

// ============ Path Matching ============

function matchPath(path: string, pattern: string[] | RegExp | undefined): boolean {
  if (!pattern) return true;

  if (Array.isArray(pattern)) {
    return pattern.some((p) => {
      if (p.includes("*")) {
        const regex = new RegExp("^" + p.replace(/\*/g, ".*") + "$");
        return regex.test(path);
      }
      return path === p || path.startsWith(p + "/");
    });
  }

  return pattern.test(path);
}

function shouldRunInterceptor(c: Context, config: InterceptorConfig): boolean {
  const path = c.req.path;
  const method = c.req.method;

  // Check excluded paths first
  if (config.excludePaths && matchPath(path, config.excludePaths)) {
    return false;
  }

  // Check included paths
  if (config.paths && !matchPath(path, config.paths)) {
    return false;
  }

  // Check methods
  if (config.methods && !config.methods.includes(method)) {
    return false;
  }

  return true;
}

// ============ Middleware ============

/**
 * Create middleware that runs all registered interceptors
 */
export function interceptorMiddleware(): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    // Run request interceptors
    for (const { interceptor, config } of requestInterceptors) {
      if (!shouldRunInterceptor(c, config)) continue;

      // Check skip condition
      if (config.skip && (await config.skip(c))) continue;

      const result = await interceptor(c);
      if (result instanceof Response) {
        return result;
      }
    }

    // Execute the handler
    await next();

    // Get the response
    const response = c.res;

    // Run response interceptors
    let modifiedResponse = response;
    for (const { interceptor, config } of responseInterceptors) {
      if (!shouldRunInterceptor(c, config)) continue;

      // Check skip condition
      if (config.skip && (await config.skip(c))) continue;

      modifiedResponse = await interceptor(c, modifiedResponse);
    }

    // Set the modified response
    if (modifiedResponse !== response) {
      c.res = modifiedResponse;
    }
  };
}

// ============ Common Interceptors ============

/**
 * Request transformation interceptor
 */
export function requestTransformer(
  transform: (body: unknown) => unknown | Promise<unknown>,
  config: InterceptorConfig = {}
): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    if (!shouldRunInterceptor(c, config)) {
      return next();
    }

    const contentType = c.req.header("Content-Type") ?? "";
    if (!contentType.includes("application/json")) {
      return next();
    }

    try {
      const body = await c.req.json();
      const transformed = await transform(body);

      // Store transformed body for later use
      c.set("transformedBody", transformed);
    } catch {
      // Ignore JSON parse errors
    }

    await next();
  };
}

/**
 * Response transformation interceptor
 */
export function responseTransformer(
  transform: (body: unknown, c: Context) => unknown | Promise<unknown>,
  config: InterceptorConfig = {}
): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    await next();

    if (!shouldRunInterceptor(c, config)) {
      return;
    }

    const contentType = c.res.headers.get("Content-Type") ?? "";
    if (!contentType.includes("application/json")) {
      return;
    }

    try {
      const body = await c.res.json();
      const transformed = await transform(body, c);

      c.res = new Response(JSON.stringify(transformed), {
        status: c.res.status,
        headers: c.res.headers,
      });
    } catch {
      // Ignore transformation errors
    }
  };
}

/**
 * Add request metadata
 */
export function addRequestMetadata(): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    const startTime = performance.now();

    c.set("requestMeta", {
      startTime,
      path: c.req.path,
      method: c.req.method,
      userAgent: c.req.header("User-Agent"),
      ip: c.req.header("X-Forwarded-For") ?? c.req.header("X-Real-IP"),
    });

    await next();

    const endTime = performance.now();
    c.set("requestDuration", endTime - startTime);
  };
}

/**
 * Wrap response in standard envelope
 */
export function responseEnvelope(
  config: {
    includeTimestamp?: boolean;
    includeRequestId?: boolean;
    includeVersion?: boolean;
  } = {}
): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    await next();

    const contentType = c.res.headers.get("Content-Type") ?? "";
    if (!contentType.includes("application/json")) {
      return;
    }

    // Skip if already wrapped or is an error response
    const status = c.res.status;
    if (status >= 400) {
      return;
    }

    try {
      const body = await c.res.json();

      // Check if already wrapped
      if (body && typeof body === "object" && "success" in body) {
        return;
      }

      const envelope: Record<string, unknown> = {
        success: true,
        data: body,
      };

      if (config.includeTimestamp) {
        envelope.timestamp = new Date().toISOString();
      }

      if (config.includeRequestId) {
        const requestId = c.req.header("X-Request-ID") ?? c.res.headers.get("X-Request-ID");
        if (requestId) {
          envelope.requestId = requestId;
        }
      }

      if (config.includeVersion) {
        const version = c.get("apiVersion");
        if (version) {
          envelope.version = version;
        }
      }

      c.res = new Response(JSON.stringify(envelope), {
        status: c.res.status,
        headers: c.res.headers,
      });
    } catch {
      // Ignore errors
    }
  };
}

/**
 * JSONP support interceptor
 */
export function jsonpSupport(callbackParam = "callback"): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    await next();

    const callback = c.req.query(callbackParam);
    if (!callback) {
      return;
    }

    // Validate callback name (security)
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(callback)) {
      return;
    }

    const contentType = c.res.headers.get("Content-Type") ?? "";
    if (!contentType.includes("application/json")) {
      return;
    }

    try {
      const body = await c.res.text();
      const jsonp = `/**/${callback}(${body});`;

      c.res = new Response(jsonp, {
        status: c.res.status,
        headers: {
          ...Object.fromEntries(c.res.headers.entries()),
          "Content-Type": "application/javascript; charset=utf-8",
        },
      });
    } catch {
      // Ignore errors
    }
  };
}

/**
 * Field filtering interceptor
 */
export function fieldFiltering(queryParam = "fields"): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    await next();

    const fieldsParam = c.req.query(queryParam);
    if (!fieldsParam) {
      return;
    }

    const fields = fieldsParam.split(",").map((f) => f.trim());
    if (fields.length === 0) {
      return;
    }

    const contentType = c.res.headers.get("Content-Type") ?? "";
    if (!contentType.includes("application/json")) {
      return;
    }

    try {
      const body = await c.res.json();
      const filtered = filterFields(body, fields);

      c.res = new Response(JSON.stringify(filtered), {
        status: c.res.status,
        headers: c.res.headers,
      });
    } catch {
      // Ignore errors
    }
  };
}

function filterFields(obj: unknown, fields: string[]): unknown {
  if (Array.isArray(obj)) {
    return obj.map((item) => filterFields(item, fields));
  }

  if (obj && typeof obj === "object") {
    const result: Record<string, unknown> = {};
    for (const field of fields) {
      if (field in obj) {
        result[field] = (obj as Record<string, unknown>)[field];
      }
    }
    return result;
  }

  return obj;
}

/**
 * Request/response timing header
 */
export function timingHeader(headerName = "X-Response-Time"): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    const start = performance.now();
    await next();
    const duration = performance.now() - start;
    c.header(headerName, `${duration.toFixed(2)}ms`);
  };
}

// ============ Convenience Functions ============

/**
 * Create a middleware that runs before the handler
 */
export function before(
  fn: (c: Context) => Promise<void | Response> | void | Response
): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    const result = await fn(c);
    if (result instanceof Response) {
      return result;
    }
    await next();
  };
}

/**
 * Create a middleware that runs after the handler
 */
export function after(
  fn: (c: Context, response: Response) => Promise<Response | void> | Response | void
): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    await next();
    const result = await fn(c, c.res);
    if (result instanceof Response) {
      c.res = result;
    }
  };
}

/**
 * Create a middleware that wraps the handler
 */
export function around(
  fn: (c: Context, next: Next) => Promise<void>
): MiddlewareHandler {
  return fn;
}
