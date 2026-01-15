/**
 * OpenAPI Types
 * Type definitions for OpenAPI documentation
 */

import type { OpenAPIObject, PathItemObject, OperationObject, SchemaObject, ParameterObject, RequestBodyObject, ResponseObject, SecuritySchemeObject, TagObject, ContentObject, MediaTypeObject } from "openapi3-ts/oas31";

/**
 * API documentation configuration
 */
export interface OpenAPIConfig {
  /** API title */
  title: string;
  /** API version */
  version: string;
  /** API description */
  description?: string;
  /** Base URL for API */
  baseUrl?: string;
  /** Server URLs */
  servers?: Array<{
    url: string;
    description?: string;
    variables?: Record<string, {
      default: string;
      description?: string;
      enum?: string[];
    }>;
  }>;
  /** Contact information */
  contact?: {
    name?: string;
    email?: string;
    url?: string;
  };
  /** License information */
  license?: {
    name: string;
    url?: string;
  };
  /** Terms of service URL */
  termsOfService?: string;
  /** External documentation */
  externalDocs?: {
    description?: string;
    url: string;
  };
  /** Security schemes */
  securitySchemes?: Record<string, SecuritySchemeObject>;
  /** Default security requirements */
  security?: Array<Record<string, string[]>>;
  /** API tags */
  tags?: TagObject[];
}

/**
 * Route definition for documentation
 */
export interface RouteDefinition {
  /** HTTP method */
  method: "get" | "post" | "put" | "patch" | "delete" | "options" | "head";
  /** Path pattern */
  path: string;
  /** Operation details */
  operation: OperationDefinition;
}

/**
 * Operation definition
 */
export interface OperationDefinition {
  /** Operation summary */
  summary?: string;
  /** Operation description */
  description?: string;
  /** Operation ID */
  operationId?: string;
  /** Tags for grouping */
  tags?: string[];
  /** Request body schema */
  requestBody?: RequestBodyDefinition;
  /** Response definitions */
  responses: Record<string, ResponseDefinition>;
  /** Path parameters */
  pathParams?: Record<string, ParameterDefinition>;
  /** Query parameters */
  queryParams?: Record<string, ParameterDefinition>;
  /** Header parameters */
  headers?: Record<string, ParameterDefinition>;
  /** Security requirements */
  security?: Array<Record<string, string[]>>;
  /** Is deprecated */
  deprecated?: boolean;
  /** External documentation */
  externalDocs?: {
    description?: string;
    url: string;
  };
}

/**
 * Parameter definition
 */
export interface ParameterDefinition {
  /** Parameter description */
  description?: string;
  /** Is required */
  required?: boolean;
  /** Is deprecated */
  deprecated?: boolean;
  /** Allow empty value */
  allowEmptyValue?: boolean;
  /** Schema */
  schema?: SchemaDefinition;
  /** Example value */
  example?: unknown;
  /** Examples */
  examples?: Record<string, {
    summary?: string;
    description?: string;
    value: unknown;
  }>;
}

/**
 * Request body definition
 */
export interface RequestBodyDefinition {
  /** Description */
  description?: string;
  /** Is required */
  required?: boolean;
  /** Content by media type */
  content: Record<string, {
    schema: SchemaDefinition;
    example?: unknown;
    examples?: Record<string, {
      summary?: string;
      description?: string;
      value: unknown;
    }>;
  }>;
}

/**
 * Response definition
 */
export interface ResponseDefinition {
  /** Response description */
  description: string;
  /** Content by media type */
  content?: Record<string, {
    schema: SchemaDefinition;
    example?: unknown;
    examples?: Record<string, {
      summary?: string;
      description?: string;
      value: unknown;
    }>;
  }>;
  /** Response headers */
  headers?: Record<string, {
    description?: string;
    schema?: SchemaDefinition;
  }>;
}

/**
 * Schema definition - can be JSON Schema or Zod schema
 */
export type SchemaDefinition = SchemaObject | { _zodSchema: true; schema: unknown };

/**
 * Document builder options
 */
export interface DocumentBuilderOptions {
  /** Sort paths alphabetically */
  sortPaths?: boolean;
  /** Sort tags alphabetically */
  sortTags?: boolean;
  /** Include examples in output */
  includeExamples?: boolean;
  /** Schema reference prefix */
  schemaRefPrefix?: string;
}

/**
 * Export format
 */
export type ExportFormat = "json" | "yaml";

/**
 * Re-export OpenAPI types for convenience
 */
export type {
  OpenAPIObject,
  PathItemObject,
  OperationObject,
  SchemaObject,
  ParameterObject,
  RequestBodyObject,
  ResponseObject,
  SecuritySchemeObject,
  TagObject,
  ContentObject,
  MediaTypeObject,
};
