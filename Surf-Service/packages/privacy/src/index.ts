/**
 * Privacy Package
 * GDPR compliance and data privacy tools
 */

// Types
export * from "./types.js";

// Data export
export {
  DataExporter,
  createDataExporter,
  dataSources,
  type DataSource,
  type ExportOptions,
} from "./data-export.js";

// Data deletion
export {
  DataDeletionManager,
  createDeletionManager,
  anonymize,
  deletionHandlers,
  type DeletionHandler,
  type DeletionOptions,
} from "./data-deletion.js";

// Consent management
export {
  ConsentManager,
  createConsentManager,
  createInMemoryConsentStorage,
  commonPurposes,
  type ConsentPurpose,
  type ConsentStorage,
  type ConsentManagerOptions,
} from "./consent.js";
