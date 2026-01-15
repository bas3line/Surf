/**
 * OpenAPI Decorators
 * Helper functions for defining API documentation inline
 */

import type {
  RouteDefinition,
  OperationDefinition,
  ParameterDefinition,
  RequestBodyDefinition,
  ResponseDefinition,
  SchemaDefinition,
  SchemaObject,
} from "./types.js";

/**
 * Create a route definition
 */
export function route(
  method: RouteDefinition["method"],
  path: string,
  operation: OperationDefinition
): RouteDefinition {
  return { method, path, operation };
}

/**
 * HTTP method shorthand helpers
 */
export const get = (path: string, operation: OperationDefinition): RouteDefinition =>
  route("get", path, operation);

export const post = (path: string, operation: OperationDefinition): RouteDefinition =>
  route("post", path, operation);

export const put = (path: string, operation: OperationDefinition): RouteDefinition =>
  route("put", path, operation);

export const patch = (path: string, operation: OperationDefinition): RouteDefinition =>
  route("patch", path, operation);

export const del = (path: string, operation: OperationDefinition): RouteDefinition =>
  route("delete", path, operation);

/**
 * Create an operation definition
 */
export function operation(config: OperationDefinition): OperationDefinition {
  return config;
}

/**
 * Create a path parameter definition
 */
export function pathParam(
  description?: string,
  schema?: SchemaDefinition,
  example?: unknown
): ParameterDefinition {
  return {
    description,
    required: true,
    schema: schema ?? { type: "string" },
    example,
  };
}

/**
 * Create a query parameter definition
 */
export function queryParam(
  description?: string,
  options: Omit<ParameterDefinition, "description"> = {}
): ParameterDefinition {
  return {
    description,
    required: options.required ?? false,
    schema: options.schema ?? { type: "string" },
    example: options.example,
    deprecated: options.deprecated,
    allowEmptyValue: options.allowEmptyValue,
  };
}

/**
 * Create a header parameter definition
 */
export function headerParam(
  description?: string,
  options: Omit<ParameterDefinition, "description"> = {}
): ParameterDefinition {
  return {
    description,
    required: options.required ?? false,
    schema: options.schema ?? { type: "string" },
    example: options.example,
  };
}

/**
 * Create a JSON request body definition
 */
export function jsonBody(
  schema: SchemaDefinition,
  options: { description?: string; required?: boolean; example?: unknown } = {}
): RequestBodyDefinition {
  return {
    description: options.description,
    required: options.required ?? true,
    content: {
      "application/json": {
        schema,
        example: options.example,
      },
    },
  };
}

/**
 * Create a multipart form data request body
 */
export function formBody(
  schema: SchemaDefinition,
  options: { description?: string; required?: boolean } = {}
): RequestBodyDefinition {
  return {
    description: options.description,
    required: options.required ?? true,
    content: {
      "multipart/form-data": { schema },
    },
  };
}

/**
 * Create a JSON response definition
 */
export function jsonResponse(
  description: string,
  schema?: SchemaDefinition,
  example?: unknown
): ResponseDefinition {
  if (!schema) {
    return { description };
  }

  return {
    description,
    content: {
      "application/json": {
        schema,
        example,
      },
    },
  };
}

/**
 * Create an empty response definition
 */
export function emptyResponse(description: string): ResponseDefinition {
  return { description };
}

/**
 * Common response helpers
 */
export const responses = {
  /** 200 OK */
  ok: (schema?: SchemaDefinition, example?: unknown) =>
    jsonResponse("Successful response", schema, example),

  /** 201 Created */
  created: (schema?: SchemaDefinition, example?: unknown) =>
    jsonResponse("Resource created successfully", schema, example),

  /** 204 No Content */
  noContent: () => emptyResponse("No content"),

  /** 400 Bad Request */
  badRequest: (schema?: SchemaDefinition) =>
    jsonResponse(
      "Bad request - invalid input",
      schema ?? errorSchema()
    ),

  /** 401 Unauthorized */
  unauthorized: () =>
    jsonResponse("Unauthorized - authentication required", errorSchema()),

  /** 403 Forbidden */
  forbidden: () =>
    jsonResponse("Forbidden - insufficient permissions", errorSchema()),

  /** 404 Not Found */
  notFound: () =>
    jsonResponse("Resource not found", errorSchema()),

  /** 409 Conflict */
  conflict: () =>
    jsonResponse("Conflict - resource already exists", errorSchema()),

  /** 422 Unprocessable Entity */
  unprocessable: (schema?: SchemaDefinition) =>
    jsonResponse("Validation error", schema ?? validationErrorSchema()),

  /** 429 Too Many Requests */
  tooManyRequests: () =>
    jsonResponse("Rate limit exceeded", errorSchema()),

  /** 500 Internal Server Error */
  serverError: () =>
    jsonResponse("Internal server error", errorSchema()),
};

/**
 * Create a standard error schema
 */
function errorSchema(): SchemaObject {
  return {
    type: "object",
    properties: {
      error: {
        type: "object",
        properties: {
          code: { type: "string" },
          message: { type: "string" },
          status: { type: "integer" },
        },
        required: ["code", "message", "status"],
      },
    },
    required: ["error"],
  };
}

/**
 * Create a validation error schema
 */
function validationErrorSchema(): SchemaObject {
  return {
    type: "object",
    properties: {
      error: {
        type: "object",
        properties: {
          code: { type: "string", example: "VALIDATION_ERROR" },
          message: { type: "string" },
          status: { type: "integer", example: 422 },
          details: {
            type: "array",
            items: {
              type: "object",
              properties: {
                field: { type: "string" },
                message: { type: "string" },
                code: { type: "string" },
              },
              required: ["field", "message"],
            },
          },
        },
        required: ["code", "message", "status"],
      },
    },
    required: ["error"],
  };
}

/**
 * Common schema types
 */
export const schemas = {
  /** String schema */
  string: (options: { minLength?: number; maxLength?: number; pattern?: string; format?: string; example?: string } = {}): SchemaObject => ({
    type: "string",
    ...options,
  }),

  /** Integer schema */
  integer: (options: { minimum?: number; maximum?: number; example?: number } = {}): SchemaObject => ({
    type: "integer",
    ...options,
  }),

  /** Number schema */
  number: (options: { minimum?: number; maximum?: number; example?: number } = {}): SchemaObject => ({
    type: "number",
    ...options,
  }),

  /** Boolean schema */
  boolean: (options: { example?: boolean } = {}): SchemaObject => ({
    type: "boolean",
    ...options,
  }),

  /** UUID schema */
  uuid: (options: { example?: string } = {}): SchemaObject => ({
    type: "string",
    format: "uuid",
    example: options.example ?? "550e8400-e29b-41d4-a716-446655440000",
  }),

  /** Email schema */
  email: (options: { example?: string } = {}): SchemaObject => ({
    type: "string",
    format: "email",
    example: options.example ?? "user@example.com",
  }),

  /** Date-time schema */
  dateTime: (options: { example?: string } = {}): SchemaObject => ({
    type: "string",
    format: "date-time",
    example: options.example ?? "2024-01-15T10:30:00Z",
  }),

  /** Date schema */
  date: (options: { example?: string } = {}): SchemaObject => ({
    type: "string",
    format: "date",
    example: options.example ?? "2024-01-15",
  }),

  /** URL schema */
  url: (options: { example?: string } = {}): SchemaObject => ({
    type: "string",
    format: "uri",
    example: options.example ?? "https://example.com",
  }),

  /** Enum schema */
  enum: (values: string[], options: { example?: string } = {}): SchemaObject => ({
    type: "string",
    enum: values,
    example: options.example ?? values[0],
  }),

  /** Array schema */
  array: (items: SchemaDefinition, options: { minItems?: number; maxItems?: number } = {}): SchemaObject => ({
    type: "array",
    items: items as SchemaObject,
    ...options,
  }),

  /** Object schema */
  object: (
    properties: Record<string, SchemaDefinition>,
    options: { required?: string[]; additionalProperties?: boolean } = {}
  ): SchemaObject => ({
    type: "object",
    properties: properties as Record<string, SchemaObject>,
    required: options.required,
    additionalProperties: options.additionalProperties,
  }),

  /** Reference to a named schema */
  ref: (name: string): SchemaObject => ({
    $ref: `#/components/schemas/${name}`,
  }),

  /** Nullable wrapper */
  nullable: (schema: SchemaDefinition): SchemaObject => ({
    oneOf: [schema as SchemaObject, { type: "null" }],
  }),

  /** One of multiple schemas */
  oneOf: (schemas: SchemaDefinition[]): SchemaObject => ({
    oneOf: schemas as SchemaObject[],
  }),

  /** All of multiple schemas (merge) */
  allOf: (schemas: SchemaDefinition[]): SchemaObject => ({
    allOf: schemas as SchemaObject[],
  }),
};

/**
 * Security requirement helpers
 */
export const security = {
  /** Bearer token auth */
  bearer: () => ({ bearerAuth: [] }),

  /** API key auth */
  apiKey: () => ({ apiKeyAuth: [] }),

  /** OAuth2 with scopes */
  oauth2: (scopes: string[] = []) => ({ oauth2: scopes }),

  /** No authentication required */
  none: () => ({}),
};
