/**
 * OpenAPI Document Builder
 * Build OpenAPI 3.1 documentation programmatically
 */

import type {
  OpenAPIConfig,
  RouteDefinition,
  OperationDefinition,
  ParameterDefinition,
  RequestBodyDefinition,
  ResponseDefinition,
  SchemaDefinition,
  DocumentBuilderOptions,
  OpenAPIObject,
  PathItemObject,
  OperationObject,
  SchemaObject,
  ParameterObject,
  RequestBodyObject,
  ResponseObject,
  ContentObject,
  MediaTypeObject,
} from "./types.js";

const DEFAULT_OPTIONS: DocumentBuilderOptions = {
  sortPaths: true,
  sortTags: true,
  includeExamples: true,
  schemaRefPrefix: "#/components/schemas/",
};

/**
 * OpenAPI Document Builder
 */
export class OpenAPIBuilder {
  private config: OpenAPIConfig;
  private options: DocumentBuilderOptions;
  private routes: RouteDefinition[] = [];
  private schemas: Map<string, SchemaObject> = new Map();

  constructor(config: OpenAPIConfig, options: DocumentBuilderOptions = {}) {
    this.config = config;
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Add a route definition
   */
  addRoute(route: RouteDefinition): this {
    this.routes.push(route);
    return this;
  }

  /**
   * Add multiple route definitions
   */
  addRoutes(routes: RouteDefinition[]): this {
    this.routes.push(...routes);
    return this;
  }

  /**
   * Add a named schema
   */
  addSchema(name: string, schema: SchemaObject): this {
    this.schemas.set(name, schema);
    return this;
  }

  /**
   * Add multiple named schemas
   */
  addSchemas(schemas: Record<string, SchemaObject>): this {
    for (const [name, schema] of Object.entries(schemas)) {
      this.schemas.set(name, schema);
    }
    return this;
  }

  /**
   * Build the OpenAPI document
   */
  build(): OpenAPIObject {
    const doc: OpenAPIObject = {
      openapi: "3.1.0",
      info: {
        title: this.config.title,
        version: this.config.version,
        description: this.config.description,
        contact: this.config.contact,
        license: this.config.license,
        termsOfService: this.config.termsOfService,
      },
      servers: this.config.servers ?? (this.config.baseUrl ? [{ url: this.config.baseUrl }] : undefined),
      paths: this.buildPaths(),
      components: {
        schemas: this.buildSchemas(),
        securitySchemes: this.config.securitySchemes,
      },
      security: this.config.security,
      tags: this.buildTags(),
      externalDocs: this.config.externalDocs,
    };

    // Clean up undefined values
    return JSON.parse(JSON.stringify(doc));
  }

  /**
   * Build paths object
   */
  private buildPaths(): Record<string, PathItemObject> {
    const paths: Record<string, PathItemObject> = {};

    for (const route of this.routes) {
      const path = this.normalizePathPattern(route.path);

      if (!paths[path]) {
        paths[path] = {};
      }

      paths[path][route.method] = this.buildOperation(route.operation);
    }

    if (this.options.sortPaths) {
      const sortedPaths: Record<string, PathItemObject> = {};
      const sortedKeys = Object.keys(paths).sort();
      for (const key of sortedKeys) {
        sortedPaths[key] = paths[key] as PathItemObject;
      }
      return sortedPaths;
    }

    return paths;
  }

  /**
   * Build operation object
   */
  private buildOperation(def: OperationDefinition): OperationObject {
    const operation: OperationObject = {
      summary: def.summary,
      description: def.description,
      operationId: def.operationId,
      tags: def.tags,
      deprecated: def.deprecated,
      externalDocs: def.externalDocs,
      security: def.security,
      parameters: this.buildParameters(def),
      requestBody: def.requestBody ? this.buildRequestBody(def.requestBody) : undefined,
      responses: this.buildResponses(def.responses),
    };

    return operation;
  }

  /**
   * Build parameters array
   */
  private buildParameters(def: OperationDefinition): ParameterObject[] | undefined {
    const params: ParameterObject[] = [];

    // Path parameters
    if (def.pathParams) {
      for (const [name, param] of Object.entries(def.pathParams)) {
        params.push(this.buildParameter(name, "path", { ...param, required: true }));
      }
    }

    // Query parameters
    if (def.queryParams) {
      for (const [name, param] of Object.entries(def.queryParams)) {
        params.push(this.buildParameter(name, "query", param));
      }
    }

    // Header parameters
    if (def.headers) {
      for (const [name, param] of Object.entries(def.headers)) {
        params.push(this.buildParameter(name, "header", param));
      }
    }

    return params.length > 0 ? params : undefined;
  }

  /**
   * Build a single parameter
   */
  private buildParameter(
    name: string,
    location: "path" | "query" | "header" | "cookie",
    def: ParameterDefinition
  ): ParameterObject {
    return {
      name,
      in: location,
      description: def.description,
      required: def.required ?? (location === "path"),
      deprecated: def.deprecated,
      allowEmptyValue: def.allowEmptyValue,
      schema: def.schema ? this.resolveSchema(def.schema) : { type: "string" },
      example: this.options.includeExamples ? def.example : undefined,
      examples: this.options.includeExamples ? def.examples : undefined,
    };
  }

  /**
   * Build request body
   */
  private buildRequestBody(def: RequestBodyDefinition): RequestBodyObject {
    const content: ContentObject = {};

    for (const [mediaType, mediaContent] of Object.entries(def.content)) {
      const mediaTypeObj: MediaTypeObject = {
        schema: this.resolveSchema(mediaContent.schema),
      };

      if (this.options.includeExamples && mediaContent.example !== undefined) {
        mediaTypeObj.example = mediaContent.example;
      }

      content[mediaType] = mediaTypeObj;
    }

    return {
      description: def.description,
      required: def.required,
      content,
    };
  }

  /**
   * Build responses object
   */
  private buildResponses(responses: Record<string, ResponseDefinition>): Record<string, ResponseObject> {
    const result: Record<string, ResponseObject> = {};

    for (const [code, def] of Object.entries(responses)) {
      result[code] = this.buildResponse(def);
    }

    return result;
  }

  /**
   * Build a single response
   */
  private buildResponse(def: ResponseDefinition): ResponseObject {
    const response: ResponseObject = {
      description: def.description,
    };

    if (def.content) {
      response.content = {};
      for (const [mediaType, mediaContent] of Object.entries(def.content)) {
        response.content[mediaType] = {
          schema: this.resolveSchema(mediaContent.schema),
          example: this.options.includeExamples ? mediaContent.example : undefined,
          examples: this.options.includeExamples ? mediaContent.examples : undefined,
        };
      }
    }

    if (def.headers) {
      response.headers = {};
      for (const [name, header] of Object.entries(def.headers)) {
        response.headers[name] = {
          description: header.description,
          schema: header.schema ? this.resolveSchema(header.schema) : undefined,
        };
      }
    }

    return response;
  }

  /**
   * Resolve schema definition
   */
  private resolveSchema(def: SchemaDefinition): SchemaObject {
    // Check if it's a Zod schema marker
    if (def && typeof def === "object" && "_zodSchema" in def) {
      // This should be converted by zodToSchema before being passed
      return def as unknown as SchemaObject;
    }

    return def as SchemaObject;
  }

  /**
   * Build schemas object
   */
  private buildSchemas(): Record<string, SchemaObject> | undefined {
    if (this.schemas.size === 0) {
      return undefined;
    }

    const schemas: Record<string, SchemaObject> = {};
    const sortedNames = this.options.sortTags
      ? Array.from(this.schemas.keys()).sort()
      : Array.from(this.schemas.keys());

    for (const name of sortedNames) {
      schemas[name] = this.schemas.get(name) as SchemaObject;
    }

    return schemas;
  }

  /**
   * Build tags array
   */
  private buildTags() {
    if (!this.config.tags) {
      // Auto-generate tags from routes
      const tagSet = new Set<string>();
      for (const route of this.routes) {
        if (route.operation.tags) {
          for (const tag of route.operation.tags) {
            tagSet.add(tag);
          }
        }
      }

      if (tagSet.size === 0) {
        return undefined;
      }

      const tags = Array.from(tagSet).map((name) => ({ name }));
      return this.options.sortTags ? tags.sort((a, b) => a.name.localeCompare(b.name)) : tags;
    }

    return this.options.sortTags
      ? [...this.config.tags].sort((a, b) => a.name.localeCompare(b.name))
      : this.config.tags;
  }

  /**
   * Normalize path pattern (convert :param to {param})
   */
  private normalizePathPattern(path: string): string {
    return path.replace(/:([a-zA-Z_][a-zA-Z0-9_]*)/g, "{$1}");
  }

  /**
   * Export as JSON string
   */
  toJSON(pretty = true): string {
    const doc = this.build();
    return pretty ? JSON.stringify(doc, null, 2) : JSON.stringify(doc);
  }

  /**
   * Export as YAML string
   */
  toYAML(): string {
    const doc = this.build();
    return jsonToYaml(doc);
  }
}

/**
 * Simple JSON to YAML converter
 */
function jsonToYaml(obj: unknown, indent = 0): string {
  const spaces = "  ".repeat(indent);

  if (obj === null) {
    return "null";
  }

  if (obj === undefined) {
    return "";
  }

  if (typeof obj === "string") {
    // Check if string needs quoting
    if (
      obj.includes("\n") ||
      obj.includes(":") ||
      obj.includes("#") ||
      obj.includes("'") ||
      obj.includes('"') ||
      obj.startsWith(" ") ||
      obj.endsWith(" ") ||
      /^[0-9]/.test(obj) ||
      ["true", "false", "null", "yes", "no", "on", "off"].includes(obj.toLowerCase())
    ) {
      // Use literal block style for multiline
      if (obj.includes("\n")) {
        const lines = obj.split("\n").map((line) => spaces + "  " + line);
        return "|\n" + lines.join("\n");
      }
      // Quote the string
      return `"${obj.replace(/"/g, '\\"')}"`;
    }
    return obj;
  }

  if (typeof obj === "number" || typeof obj === "boolean") {
    return String(obj);
  }

  if (Array.isArray(obj)) {
    if (obj.length === 0) {
      return "[]";
    }
    return obj
      .map((item) => {
        const value = jsonToYaml(item, indent + 1);
        if (typeof item === "object" && item !== null) {
          return `${spaces}- ${value.trim().replace(/^\s+/, "")}`;
        }
        return `${spaces}- ${value}`;
      })
      .join("\n");
  }

  if (typeof obj === "object") {
    const entries = Object.entries(obj).filter(([, v]) => v !== undefined);
    if (entries.length === 0) {
      return "{}";
    }
    return entries
      .map(([key, value]) => {
        const yamlValue = jsonToYaml(value, indent + 1);
        if (typeof value === "object" && value !== null && !Array.isArray(value)) {
          return `${spaces}${key}:\n${yamlValue}`;
        }
        if (Array.isArray(value) && value.length > 0) {
          return `${spaces}${key}:\n${yamlValue}`;
        }
        return `${spaces}${key}: ${yamlValue}`;
      })
      .join("\n");
  }

  return String(obj);
}

/**
 * Create a new OpenAPI builder
 */
export function createOpenAPIBuilder(
  config: OpenAPIConfig,
  options?: DocumentBuilderOptions
): OpenAPIBuilder {
  return new OpenAPIBuilder(config, options);
}
