/**
 * Mock Database
 * In-memory database mock for testing
 */

import type { MockDatabase } from "../types.js";

/**
 * Create a mock database instance
 */
export function createMockDatabase(): MockDatabase {
  const data: Map<string, Map<string, unknown>> = new Map();

  const getTable = <T>(table: string): Map<string, T> => {
    if (!data.has(table)) {
      data.set(table, new Map());
    }
    return data.get(table) as Map<string, T>;
  };

  return {
    async query<T>(_sql: string, _params?: unknown[]): Promise<T[]> {
      // Simple mock - returns empty array
      // In real tests, you'd parse SQL or use a mock implementation
      return [];
    },

    async insert<T extends { id?: string }>(table: string, record: Partial<T>): Promise<T> {
      const tableData = getTable<T>(table);
      const id = (record as { id?: string }).id || crypto.randomUUID();
      const newRecord = {
        ...record,
        id,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as T;
      tableData.set(id, newRecord);
      return newRecord;
    },

    async update<T extends { id?: string }>(table: string, id: string, updates: Partial<T>): Promise<T> {
      const tableData = getTable<T>(table);
      const existing = tableData.get(id);
      if (!existing) {
        throw new Error(`Record not found: ${table}/${id}`);
      }
      const updated = {
        ...existing,
        ...updates,
        updatedAt: new Date(),
      } as T;
      tableData.set(id, updated);
      return updated;
    },

    async delete(table: string, id: string): Promise<boolean> {
      const tableData = getTable(table);
      return tableData.delete(id);
    },

    async findById<T>(table: string, id: string): Promise<T | null> {
      const tableData = getTable<T>(table);
      return tableData.get(id) || null;
    },

    async findMany<T>(table: string, where?: Record<string, unknown>): Promise<T[]> {
      const tableData = getTable<T>(table);
      const records = Array.from(tableData.values());

      if (!where) {
        return records;
      }

      return records.filter((record) => {
        return Object.entries(where).every(([key, value]) => {
          return (record as Record<string, unknown>)[key] === value;
        });
      });
    },

    reset(): void {
      data.clear();
    },

    seed<T extends { id?: string }>(table: string, records: T[]): void {
      const tableData = getTable<T>(table);
      for (const record of records) {
        const id = record.id || crypto.randomUUID();
        tableData.set(id, { ...record, id } as T);
      }
    },
  };
}

/**
 * Mock transaction wrapper
 */
export function createMockTransaction(db: MockDatabase) {
  let committed = false;
  let rolledBack = false;

  return {
    db,
    commit: async () => {
      committed = true;
    },
    rollback: async () => {
      rolledBack = true;
    },
    isCommitted: () => committed,
    isRolledBack: () => rolledBack,
  };
}

/**
 * Create a mock Drizzle-like query builder
 */
export function createMockQueryBuilder<T>(data: T[]) {
  let _where: ((item: T) => boolean) | null = null;
  let _limit: number | null = null;
  let _offset = 0;
  let _orderBy: ((a: T, b: T) => number) | null = null;

  const builder = {
    where(predicate: (item: T) => boolean) {
      _where = predicate;
      return builder;
    },

    limit(n: number) {
      _limit = n;
      return builder;
    },

    offset(n: number) {
      _offset = n;
      return builder;
    },

    orderBy(compareFn: (a: T, b: T) => number) {
      _orderBy = compareFn;
      return builder;
    },

    async execute(): Promise<T[]> {
      let result = [...data];

      if (_where) {
        result = result.filter(_where);
      }

      if (_orderBy) {
        result.sort(_orderBy);
      }

      if (_offset > 0) {
        result = result.slice(_offset);
      }

      if (_limit !== null) {
        result = result.slice(0, _limit);
      }

      return result;
    },

    async first(): Promise<T | null> {
      const results = await this.execute();
      return results[0] || null;
    },
  };

  return builder;
}
