/**
 * i18n Package
 * Internationalization and localization support
 */

// Types
export * from "./types.js";

// Core
export {
  createI18n,
  parseAcceptLanguage,
  findBestLocale,
  flattenTranslations,
  unflattenTranslations,
} from "./core.js";

// Middleware
export {
  i18n,
  getI18n,
  getLocale,
  t,
  tp,
  formatDate,
  formatNumber,
  formatCurrency,
  localizedError,
  getLocaleSwitcher,
  setLocaleCookie,
  type I18nMiddlewareOptions,
} from "./middleware.js";
