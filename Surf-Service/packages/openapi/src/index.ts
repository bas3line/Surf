/**
 * OpenAPI Package
 * API documentation with OpenAPI 3.1 support
 */

// Types
export * from "./types.js";

// Builder
export { OpenAPIBuilder, createOpenAPIBuilder } from "./builder.js";

// Zod integration
export {
  zodToSchema,
  zodSchemasToMap,
  schemaRef,
  zodArraySchema,
  paginatedSchema,
  errorSchema,
  successSchema,
  type ZodToSchemaOptions,
} from "./zod.js";

// Decorators and helpers
export {
  route,
  get,
  post,
  put,
  patch,
  del,
  operation,
  pathParam,
  queryParam,
  headerParam,
  jsonBody,
  formBody,
  jsonResponse,
  emptyResponse,
  responses,
  schemas,
  security,
} from "./decorators.js";

// Swagger UI
export {
  generateSwaggerUIHtml,
  generateReDocHtml,
  createSwaggerUIMiddleware,
  createReDocMiddleware,
  type SwaggerUIOptions,
} from "./swagger-ui.js";
