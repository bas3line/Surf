/**
 * Tenant Database Helpers
 * Database utilities for multi-tenant queries
 */

import type { Tenant, IsolationStrategy } from "./types.js";

/**
 * Query builder options
 */
export interface TenantQueryOptions {
  /** Tenant to scope query to */
  tenant: Tenant;
  /** Isolation strategy */
  isolation: IsolationStrategy;
  /** Table name */
  table: string;
  /** Tenant ID column name (for shared_database) */
  tenantColumn?: string;
}

/**
 * Get qualified table name for tenant
 */
export function getQualifiedTable(
  table: string,
  tenant: Tenant,
  isolation: IsolationStrategy
): string {
  switch (isolation) {
    case "shared_schema":
      return tenant.schemaName ? `"${tenant.schemaName}"."${table}"` : `"${table}"`;
    case "dedicated_database":
      // Assumes connection is already to the right database
      return `"${table}"`;
    case "shared_database":
    default:
      return `"${table}"`;
  }
}

/**
 * Add tenant filter to WHERE clause
 */
export function addTenantFilter(
  where: string,
  tenant: Tenant,
  isolation: IsolationStrategy,
  tenantColumn = "tenant_id"
): string {
  if (isolation !== "shared_database") {
    return where;
  }

  const tenantCondition = `"${tenantColumn}" = '${tenant.id}'`;

  if (!where || where.trim() === "") {
    return tenantCondition;
  }

  return `(${where}) AND ${tenantCondition}`;
}

/**
 * SQL query builder for tenant-scoped queries
 */
export class TenantQueryBuilder {
  private tenant: Tenant;
  private isolation: IsolationStrategy;
  private tenantColumn: string;

  constructor(
    tenant: Tenant,
    isolation: IsolationStrategy,
    tenantColumn = "tenant_id"
  ) {
    this.tenant = tenant;
    this.isolation = isolation;
    this.tenantColumn = tenantColumn;
  }

  /**
   * Get qualified table name
   */
  table(name: string): string {
    return getQualifiedTable(name, this.tenant, this.isolation);
  }

  /**
   * Build SELECT query
   */
  select(
    table: string,
    columns: string | string[] = "*",
    where?: string,
    orderBy?: string,
    limit?: number,
    offset?: number
  ): { sql: string; params: unknown[] } {
    const cols = Array.isArray(columns) ? columns.join(", ") : columns;
    const qualifiedTable = this.table(table);
    const whereClause = this.buildWhere(where);

    let sql = `SELECT ${cols} FROM ${qualifiedTable}`;

    if (whereClause) {
      sql += ` WHERE ${whereClause}`;
    }

    if (orderBy) {
      sql += ` ORDER BY ${orderBy}`;
    }

    if (limit !== undefined) {
      sql += ` LIMIT ${limit}`;
    }

    if (offset !== undefined) {
      sql += ` OFFSET ${offset}`;
    }

    return { sql, params: [] };
  }

  /**
   * Build INSERT query
   */
  insert(
    table: string,
    data: Record<string, unknown>
  ): { sql: string; params: unknown[] } {
    const qualifiedTable = this.table(table);

    // Add tenant_id for shared database
    if (this.isolation === "shared_database") {
      data = { ...data, [this.tenantColumn]: this.tenant.id };
    }

    const columns = Object.keys(data);
    const values = Object.values(data);
    const placeholders = columns.map((_, i) => `$${i + 1}`);

    const sql = `INSERT INTO ${qualifiedTable} (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${placeholders.join(", ")}) RETURNING *`;

    return { sql, params: values };
  }

  /**
   * Build UPDATE query
   */
  update(
    table: string,
    data: Record<string, unknown>,
    where: string,
    whereParams: unknown[] = []
  ): { sql: string; params: unknown[] } {
    const qualifiedTable = this.table(table);
    const columns = Object.keys(data);
    const values = Object.values(data);

    const setClauses = columns.map((col, i) => `"${col}" = $${i + 1}`);
    const whereClause = this.buildWhere(where);

    // Offset where params by number of set values
    const adjustedWhereParams = whereParams.map((_, i) =>
      `$${values.length + i + 1}`
    );

    let sql = `UPDATE ${qualifiedTable} SET ${setClauses.join(", ")}`;

    if (whereClause) {
      sql += ` WHERE ${whereClause.replace(/\$(\d+)/g, (_, n) => adjustedWhereParams[parseInt(n) - 1] ?? `$${n}`)}`;
    }

    sql += " RETURNING *";

    return { sql, params: [...values, ...whereParams] };
  }

  /**
   * Build DELETE query
   */
  delete(
    table: string,
    where: string,
    whereParams: unknown[] = []
  ): { sql: string; params: unknown[] } {
    const qualifiedTable = this.table(table);
    const whereClause = this.buildWhere(where);

    let sql = `DELETE FROM ${qualifiedTable}`;

    if (whereClause) {
      sql += ` WHERE ${whereClause}`;
    }

    sql += " RETURNING *";

    return { sql, params: whereParams };
  }

  /**
   * Build COUNT query
   */
  count(table: string, where?: string): { sql: string; params: unknown[] } {
    const qualifiedTable = this.table(table);
    const whereClause = this.buildWhere(where);

    let sql = `SELECT COUNT(*) as count FROM ${qualifiedTable}`;

    if (whereClause) {
      sql += ` WHERE ${whereClause}`;
    }

    return { sql, params: [] };
  }

  /**
   * Build WHERE clause with tenant filter
   */
  private buildWhere(where?: string): string {
    return addTenantFilter(where ?? "", this.tenant, this.isolation, this.tenantColumn);
  }
}

/**
 * Create tenant-scoped query builder
 */
export function createTenantQueryBuilder(
  tenant: Tenant,
  isolation: IsolationStrategy,
  tenantColumn = "tenant_id"
): TenantQueryBuilder {
  return new TenantQueryBuilder(tenant, isolation, tenantColumn);
}

/**
 * Schema management for shared_schema isolation
 */
export const schemaManagement = {
  /**
   * Create schema for tenant
   */
  createSchema(tenantSlug: string): string {
    const schemaName = `tenant_${tenantSlug}`;
    return `CREATE SCHEMA IF NOT EXISTS "${schemaName}"`;
  },

  /**
   * Drop schema for tenant
   */
  dropSchema(tenantSlug: string): string {
    const schemaName = `tenant_${tenantSlug}`;
    return `DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`;
  },

  /**
   * Set search path to tenant schema
   */
  setSearchPath(tenantSlug: string): string {
    const schemaName = `tenant_${tenantSlug}`;
    return `SET search_path TO "${schemaName}", public`;
  },

  /**
   * Reset search path
   */
  resetSearchPath(): string {
    return `SET search_path TO public`;
  },

  /**
   * Clone tables from template schema to tenant schema
   */
  cloneTables(templateSchema: string, tenantSlug: string, tables: string[]): string[] {
    const schemaName = `tenant_${tenantSlug}`;
    return tables.map(
      (table) =>
        `CREATE TABLE "${schemaName}"."${table}" (LIKE "${templateSchema}"."${table}" INCLUDING ALL)`
    );
  },
};

/**
 * Row-level security helpers for shared_database
 */
export const rowLevelSecurity = {
  /**
   * Enable RLS on table
   */
  enableRLS(table: string): string {
    return `ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`;
  },

  /**
   * Create tenant isolation policy
   */
  createPolicy(table: string, tenantColumn = "tenant_id"): string {
    return `
      CREATE POLICY tenant_isolation_${table} ON "${table}"
      USING ("${tenantColumn}" = current_setting('app.current_tenant')::uuid)
      WITH CHECK ("${tenantColumn}" = current_setting('app.current_tenant')::uuid)
    `;
  },

  /**
   * Set current tenant for session
   */
  setCurrentTenant(tenantId: string): string {
    return `SET app.current_tenant = '${tenantId}'`;
  },

  /**
   * Reset current tenant
   */
  resetCurrentTenant(): string {
    return `RESET app.current_tenant`;
  },
};
