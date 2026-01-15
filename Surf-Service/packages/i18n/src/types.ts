/**
 * Internationalization Types
 * Type definitions for i18n support
 */

/**
 * Locale code (e.g., 'en', 'en-US', 'ja', 'fr-CA')
 */
export type LocaleCode = string;

/**
 * Translation key path (e.g., 'common.errors.not_found')
 */
export type TranslationKey = string;

/**
 * Translation value - can be string or nested object
 */
export type TranslationValue = string | TranslationObject;

/**
 * Nested translation object
 */
export interface TranslationObject {
  [key: string]: TranslationValue;
}

/**
 * Translation dictionary for a locale
 */
export type TranslationDictionary = TranslationObject;

/**
 * Plural forms
 */
export interface PluralForms {
  zero?: string;
  one: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}

/**
 * Interpolation variables
 */
export type InterpolationVariables = Record<string, string | number | boolean>;

/**
 * Date/time formatting options
 */
export interface DateTimeFormatOptions {
  dateStyle?: "full" | "long" | "medium" | "short";
  timeStyle?: "full" | "long" | "medium" | "short";
  hour12?: boolean;
  timeZone?: string;
  weekday?: "long" | "short" | "narrow";
  era?: "long" | "short" | "narrow";
  year?: "numeric" | "2-digit";
  month?: "numeric" | "2-digit" | "long" | "short" | "narrow";
  day?: "numeric" | "2-digit";
  hour?: "numeric" | "2-digit";
  minute?: "numeric" | "2-digit";
  second?: "numeric" | "2-digit";
}

/**
 * Number formatting options
 */
export interface NumberFormatOptions {
  style?: "decimal" | "currency" | "percent" | "unit";
  currency?: string;
  currencyDisplay?: "symbol" | "narrowSymbol" | "code" | "name";
  unit?: string;
  unitDisplay?: "short" | "long" | "narrow";
  minimumIntegerDigits?: number;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  minimumSignificantDigits?: number;
  maximumSignificantDigits?: number;
  notation?: "standard" | "scientific" | "engineering" | "compact";
  compactDisplay?: "short" | "long";
}

/**
 * Relative time formatting options
 */
export interface RelativeTimeFormatOptions {
  numeric?: "always" | "auto";
  style?: "long" | "short" | "narrow";
}

/**
 * Locale metadata
 */
export interface LocaleMetadata {
  /** Locale code */
  code: LocaleCode;
  /** Display name in that locale */
  name: string;
  /** Display name in English */
  englishName: string;
  /** Writing direction */
  direction: "ltr" | "rtl";
  /** Date format pattern */
  dateFormat?: string;
  /** Time format pattern */
  timeFormat?: string;
  /** Currency code */
  currency?: string;
  /** Number format */
  numberFormat?: {
    decimal: string;
    thousands: string;
  };
}

/**
 * i18n configuration
 */
export interface I18nConfig {
  /** Default locale */
  defaultLocale: LocaleCode;
  /** Supported locales */
  supportedLocales: LocaleCode[];
  /** Fallback locale chain */
  fallbackLocales?: Record<LocaleCode, LocaleCode[]>;
  /** Missing translation handler */
  onMissingTranslation?: (key: TranslationKey, locale: LocaleCode) => string | undefined;
  /** Interpolation options */
  interpolation?: {
    prefix?: string;
    suffix?: string;
    escapeValue?: boolean;
  };
  /** Load translations function */
  loadTranslations?: (locale: LocaleCode) => Promise<TranslationDictionary>;
  /** Logger */
  logger?: (message: string, data?: unknown) => void;
}

/**
 * i18n instance
 */
export interface I18n {
  /** Current locale */
  locale: LocaleCode;
  /** Available locales */
  locales: LocaleCode[];
  /** Translate a key */
  t: (key: TranslationKey, variables?: InterpolationVariables) => string;
  /** Translate with pluralization */
  tp: (key: TranslationKey, count: number, variables?: InterpolationVariables) => string;
  /** Format a date */
  formatDate: (date: Date, options?: DateTimeFormatOptions) => string;
  /** Format a number */
  formatNumber: (value: number, options?: NumberFormatOptions) => string;
  /** Format currency */
  formatCurrency: (value: number, currency: string, options?: NumberFormatOptions) => string;
  /** Format relative time */
  formatRelativeTime: (value: number, unit: Intl.RelativeTimeFormatUnit, options?: RelativeTimeFormatOptions) => string;
  /** Change locale */
  setLocale: (locale: LocaleCode) => Promise<void>;
  /** Check if locale is supported */
  isLocaleSupported: (locale: LocaleCode) => boolean;
  /** Get locale metadata */
  getLocaleMetadata: (locale: LocaleCode) => LocaleMetadata | undefined;
  /** Check if translation exists */
  hasTranslation: (key: TranslationKey) => boolean;
}

/**
 * Common supported locales with metadata
 */
export const COMMON_LOCALES: Record<string, LocaleMetadata> = {
  en: {
    code: "en",
    name: "English",
    englishName: "English",
    direction: "ltr",
    currency: "USD",
    numberFormat: { decimal: ".", thousands: "," },
  },
  "en-US": {
    code: "en-US",
    name: "English (US)",
    englishName: "English (US)",
    direction: "ltr",
    currency: "USD",
    numberFormat: { decimal: ".", thousands: "," },
  },
  "en-GB": {
    code: "en-GB",
    name: "English (UK)",
    englishName: "English (UK)",
    direction: "ltr",
    currency: "GBP",
    numberFormat: { decimal: ".", thousands: "," },
  },
  es: {
    code: "es",
    name: "Espanol",
    englishName: "Spanish",
    direction: "ltr",
    currency: "EUR",
    numberFormat: { decimal: ",", thousands: "." },
  },
  fr: {
    code: "fr",
    name: "Francais",
    englishName: "French",
    direction: "ltr",
    currency: "EUR",
    numberFormat: { decimal: ",", thousands: " " },
  },
  de: {
    code: "de",
    name: "Deutsch",
    englishName: "German",
    direction: "ltr",
    currency: "EUR",
    numberFormat: { decimal: ",", thousands: "." },
  },
  ja: {
    code: "ja",
    name: "Japanese",
    englishName: "Japanese",
    direction: "ltr",
    currency: "JPY",
    numberFormat: { decimal: ".", thousands: "," },
  },
  zh: {
    code: "zh",
    name: "Chinese",
    englishName: "Chinese",
    direction: "ltr",
    currency: "CNY",
    numberFormat: { decimal: ".", thousands: "," },
  },
  ko: {
    code: "ko",
    name: "Korean",
    englishName: "Korean",
    direction: "ltr",
    currency: "KRW",
    numberFormat: { decimal: ".", thousands: "," },
  },
  ar: {
    code: "ar",
    name: "Arabic",
    englishName: "Arabic",
    direction: "rtl",
    currency: "SAR",
    numberFormat: { decimal: ".", thousands: "," },
  },
  he: {
    code: "he",
    name: "Hebrew",
    englishName: "Hebrew",
    direction: "rtl",
    currency: "ILS",
    numberFormat: { decimal: ".", thousands: "," },
  },
  pt: {
    code: "pt",
    name: "Portugues",
    englishName: "Portuguese",
    direction: "ltr",
    currency: "EUR",
    numberFormat: { decimal: ",", thousands: "." },
  },
  ru: {
    code: "ru",
    name: "Russian",
    englishName: "Russian",
    direction: "ltr",
    currency: "RUB",
    numberFormat: { decimal: ",", thousands: " " },
  },
  it: {
    code: "it",
    name: "Italiano",
    englishName: "Italian",
    direction: "ltr",
    currency: "EUR",
    numberFormat: { decimal: ",", thousands: "." },
  },
  nl: {
    code: "nl",
    name: "Nederlands",
    englishName: "Dutch",
    direction: "ltr",
    currency: "EUR",
    numberFormat: { decimal: ",", thousands: "." },
  },
};
