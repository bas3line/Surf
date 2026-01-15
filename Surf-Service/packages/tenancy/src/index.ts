/**
 * Tenancy Package
 * Multi-tenant architecture support
 */

// Types
export * from "./types.js";

// Middleware
export {
  tenancy,
  requireFeature,
  checkLimit,
  getTenant,
  getTenantId,
  clearTenantCache,
  type TenancyMiddlewareOptions,
} from "./middleware.js";

// Database helpers
export {
  getQualifiedTable,
  addTenantFilter,
  TenantQueryBuilder,
  createTenantQueryBuilder,
  schemaManagement,
  rowLevelSecurity,
  type TenantQueryOptions,
} from "./database.js";
