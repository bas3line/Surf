/**
 * Zod to OpenAPI Schema Converter
 * Convert Zod schemas to OpenAPI 3.1 schemas
 */

import { zodToJsonSchema } from "zod-to-json-schema";
import type { ZodType, ZodTypeDef } from "zod";
import type { SchemaObject } from "./types.js";

/**
 * Options for Zod to OpenAPI conversion
 */
export interface ZodToSchemaOptions {
  /** Name for the schema (used for $ref) */
  name?: string;
  /** Target OpenAPI version */
  target?: "openApi3" | "openApi3.0" | "openApi3.1";
  /** Whether to use definitions */
  definitions?: boolean;
  /** Error messages mode */
  errorMessages?: boolean;
  /** Mark all properties as required */
  markdownDescription?: boolean;
}

// Type-cast helper to work around zod-to-json-schema deep type instantiation
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toJsonSchema = zodToJsonSchema as (schema: any, options: any) => Record<string, unknown>;

/**
 * Convert a Zod schema to OpenAPI schema
 */
export function zodToSchema(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: ZodType<any>,
  options: ZodToSchemaOptions = {}
): SchemaObject {
  const jsonSchema = toJsonSchema(schema, {
    target: options.target === "openApi3.0" ? "openApi3" : "jsonSchema2019-09",
    $refStrategy: "none",
    errorMessages: options.errorMessages ?? false,
    markdownDescription: options.markdownDescription ?? false,
  });

  // Clean up for OpenAPI 3.1 compatibility
  const cleaned = cleanJsonSchemaForOpenAPI(jsonSchema as Record<string, unknown>);

  return cleaned as SchemaObject;
}

/**
 * Convert multiple Zod schemas to a schemas map
 */
export function zodSchemasToMap(
  schemas: Record<string, ZodType<unknown, ZodTypeDef, unknown>>,
  options: Omit<ZodToSchemaOptions, "name"> = {}
): Record<string, SchemaObject> {
  const result: Record<string, SchemaObject> = {};

  for (const [name, schema] of Object.entries(schemas)) {
    result[name] = zodToSchema(schema, { ...options, name });
  }

  return result;
}

/**
 * Clean JSON Schema for OpenAPI 3.1 compatibility
 */
function cleanJsonSchemaForOpenAPI(schema: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(schema)) {
    // Skip $schema and $id as they're not needed in OpenAPI
    if (key === "$schema" || key === "$id") {
      continue;
    }

    // Handle definitions -> components/schemas style
    if (key === "definitions" || key === "$defs") {
      result[key] = cleanJsonSchemaForOpenAPI(value as Record<string, unknown>);
      continue;
    }

    // Recursively clean objects
    if (value && typeof value === "object" && !Array.isArray(value)) {
      result[key] = cleanJsonSchemaForOpenAPI(value as Record<string, unknown>);
    } else if (Array.isArray(value)) {
      result[key] = value.map((item) =>
        item && typeof item === "object"
          ? cleanJsonSchemaForOpenAPI(item as Record<string, unknown>)
          : item
      );
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Create a schema reference
 */
export function schemaRef(name: string, prefix = "#/components/schemas/"): SchemaObject {
  return {
    $ref: `${prefix}${name}`,
  } as SchemaObject;
}

/**
 * Create an array schema from a Zod schema
 */
export function zodArraySchema<T>(
  itemSchema: ZodType<T, ZodTypeDef, T>,
  options: ZodToSchemaOptions = {}
): SchemaObject {
  const itemJsonSchema = zodToSchema(itemSchema, options);
  return {
    type: "array",
    items: itemJsonSchema,
  } as SchemaObject;
}

/**
 * Create a paginated response schema
 */
export function paginatedSchema(
  itemSchema: SchemaObject,
  options: { itemsKey?: string } = {}
): SchemaObject {
  const itemsKey = options.itemsKey ?? "items";

  return {
    type: "object",
    properties: {
      [itemsKey]: {
        type: "array",
        items: itemSchema,
      },
      total: {
        type: "integer",
        description: "Total number of items",
        minimum: 0,
      },
      page: {
        type: "integer",
        description: "Current page number",
        minimum: 1,
      },
      pageSize: {
        type: "integer",
        description: "Number of items per page",
        minimum: 1,
      },
      totalPages: {
        type: "integer",
        description: "Total number of pages",
        minimum: 0,
      },
      hasNext: {
        type: "boolean",
        description: "Whether there are more pages",
      },
      hasPrevious: {
        type: "boolean",
        description: "Whether there are previous pages",
      },
    },
    required: [itemsKey, "total", "page", "pageSize"],
  } as SchemaObject;
}

/**
 * Create an error response schema
 */
export function errorSchema(options: { includeDetails?: boolean } = {}): SchemaObject {
  const properties: Record<string, unknown> = {
    error: {
      type: "object",
      properties: {
        code: {
          type: "string",
          description: "Error code",
        },
        message: {
          type: "string",
          description: "Human-readable error message",
        },
        status: {
          type: "integer",
          description: "HTTP status code",
        },
      },
      required: ["code", "message", "status"],
    },
  };

  if (options.includeDetails) {
    (properties.error as Record<string, unknown>).properties = {
      ...(properties.error as Record<string, unknown>).properties as object,
      details: {
        type: "object",
        description: "Additional error details",
        additionalProperties: true,
      },
    };
  }

  return {
    type: "object",
    properties,
    required: ["error"],
  } as SchemaObject;
}

/**
 * Create a success response wrapper schema
 */
export function successSchema(
  dataSchema: SchemaObject,
  options: { dataKey?: string } = {}
): SchemaObject {
  const dataKey = options.dataKey ?? "data";

  return {
    type: "object",
    properties: {
      success: {
        type: "boolean",
        const: true,
      },
      [dataKey]: dataSchema,
    },
    required: ["success", dataKey],
  } as SchemaObject;
}
