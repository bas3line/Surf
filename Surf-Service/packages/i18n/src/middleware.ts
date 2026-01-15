/**
 * i18n Middleware
 * Hono middleware for request localization
 */

import type { Context, MiddlewareHandler, Env } from "hono";
import type { I18n, I18nConfig, LocaleCode, TranslationDictionary } from "./types.js";
import { createI18n, findBestLocale } from "./core.js";

/**
 * i18n middleware options
 */
export interface I18nMiddlewareOptions extends I18nConfig {
  /** Cookie name for locale preference */
  cookieName?: string;
  /** Query parameter for locale override */
  queryParam?: string;
  /** Custom locale detector */
  detectLocale?: (c: Context) => LocaleCode | null;
  /** Initial translations */
  translations?: Record<LocaleCode, TranslationDictionary>;
}

/**
 * Create i18n middleware
 */
export function i18n<E extends Env = Env>(
  options: I18nMiddlewareOptions
): MiddlewareHandler<E> {
  const {
    cookieName = "locale",
    queryParam = "lang",
    detectLocale,
    translations,
    ...config
  } = options;

  return async (c, next) => {
    // Create i18n instance for this request
    const i18nInstance = createI18n(config, translations);

    // Detect locale in order of priority:
    // 1. Custom detector
    // 2. Query parameter
    // 3. Cookie
    // 4. Accept-Language header
    // 5. Default locale

    let locale: LocaleCode | null = null;

    // Custom detector
    if (detectLocale) {
      locale = detectLocale(c);
    }

    // Query parameter
    if (!locale) {
      const queryLocale = c.req.query(queryParam);
      if (queryLocale && i18nInstance.isLocaleSupported(queryLocale)) {
        locale = queryLocale;
      }
    }

    // Cookie
    if (!locale) {
      const cookieLocale = getCookie(c, cookieName);
      if (cookieLocale && i18nInstance.isLocaleSupported(cookieLocale)) {
        locale = cookieLocale;
      }
    }

    // Accept-Language header
    if (!locale) {
      const acceptLanguage = c.req.header("Accept-Language") ?? "";
      locale = findBestLocale(acceptLanguage, config.supportedLocales, config.defaultLocale);
    }

    // Set locale
    if (locale && locale !== config.defaultLocale) {
      await i18nInstance.setLocale(locale);
    }

    // Store in context
    c.set("i18n" as never, i18nInstance as never);
    c.set("locale" as never, i18nInstance.locale as never);

    // Add helper to response headers
    c.header("Content-Language", i18nInstance.locale);

    await next();
  };
}

/**
 * Get i18n instance from context
 */
export function getI18n(c: Context): I18n {
  const i18nInstance = c.get("i18n" as never) as I18n | undefined;
  if (!i18nInstance) {
    throw new Error("i18n middleware not initialized");
  }
  return i18nInstance;
}

/**
 * Get current locale from context
 */
export function getLocale(c: Context): LocaleCode {
  return (c.get("locale" as never) as LocaleCode) ?? "en";
}

/**
 * Translation helper for use in route handlers
 */
export function t(c: Context, key: string, variables?: Record<string, string | number | boolean>): string {
  return getI18n(c).t(key, variables);
}

/**
 * Plural translation helper
 */
export function tp(
  c: Context,
  key: string,
  count: number,
  variables?: Record<string, string | number | boolean>
): string {
  return getI18n(c).tp(key, count, variables);
}

/**
 * Format date helper
 */
export function formatDate(c: Context, date: Date, options?: Intl.DateTimeFormatOptions): string {
  return getI18n(c).formatDate(date, options);
}

/**
 * Format number helper
 */
export function formatNumber(c: Context, value: number, options?: Intl.NumberFormatOptions): string {
  return getI18n(c).formatNumber(value, options);
}

/**
 * Format currency helper
 */
export function formatCurrency(
  c: Context,
  value: number,
  currency: string,
  options?: Intl.NumberFormatOptions
): string {
  return getI18n(c).formatCurrency(value, currency, options);
}

/**
 * Create localized error response
 */
export function localizedError(
  c: Context,
  code: string,
  messageKey: string,
  status: number,
  variables?: Record<string, string | number | boolean>
): Response {
  const message = t(c, messageKey, variables);
  return c.json(
    { error: { code, message, status } },
    status as Parameters<typeof c.json>[1]
  );
}

/**
 * Locale switcher helper - returns available locales with URLs
 */
export function getLocaleSwitcher(
  c: Context,
  supportedLocales: LocaleCode[]
): Array<{ locale: LocaleCode; url: string; current: boolean }> {
  const currentLocale = getLocale(c);
  const baseUrl = new URL(c.req.url);

  return supportedLocales.map((locale) => {
    const url = new URL(baseUrl);
    url.searchParams.set("lang", locale);
    return {
      locale,
      url: url.toString(),
      current: locale === currentLocale,
    };
  });
}

/**
 * Set locale cookie
 */
export function setLocaleCookie(
  c: Context,
  locale: LocaleCode,
  options: {
    maxAge?: number;
    path?: string;
    domain?: string;
    secure?: boolean;
    httpOnly?: boolean;
    sameSite?: "Strict" | "Lax" | "None";
  } = {}
): void {
  const {
    maxAge = 365 * 24 * 60 * 60, // 1 year
    path = "/",
    secure = true,
    httpOnly = false,
    sameSite = "Lax",
  } = options;

  let cookie = `locale=${locale}; Max-Age=${maxAge}; Path=${path}; SameSite=${sameSite}`;

  if (options.domain) {
    cookie += `; Domain=${options.domain}`;
  }

  if (secure) {
    cookie += "; Secure";
  }

  if (httpOnly) {
    cookie += "; HttpOnly";
  }

  c.header("Set-Cookie", cookie);
}

/**
 * Simple cookie getter (basic implementation)
 */
function getCookie(c: Context, name: string): string | null {
  const cookies = c.req.header("Cookie") ?? "";
  const match = cookies.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1] ?? "") : null;
}
