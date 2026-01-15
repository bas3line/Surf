/**
 * Swagger UI Integration
 * Serve OpenAPI documentation with Swagger UI
 */

import type { OpenAPIObject } from "./types.js";

/**
 * Swagger UI options
 */
export interface SwaggerUIOptions {
  /** Page title */
  title?: string;
  /** Favicon URL */
  favicon?: string;
  /** Swagger UI bundle CDN URL */
  swaggerUiCdnUrl?: string;
  /** Custom CSS */
  customCss?: string;
  /** Custom JavaScript */
  customJs?: string;
  /** Default expand level for operations */
  docExpansion?: "none" | "list" | "full";
  /** Deep linking enabled */
  deepLinking?: boolean;
  /** Filter by tag */
  filter?: boolean | string;
  /** Persist authorization */
  persistAuthorization?: boolean;
  /** Syntax highlighting theme */
  syntaxHighlight?: {
    theme?: "agate" | "arta" | "monokai" | "nord" | "obsidian" | "tomorrow-night";
  };
  /** Try it out enabled */
  tryItOutEnabled?: boolean;
  /** Request snippets enabled */
  requestSnippetsEnabled?: boolean;
  /** OAuth configuration */
  oauth?: {
    clientId?: string;
    clientSecret?: string;
    appName?: string;
    scopeSeparator?: string;
    additionalQueryStringParams?: Record<string, string>;
  };
}

const DEFAULT_CDN = "https://unpkg.com/swagger-ui-dist@5";

/**
 * Generate Swagger UI HTML
 */
export function generateSwaggerUIHtml(
  spec: OpenAPIObject | string,
  options: SwaggerUIOptions = {}
): string {
  const cdnUrl = options.swaggerUiCdnUrl ?? DEFAULT_CDN;
  const title = options.title ?? (typeof spec === "object" ? (spec.info?.title ?? "API Documentation") : "API Documentation");

  const specJson = typeof spec === "string" ? spec : JSON.stringify(spec);

  const swaggerOptions = {
    docExpansion: options.docExpansion ?? "list",
    deepLinking: options.deepLinking ?? true,
    filter: options.filter ?? true,
    persistAuthorization: options.persistAuthorization ?? true,
    syntaxHighlight: options.syntaxHighlight ?? { theme: "monokai" },
    tryItOutEnabled: options.tryItOutEnabled ?? true,
    requestSnippetsEnabled: options.requestSnippetsEnabled ?? true,
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  ${options.favicon ? `<link rel="icon" type="image/x-icon" href="${escapeHtml(options.favicon)}">` : ""}
  <link rel="stylesheet" href="${cdnUrl}/swagger-ui.css">
  <style>
    html { box-sizing: border-box; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin: 0; background: #fafafa; }
    .swagger-ui .topbar { display: none; }
    .swagger-ui .info { margin-bottom: 20px; }
    .swagger-ui .info .title { font-size: 2.5em; }
    ${options.customCss ?? ""}
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${cdnUrl}/swagger-ui-bundle.js"></script>
  <script src="${cdnUrl}/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function() {
      const spec = ${specJson};
      const options = ${JSON.stringify(swaggerOptions)};

      window.ui = SwaggerUIBundle({
        spec: spec,
        dom_id: '#swagger-ui',
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        plugins: [
          SwaggerUIBundle.plugins.DownloadUrl
        ],
        layout: "StandaloneLayout",
        ...options,
        ${options.oauth ? `oauth2RedirectUrl: window.location.origin + '/oauth2-redirect.html',` : ""}
      });

      ${
        options.oauth
          ? `
      window.ui.initOAuth({
        clientId: "${options.oauth.clientId ?? ""}",
        clientSecret: "${options.oauth.clientSecret ?? ""}",
        appName: "${options.oauth.appName ?? ""}",
        scopeSeparator: "${options.oauth.scopeSeparator ?? " "}",
        additionalQueryStringParams: ${JSON.stringify(options.oauth.additionalQueryStringParams ?? {})},
      });
      `
          : ""
      }
    };
  </script>
  ${options.customJs ? `<script>${options.customJs}</script>` : ""}
</body>
</html>`;
}

/**
 * Generate ReDoc HTML (alternative to Swagger UI)
 */
export function generateReDocHtml(
  spec: OpenAPIObject | string,
  options: {
    title?: string;
    favicon?: string;
    redocCdnUrl?: string;
    expandResponses?: string;
    hideDownloadButton?: boolean;
    hideHostname?: boolean;
    sortPropsAlphabetically?: boolean;
    pathInMiddlePanel?: boolean;
    hideLoading?: boolean;
    nativeScrollbars?: boolean;
    theme?: Record<string, unknown>;
  } = {}
): string {
  const cdnUrl = options.redocCdnUrl ?? "https://cdn.redoc.ly/redoc/latest/bundles/redoc.standalone.js";
  const title = options.title ?? (typeof spec === "object" ? (spec.info?.title ?? "API Documentation") : "API Documentation");

  const specJson = typeof spec === "string" ? spec : JSON.stringify(spec);

  const redocOptions: Record<string, unknown> = {
    expandResponses: options.expandResponses ?? "200,201",
    hideDownloadButton: options.hideDownloadButton ?? false,
    hideHostname: options.hideHostname ?? false,
    sortPropsAlphabetically: options.sortPropsAlphabetically ?? true,
    pathInMiddlePanel: options.pathInMiddlePanel ?? false,
    hideLoading: options.hideLoading ?? false,
    nativeScrollbars: options.nativeScrollbars ?? false,
    theme: options.theme ?? {},
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  ${options.favicon ? `<link rel="icon" type="image/x-icon" href="${escapeHtml(options.favicon)}">` : ""}
  <link href="https://fonts.googleapis.com/css?family=Montserrat:300,400,700|Roboto:300,400,700" rel="stylesheet">
  <style>
    body { margin: 0; padding: 0; }
  </style>
</head>
<body>
  <div id="redoc-container"></div>
  <script src="${cdnUrl}"></script>
  <script>
    const spec = ${specJson};
    const options = ${JSON.stringify(redocOptions)};

    Redoc.init(spec, options, document.getElementById('redoc-container'));
  </script>
</body>
</html>`;
}

/**
 * Escape HTML special characters
 */
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return text.replace(/[&<>"']/g, (m) => map[m] ?? m);
}

/**
 * Create Hono middleware for serving Swagger UI
 */
export function createSwaggerUIMiddleware(
  getSpec: () => OpenAPIObject | Promise<OpenAPIObject>,
  options: SwaggerUIOptions & { path?: string } = {}
) {
  const path = options.path ?? "/docs";

  return async (c: { req: { path: string }; html: (html: string) => Response; json: (data: unknown) => Response }) => {
    const reqPath = c.req.path;

    if (reqPath === path || reqPath === `${path}/`) {
      const spec = await getSpec();
      const html = generateSwaggerUIHtml(spec, options);
      return c.html(html);
    }

    if (reqPath === `${path}/spec.json` || reqPath === `${path}/openapi.json`) {
      const spec = await getSpec();
      return c.json(spec);
    }

    return null;
  };
}

/**
 * Create Hono middleware for serving ReDoc
 */
export function createReDocMiddleware(
  getSpec: () => OpenAPIObject | Promise<OpenAPIObject>,
  options: Parameters<typeof generateReDocHtml>[1] & { path?: string } = {}
) {
  const path = options.path ?? "/docs";

  return async (c: { req: { path: string }; html: (html: string) => Response; json: (data: unknown) => Response }) => {
    const reqPath = c.req.path;

    if (reqPath === path || reqPath === `${path}/`) {
      const spec = await getSpec();
      const html = generateReDocHtml(spec, options);
      return c.html(html);
    }

    if (reqPath === `${path}/spec.json` || reqPath === `${path}/openapi.json`) {
      const spec = await getSpec();
      return c.json(spec);
    }

    return null;
  };
}
