/**
 * Data Export
 * Export user data in GDPR-compliant formats
 */

import type { DataCategory, DataExportResult } from "./types.js";

/**
 * Data source configuration
 */
export interface DataSource {
  /** Source name */
  name: string;
  /** Data category */
  category: DataCategory;
  /** Fetch function */
  fetch: (userId: string) => Promise<unknown[]>;
  /** Field transformations (rename, redact sensitive) */
  transform?: (record: unknown) => unknown;
  /** Fields to include (whitelist) */
  includeFields?: string[];
  /** Fields to exclude (blacklist) */
  excludeFields?: string[];
}

/**
 * Export options
 */
export interface ExportOptions {
  /** Export format */
  format: "json" | "csv" | "xml";
  /** Include metadata */
  includeMetadata?: boolean;
  /** Pretty print output */
  prettyPrint?: boolean;
  /** Date format for CSV */
  dateFormat?: string;
}

/**
 * Data exporter class
 */
export class DataExporter {
  private sources: DataSource[] = [];

  /**
   * Register a data source
   */
  registerSource(source: DataSource): this {
    this.sources.push(source);
    return this;
  }

  /**
   * Register multiple data sources
   */
  registerSources(sources: DataSource[]): this {
    this.sources.push(...sources);
    return this;
  }

  /**
   * Export user data
   */
  async export(userId: string, options: ExportOptions = { format: "json" }): Promise<{
    data: string;
    result: DataExportResult;
  }> {
    const exportData: Record<string, unknown[]> = {};
    const recordCounts: Record<DataCategory, number> = {} as Record<DataCategory, number>;
    const categories: DataCategory[] = [];

    // Fetch data from all sources
    for (const source of this.sources) {
      try {
        let records = await source.fetch(userId);

        // Apply transformations
        if (source.transform) {
          records = records.map(source.transform);
        }

        // Filter fields
        if (source.includeFields || source.excludeFields) {
          records = records.map((record) =>
            filterFields(record as Record<string, unknown>, source.includeFields, source.excludeFields)
          );
        }

        if (records.length > 0) {
          exportData[source.name] = records;
          recordCounts[source.category] = (recordCounts[source.category] ?? 0) + records.length;

          if (!categories.includes(source.category)) {
            categories.push(source.category);
          }
        }
      } catch (error) {
        console.error(`Error fetching data from source ${source.name}:`, error);
      }
    }

    // Format data
    let data: string;
    switch (options.format) {
      case "csv":
        data = toCSV(exportData, options);
        break;
      case "xml":
        data = toXML(exportData, options);
        break;
      case "json":
      default:
        data = options.prettyPrint
          ? JSON.stringify(exportData, null, 2)
          : JSON.stringify(exportData);
    }

    const result: DataExportResult = {
      format: options.format,
      categories,
      recordCounts,
      exportedAt: new Date(),
      checksum: await computeChecksum(data),
    };

    return { data, result };
  }

  /**
   * Export specific categories only
   */
  async exportCategories(
    userId: string,
    categories: DataCategory[],
    options: ExportOptions = { format: "json" }
  ): Promise<{ data: string; result: DataExportResult }> {
    const filteredSources = this.sources.filter((s) => categories.includes(s.category));
    const exporter = new DataExporter();
    exporter.registerSources(filteredSources);
    return exporter.export(userId, options);
  }
}

/**
 * Filter object fields
 */
function filterFields(
  record: Record<string, unknown>,
  includeFields?: string[],
  excludeFields?: string[]
): Record<string, unknown> {
  if (includeFields) {
    const filtered: Record<string, unknown> = {};
    for (const field of includeFields) {
      if (field in record) {
        filtered[field] = record[field];
      }
    }
    return filtered;
  }

  if (excludeFields) {
    const filtered = { ...record };
    for (const field of excludeFields) {
      delete filtered[field];
    }
    return filtered;
  }

  return record;
}

/**
 * Convert data to CSV format
 */
function toCSV(data: Record<string, unknown[]>, options: ExportOptions): string {
  const sections: string[] = [];

  for (const [section, records] of Object.entries(data)) {
    if (records.length === 0) continue;

    // Get all headers from first record
    const firstRecord = records[0] as Record<string, unknown>;
    const headers = Object.keys(firstRecord);

    // Section header
    sections.push(`# ${section}`);

    // CSV header
    sections.push(headers.map(escapeCSV).join(","));

    // CSV rows
    for (const record of records) {
      const row = headers.map((h) => {
        const value = (record as Record<string, unknown>)[h];
        return escapeCSV(formatValue(value, options));
      });
      sections.push(row.join(","));
    }

    sections.push(""); // Empty line between sections
  }

  return sections.join("\n");
}

/**
 * Escape CSV value
 */
function escapeCSV(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Convert data to XML format
 */
function toXML(data: Record<string, unknown[]>, options: ExportOptions): string {
  const indent = options.prettyPrint ? "  " : "";
  const newline = options.prettyPrint ? "\n" : "";

  let xml = `<?xml version="1.0" encoding="UTF-8"?>${newline}`;
  xml += `<DataExport>${newline}`;

  for (const [section, records] of Object.entries(data)) {
    xml += `${indent}<${section}>${newline}`;

    for (const record of records) {
      xml += `${indent}${indent}<Record>${newline}`;
      for (const [key, value] of Object.entries(record as Record<string, unknown>)) {
        const xmlValue = escapeXML(formatValue(value, options));
        xml += `${indent}${indent}${indent}<${key}>${xmlValue}</${key}>${newline}`;
      }
      xml += `${indent}${indent}</Record>${newline}`;
    }

    xml += `${indent}</${section}>${newline}`;
  }

  xml += `</DataExport>`;
  return xml;
}

/**
 * Escape XML value
 */
function escapeXML(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Format value for export
 */
function formatValue(value: unknown, _options: ExportOptions): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

/**
 * Compute checksum of data
 */
async function computeChecksum(data: string): Promise<string> {
  // Simple hash for checksum (in production, use crypto.subtle.digest)
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16).padStart(8, "0");
}

/**
 * Create a data exporter instance
 */
export function createDataExporter(): DataExporter {
  return new DataExporter();
}

/**
 * Common data source helpers
 */
export const dataSources = {
  /**
   * Create a user profile data source
   */
  userProfile: (fetch: (userId: string) => Promise<unknown[]>): DataSource => ({
    name: "user_profile",
    category: "personal_data",
    fetch,
    excludeFields: ["password_hash", "two_factor_secret"],
  }),

  /**
   * Create a contact data source
   */
  contacts: (fetch: (userId: string) => Promise<unknown[]>): DataSource => ({
    name: "contacts",
    category: "contact_data",
    fetch,
  }),

  /**
   * Create a calls/communication data source
   */
  calls: (fetch: (userId: string) => Promise<unknown[]>): DataSource => ({
    name: "calls",
    category: "communication_data",
    fetch,
  }),

  /**
   * Create a recordings data source
   */
  recordings: (fetch: (userId: string) => Promise<unknown[]>): DataSource => ({
    name: "recordings",
    category: "communication_data",
    fetch,
    excludeFields: ["transcription_raw", "audio_url"],
  }),

  /**
   * Create an activity log data source
   */
  activityLog: (fetch: (userId: string) => Promise<unknown[]>): DataSource => ({
    name: "activity_log",
    category: "usage_data",
    fetch,
  }),

  /**
   * Create a preferences data source
   */
  preferences: (fetch: (userId: string) => Promise<unknown[]>): DataSource => ({
    name: "preferences",
    category: "preferences",
    fetch,
  }),
};
