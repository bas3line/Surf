/**
 * Tenancy Middleware
 * Hono middleware for multi-tenant request handling
 */

import type { Context, MiddlewareHandler, Env } from "hono";
import type {
  Tenant,
  TenantContext,
  TenantLimits,
  TenantUsage,
  TenancyConfig,
  IdentificationMethod,
} from "./types.js";

/**
 * In-memory tenant cache
 */
const tenantCache = new Map<string, { tenant: Tenant; expiresAt: number }>();

/**
 * Extract tenant identifier from request
 */
function extractTenantIdentifier(
  c: Context,
  method: IdentificationMethod,
  config: TenancyConfig
): string | null {
  switch (method) {
    case "subdomain": {
      const host = c.req.header("host") ?? "";
      const parts = host.split(".");
      if (parts.length >= 3) {
        return parts[0] ?? null;
      }
      return null;
    }

    case "path": {
      const path = c.req.path;
      const match = path.match(/^\/([^/]+)/);
      return match?.[1] ?? null;
    }

    case "header": {
      const headerName = config.headerName ?? "X-Tenant-ID";
      return c.req.header(headerName) ?? null;
    }

    case "jwt_claim": {
      // Assumes JWT has been parsed and stored in context
      const user = c.get("user") as Record<string, unknown> | undefined;
      if (user && config.jwtClaim) {
        return (user[config.jwtClaim] as string) ?? null;
      }
      return null;
    }

    default:
      return null;
  }
}

/**
 * Get tenant from cache or resolver
 */
async function resolveTenant(
  identifier: string,
  config: TenancyConfig
): Promise<Tenant | null> {
  // Check cache
  if (config.cacheEnabled !== false) {
    const cached = tenantCache.get(identifier);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.tenant;
    }
  }

  // Resolve tenant
  const tenant = await config.resolver(identifier);

  // Cache result
  if (tenant && config.cacheEnabled !== false) {
    const ttl = (config.cacheTtl ?? 300) * 1000;
    tenantCache.set(identifier, {
      tenant,
      expiresAt: Date.now() + ttl,
    });
  }

  return tenant;
}

/**
 * Create tenant context
 */
function createTenantContext(
  tenant: Tenant,
  usage?: TenantUsage
): TenantContext {
  return {
    tenant,
    usage,
    dbPrefix: getDbPrefix(tenant),
    isAllowed: (feature: string) => tenant.features[feature] === true,
    isLimitReached: (limit: keyof TenantLimits) => {
      const limitValue = tenant.limits[limit];
      if (typeof limitValue !== "number" || limitValue === -1) {
        return false; // Unlimited
      }
      if (!usage) {
        return false;
      }
      const usageValue = getUsageValue(usage, limit);
      return usageValue >= limitValue;
    },
    getRemainingQuota: (limit: keyof TenantLimits) => {
      const limitValue = tenant.limits[limit];
      if (typeof limitValue !== "number" || limitValue === -1) {
        return Infinity;
      }
      if (!usage) {
        return limitValue;
      }
      const usageValue = getUsageValue(usage, limit);
      return Math.max(0, limitValue - usageValue);
    },
  };
}

/**
 * Get database prefix for tenant
 */
function getDbPrefix(tenant: Tenant): string {
  if (tenant.schemaName) {
    return tenant.schemaName + ".";
  }
  return "";
}

/**
 * Get usage value for a limit
 */
function getUsageValue(usage: TenantUsage, limit: keyof TenantLimits): number {
  const mapping: Partial<Record<keyof TenantLimits, keyof TenantUsage>> = {
    maxUsers: "users",
    maxStorage: "storage",
    maxApiRequests: "apiRequests",
    maxRecordingMinutes: "recordingMinutes",
  };
  const usageKey = mapping[limit];
  if (usageKey) {
    return (usage[usageKey] as number) ?? 0;
  }
  return 0;
}

/**
 * Tenancy middleware options
 */
export interface TenancyMiddlewareOptions extends TenancyConfig {
  /** Skip tenancy for these paths */
  excludePaths?: string[];
  /** Usage resolver (optional) */
  usageResolver?: (tenantId: string) => Promise<TenantUsage | undefined>;
  /** On tenant not found */
  onNotFound?: (c: Context, identifier: string | null) => Response | Promise<Response>;
  /** On tenant suspended */
  onSuspended?: (c: Context, tenant: Tenant) => Response | Promise<Response>;
}

/**
 * Create tenancy middleware
 */
export function tenancy<E extends Env = Env>(
  options: TenancyMiddlewareOptions
): MiddlewareHandler<E> {
  return async (c, next) => {
    // Check excluded paths
    if (options.excludePaths?.some((path) => c.req.path.startsWith(path))) {
      return next();
    }

    // Extract tenant identifier
    const identifier = extractTenantIdentifier(c, options.identification, options);

    // Use default tenant if no identifier
    const resolveId = identifier ?? options.defaultTenant;

    if (!resolveId) {
      if (options.onNotFound) {
        return options.onNotFound(c, identifier);
      }
      return c.json(
        { error: { code: "TENANT_NOT_FOUND", message: "Tenant not specified", status: 400 } },
        400
      );
    }

    // Resolve tenant
    const tenant = await resolveTenant(resolveId, options);

    if (!tenant) {
      if (options.onNotFound) {
        return options.onNotFound(c, resolveId);
      }
      return c.json(
        { error: { code: "TENANT_NOT_FOUND", message: "Tenant not found", status: 404 } },
        404
      );
    }

    // Check tenant status
    if (tenant.status === "suspended") {
      if (options.onSuspended) {
        return options.onSuspended(c, tenant);
      }
      return c.json(
        { error: { code: "TENANT_SUSPENDED", message: "Tenant account is suspended", status: 403 } },
        403
      );
    }

    if (tenant.status !== "active") {
      return c.json(
        { error: { code: "TENANT_INACTIVE", message: "Tenant account is not active", status: 403 } },
        403
      );
    }

    // Get usage if resolver provided
    const usage = options.usageResolver
      ? await options.usageResolver(tenant.id)
      : undefined;

    // Create tenant context and store in context
    const tenantContext = createTenantContext(tenant, usage);
    c.set("tenant" as never, tenantContext as never);
    c.set("tenantId" as never, tenant.id as never);

    // Log if logger provided
    options.logger?.(`Tenant: ${tenant.slug}`, { tenantId: tenant.id });

    await next();
  };
}

/**
 * Require specific feature middleware
 */
export function requireFeature<E extends Env = Env>(
  feature: string
): MiddlewareHandler<E> {
  return async (c, next) => {
    const tenantContext = c.get("tenant" as never) as TenantContext | undefined;

    if (!tenantContext) {
      return c.json(
        { error: { code: "NO_TENANT", message: "Tenant context not found", status: 500 } },
        500
      );
    }

    if (!tenantContext.isAllowed(feature)) {
      return c.json(
        {
          error: {
            code: "FEATURE_NOT_AVAILABLE",
            message: `Feature '${feature}' is not available on your plan`,
            status: 403,
          },
        },
        403
      );
    }

    await next();
  };
}

/**
 * Check limit middleware
 */
export function checkLimit<E extends Env = Env>(
  limit: keyof TenantLimits
): MiddlewareHandler<E> {
  return async (c, next) => {
    const tenantContext = c.get("tenant" as never) as TenantContext | undefined;

    if (!tenantContext) {
      return c.json(
        { error: { code: "NO_TENANT", message: "Tenant context not found", status: 500 } },
        500
      );
    }

    if (tenantContext.isLimitReached(limit)) {
      return c.json(
        {
          error: {
            code: "LIMIT_REACHED",
            message: `You have reached your ${limit} limit`,
            status: 429,
          },
        },
        429
      );
    }

    await next();
  };
}

/**
 * Get tenant from context helper
 */
export function getTenant(c: Context): TenantContext | null {
  return (c.get("tenant" as never) as TenantContext) ?? null;
}

/**
 * Get tenant ID from context helper
 */
export function getTenantId(c: Context): string | null {
  return (c.get("tenantId" as never) as string) ?? null;
}

/**
 * Clear tenant cache
 */
export function clearTenantCache(identifier?: string): void {
  if (identifier) {
    tenantCache.delete(identifier);
  } else {
    tenantCache.clear();
  }
}
