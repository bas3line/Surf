/**
 * Middleware Exports
 * Central export file for all middleware modules
 */

// Authentication middleware
export {
  requireAuth,
  optionalAuth,
  requireRole,
  requireApiKey,
  getAuthUser,
  getOptionalUser,
  getSession,
  verifySession,
} from "./auth.js";

// Error handling middleware and utilities
export {
  errorHandler,
  handleServiceError,
  wrapAsync,
  successResponse,
  paginatedResponse,
  // Error classes
  AppError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ValidationError,
  ConflictError,
  RateLimitError,
  BadRequestError,
  ServiceUnavailableError,
  InternalError,
} from "./error-handler.js";

// Rate limiting middleware
export {
  rateLimit,
  authRateLimit,
  apiRateLimit,
  uploadRateLimit,
  sensitiveRateLimit,
  searchRateLimit,
  wsRateLimit,
  slidingWindowRateLimit,
  burstRateLimit,
  skipRateLimitIf,
  combineRateLimiters,
  // Tiered rate limiting
  tieredRateLimit,
  tieredApiRateLimit,
  DEFAULT_TIER_LIMITS,
  // Dynamic rate limiting
  dynamicRateLimit,
  // Endpoint-specific rate limiting
  endpointRateLimit,
  // Quota rate limiting
  quotaRateLimit,
  // Types
  type RateLimitConfig,
  type UserTier,
  type TieredRateLimitConfig,
  type DynamicRateLimitConfig,
  type EndpointRateLimitConfig,
  type QuotaConfig,
} from "./rate-limit.js";

// Request logging middleware
export {
  requestLogger,
  minimalRequestLogger,
  debugRequestBody,
  getLogger,
  getRequestId,
} from "./request-logger.js";

// Security middleware
export {
  securityHeaders,
  requestValidation,
  secureCors,
  ipFilter,
  requestId,
  serverTiming,
  securityMiddleware,
  type SecurityHeadersConfig,
  type RequestValidationConfig,
  type CorsConfig,
  type IpFilterConfig,
} from "./security.js";

// API versioning middleware
export {
  apiVersioning,
  versionedPath,
  versionedRoutes,
  forVersion,
  isVersion,
  isAtLeastVersion,
  versionedResponse,
  type ApiVersion,
  type VersionSource,
  type VersioningConfig,
  type VersionVariables,
} from "./versioning.js";

// Request/Response interceptors
export {
  registerRequestInterceptor,
  registerResponseInterceptor,
  clearInterceptors,
  interceptorMiddleware,
  requestTransformer,
  responseTransformer,
  addRequestMetadata,
  responseEnvelope,
  jsonpSupport,
  fieldFiltering,
  timingHeader,
  before,
  after,
  around,
  type RequestInterceptor,
  type ResponseInterceptor,
  type InterceptorConfig,
} from "./interceptors.js";
