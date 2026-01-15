/**
 * i18n Core
 * Core internationalization functionality
 */

import type {
  LocaleCode,
  TranslationKey,
  TranslationDictionary,
  TranslationValue,
  InterpolationVariables,
  DateTimeFormatOptions,
  NumberFormatOptions,
  RelativeTimeFormatOptions,
  I18nConfig,
  I18n,
  LocaleMetadata,
  PluralForms,
} from "./types.js";
import { COMMON_LOCALES } from "./types.js";

const DEFAULT_CONFIG: Required<Omit<I18nConfig, "loadTranslations" | "onMissingTranslation" | "logger">> & Pick<I18nConfig, "loadTranslations" | "onMissingTranslation" | "logger"> = {
  defaultLocale: "en",
  supportedLocales: ["en"],
  fallbackLocales: {},
  onMissingTranslation: undefined,
  interpolation: {
    prefix: "{{",
    suffix: "}}",
    escapeValue: false,
  },
  loadTranslations: undefined,
  logger: undefined,
};

/**
 * Create an i18n instance
 */
export function createI18n(
  config: I18nConfig,
  initialTranslations?: Record<LocaleCode, TranslationDictionary>
): I18n {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const translations = new Map<LocaleCode, TranslationDictionary>();
  let currentLocale = cfg.defaultLocale;

  // Load initial translations
  if (initialTranslations) {
    for (const [locale, dict] of Object.entries(initialTranslations)) {
      translations.set(locale, dict);
    }
  }

  /**
   * Get value from nested object by key path
   */
  function getNestedValue(obj: TranslationDictionary, keyPath: string): TranslationValue | undefined {
    const keys = keyPath.split(".");
    let current: TranslationValue | undefined = obj;

    for (const key of keys) {
      if (current === undefined || current === null || typeof current !== "object") {
        return undefined;
      }
      current = (current as TranslationDictionary)[key];
    }

    return current;
  }

  /**
   * Interpolate variables into string
   */
  function interpolate(str: string, variables?: InterpolationVariables): string {
    if (!variables) return str;

    const prefix = cfg.interpolation.prefix ?? "{{";
    const suffix = cfg.interpolation.suffix ?? "}}";
    let result = str;

    for (const [key, value] of Object.entries(variables)) {
      const pattern = new RegExp(
        escapeRegex(prefix) + "\\s*" + escapeRegex(key) + "\\s*" + escapeRegex(suffix),
        "g"
      );
      result = result.replace(pattern, String(value));
    }

    return result;
  }

  /**
   * Get translation for key
   */
  function getTranslation(key: TranslationKey, locale: LocaleCode): string | undefined {
    // Try current locale
    const dict = translations.get(locale);
    if (dict) {
      const value = getNestedValue(dict, key);
      if (typeof value === "string") {
        return value;
      }
    }

    // Try fallback locales
    const fallbacks = cfg.fallbackLocales[locale] ?? [];
    for (const fallback of fallbacks) {
      const fallbackDict = translations.get(fallback);
      if (fallbackDict) {
        const value = getNestedValue(fallbackDict, key);
        if (typeof value === "string") {
          return value;
        }
      }
    }

    // Try default locale
    if (locale !== cfg.defaultLocale) {
      const defaultDict = translations.get(cfg.defaultLocale);
      if (defaultDict) {
        const value = getNestedValue(defaultDict, key);
        if (typeof value === "string") {
          return value;
        }
      }
    }

    return undefined;
  }

  /**
   * Get plural form for count
   */
  function getPluralForm(locale: LocaleCode, count: number): keyof PluralForms {
    // Use Intl.PluralRules for proper pluralization
    const rules = new Intl.PluralRules(locale);
    const form = rules.select(count);

    // Map Intl plural rules to our PluralForms
    switch (form) {
      case "zero":
        return "zero";
      case "one":
        return "one";
      case "two":
        return "two";
      case "few":
        return "few";
      case "many":
        return "many";
      default:
        return "other";
    }
  }

  const i18n: I18n = {
    get locale() {
      return currentLocale;
    },

    get locales() {
      return [...cfg.supportedLocales];
    },

    t(key: TranslationKey, variables?: InterpolationVariables): string {
      const translation = getTranslation(key, currentLocale);

      if (translation === undefined) {
        cfg.logger?.(`Missing translation: ${key} (${currentLocale})`);

        if (cfg.onMissingTranslation) {
          const result = cfg.onMissingTranslation(key, currentLocale);
          if (result !== undefined) {
            return interpolate(result, variables);
          }
        }

        // Return key as fallback
        return key;
      }

      return interpolate(translation, variables);
    },

    tp(key: TranslationKey, count: number, variables?: InterpolationVariables): string {
      const form = getPluralForm(currentLocale, count);
      const pluralKey = `${key}_${form}`;
      const fallbackKey = `${key}_other`;

      // Try specific plural form
      let translation = getTranslation(pluralKey, currentLocale);

      // Fall back to "other" form
      if (translation === undefined && form !== "other") {
        translation = getTranslation(fallbackKey, currentLocale);
      }

      // Fall back to base key
      if (translation === undefined) {
        translation = getTranslation(key, currentLocale);
      }

      if (translation === undefined) {
        cfg.logger?.(`Missing plural translation: ${key} (${currentLocale}, count=${count})`);
        return key;
      }

      return interpolate(translation, { ...variables, count });
    },

    formatDate(date: Date, options?: DateTimeFormatOptions): string {
      try {
        const formatter = new Intl.DateTimeFormat(currentLocale, options);
        return formatter.format(date);
      } catch {
        return date.toISOString();
      }
    },

    formatNumber(value: number, options?: NumberFormatOptions): string {
      try {
        const formatter = new Intl.NumberFormat(currentLocale, options);
        return formatter.format(value);
      } catch {
        return String(value);
      }
    },

    formatCurrency(value: number, currency: string, options?: NumberFormatOptions): string {
      try {
        const formatter = new Intl.NumberFormat(currentLocale, {
          style: "currency",
          currency,
          ...options,
        });
        return formatter.format(value);
      } catch {
        return `${currency} ${value.toFixed(2)}`;
      }
    },

    formatRelativeTime(
      value: number,
      unit: Intl.RelativeTimeFormatUnit,
      options?: RelativeTimeFormatOptions
    ): string {
      try {
        const formatter = new Intl.RelativeTimeFormat(currentLocale, options);
        return formatter.format(value, unit);
      } catch {
        return `${value} ${unit}`;
      }
    },

    async setLocale(locale: LocaleCode): Promise<void> {
      if (!cfg.supportedLocales.includes(locale)) {
        cfg.logger?.(`Locale not supported: ${locale}`);
        return;
      }

      // Load translations if not already loaded
      if (!translations.has(locale) && cfg.loadTranslations) {
        try {
          const dict = await cfg.loadTranslations(locale);
          translations.set(locale, dict);
        } catch (error) {
          cfg.logger?.(`Failed to load translations for ${locale}`, error);
          return;
        }
      }

      currentLocale = locale;
      cfg.logger?.(`Locale changed to: ${locale}`);
    },

    isLocaleSupported(locale: LocaleCode): boolean {
      return cfg.supportedLocales.includes(locale);
    },

    getLocaleMetadata(locale: LocaleCode): LocaleMetadata | undefined {
      return COMMON_LOCALES[locale];
    },

    hasTranslation(key: TranslationKey): boolean {
      return getTranslation(key, currentLocale) !== undefined;
    },
  };

  return i18n;
}

/**
 * Escape regex special characters
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parse Accept-Language header
 */
export function parseAcceptLanguage(header: string): Array<{ locale: LocaleCode; quality: number }> {
  if (!header) return [];

  return header
    .split(",")
    .map((part) => {
      const [locale, qualityStr] = part.trim().split(";q=");
      const quality = qualityStr ? parseFloat(qualityStr) : 1;
      return { locale: locale?.trim() ?? "", quality: isNaN(quality) ? 1 : quality };
    })
    .filter((item) => item.locale)
    .sort((a, b) => b.quality - a.quality);
}

/**
 * Find best matching locale from Accept-Language header
 */
export function findBestLocale(
  acceptLanguage: string,
  supportedLocales: LocaleCode[],
  defaultLocale: LocaleCode
): LocaleCode {
  const preferences = parseAcceptLanguage(acceptLanguage);

  for (const { locale } of preferences) {
    // Exact match
    if (supportedLocales.includes(locale)) {
      return locale;
    }

    // Language-only match (e.g., "en-US" matches "en")
    const language = locale.split("-")[0] ?? "";
    if (language && supportedLocales.includes(language)) {
      return language;
    }

    // Find any locale starting with the language
    const match = supportedLocales.find((l) => l.startsWith(language + "-"));
    if (match) {
      return match;
    }
  }

  return defaultLocale;
}

/**
 * Flatten nested translation object to dot notation
 */
export function flattenTranslations(
  obj: TranslationDictionary,
  prefix = ""
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;

    if (typeof value === "string") {
      result[fullKey] = value;
    } else if (typeof value === "object" && value !== null) {
      Object.assign(result, flattenTranslations(value, fullKey));
    }
  }

  return result;
}

/**
 * Unflatten dot notation translations to nested object
 */
export function unflattenTranslations(
  flat: Record<string, string>
): TranslationDictionary {
  const result: TranslationDictionary = {};

  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split(".");
    let current = result;

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i] as string;
      if (!(part in current)) {
        current[part] = {};
      }
      current = current[part] as TranslationDictionary;
    }

    const lastPart = parts[parts.length - 1] as string;
    current[lastPart] = value;
  }

  return result;
}
