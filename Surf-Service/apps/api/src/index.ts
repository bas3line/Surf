import { auth } from "@surf/auth/auth";
import { env } from "./config/env.js";
import { cors } from "hono/cors";
import { db } from "@surf/db";
import { getCacheService } from "@surf/cache";
import { getNatsClient, createSubscriber, SUBJECT_PATTERNS, type SurfEvent } from "@surf/nats";
import { initFeatureFlags, EnvStorage, type FeatureFlag } from "@surf/feature-flags";
import { featureFlagsMiddleware } from "@surf/feature-flags";
import routes from "./routes/index.js";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { networkInterfaces } from "os";
import { logger } from "./lib/logger.js";
import { errorHandler, requestLogger } from "./middleware/index.js";
import { csrfProtection } from "./middleware/csrf.js";
import {
  getShutdownManager,
  SHUTDOWN_PRIORITIES,
} from "./shutdown.js";
import redisClient from "./config/redis.js";
import {
  initializeServices,
  shutdownServices,
  getCircuitRegistry,
} from "./services/base.service.js";
import { initializeMediaEventSubscriptions } from "./services/media/media.service.js";

export interface ReqVariables {
  user: typeof auth.$Infer.Session.user | null;
  session: typeof auth.$Infer.Session.session | null;
  db: typeof db | null;
  requestId: string;
}

const app = new Hono<{ Variables: ReqVariables }>();

// Global error handler (must be first)
app.use("*", errorHandler);

// Request logging with structured logger
app.use("*", requestLogger());

// Request ID middleware
app.use("*", async (c, next) => {
  const requestId = c.req.header("X-Request-ID") || crypto.randomUUID();
  c.set("requestId", requestId);
  c.header("X-Request-ID", requestId);
  return next();
});

// Security headers middleware
app.use("*", async (c, next) => {
  // Prevent MIME type sniffing
  c.header("X-Content-Type-Options", "nosniff");
  // Prevent clickjacking
  c.header("X-Frame-Options", "DENY");
  // XSS protection (legacy browsers)
  c.header("X-XSS-Protection", "1; mode=block");
  // Referrer policy
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  // Permissions policy
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // HSTS (only in production with HTTPS)
  if (env.NODE_ENV === "production") {
    c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return next();
});

// Health check endpoints for Railway/Docker/Kubernetes
app.get("/health", (c) => c.json({ status: "ok" }));
app.get("/health/live", (c) => c.json({ status: "ok" }));
app.get("/health/ready", async (c) => {
  try {
    // Check Redis connection
    const cache = getCacheService();
    const health = await cache.healthCheck();

    // Check NATS connection
    const nats = getNatsClient();
    const natsHealth = await nats.healthCheck();

    // Check circuit breakers
    const circuitStats = getCircuitRegistry().getAllStats();
    const openCircuits = Object.entries(circuitStats)
      .filter(([, stats]) => (stats as { state: string }).state === "OPEN")
      .map(([name]) => name);

    const allHealthy = health.healthy && natsHealth.healthy;

    if (!allHealthy) {
      return c.json({
        status: "unhealthy",
        redis: health.healthy ? "connected" : "disconnected",
        nats: natsHealth.healthy ? "connected" : "disconnected",
        openCircuits,
      }, 503);
    }

    return c.json({
      status: "ok",
      redis: { latency: health.latency },
      nats: { latency: natsHealth.latency },
      circuits: {
        total: Object.keys(circuitStats).length,
        open: openCircuits.length,
      },
    });
  } catch {
    return c.json({ status: "unhealthy" }, 503);
  }
});

// CORS configuration - only include localhost in development
const isProduction = env.NODE_ENV === "production";
const allowedOrigins = [
  env.FRONTEND_URL,
  "https://surf.live",
  "https://meet.surf",
  "https://staging.surf.live",
  "https://surf-web.vercel.app",
  // Only allow localhost origins in development
  ...(isProduction ? [] : [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
  ]),
];

app.use(
  "*",
  cors({
    origin: (origin) => {
      if (!origin) return "*";
      return allowedOrigins.includes(origin) ? origin : null;
    },
    credentials: true,
    allowHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Accept",
      "Origin",
      "X-Request-ID",
      "x-csrf-token",
    ],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    exposeHeaders: ["Set-Cookie", "X-Request-ID", "X-CSRF-Token"],
    maxAge: 86400,
  })
);

// Session middleware
app.use("*", async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });

  if (!session) {
    c.set("db", null);
    c.set("user", null);
    c.set("session", null);
    return next();
  }

  c.set("db", db);
  c.set("user", session.user);
  c.set("session", session.session);
  return next();
});

// CSRF protection middleware (after session, before routes)
app.use("*", csrfProtection);

// Mount API routes
app.route("/api", routes);

// Server configuration
const port = env.PORT || 1284;

/**
 * Get network IP address
 */
const getNetworkIP = () => {
  const nets = networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "127.0.0.1";
};

/**
 * Log server start information
 */
const logServerStart = (actualPort: number) => {
  const networkIP = getNetworkIP();

  logger.info({
    port: actualPort,
    local: `http://localhost:${actualPort}`,
    network: `http://${networkIP}:${actualPort}`,
    env: env.NODE_ENV,
  }, "Server started");

  // Pretty console output for development
  if (env.NODE_ENV === "development") {
    console.log("\n━".repeat(50));
    console.log(`  Server running on port ${actualPort}`);
    console.log(`  Local:   http://localhost:${actualPort}`);
    console.log(`  Network: http://${networkIP}:${actualPort}`);
    console.log("━".repeat(50));
    console.log("  Press Ctrl+C to stop\n");
  }
};

/**
 * Start server with port retry logic
 */
const startServerWithEventHandling = async (
  startPort: number,
  maxAttempts = 50
): Promise<void> => {
  const shutdownManager = getShutdownManager();

  return new Promise((resolve, reject) => {
    let currentPort = startPort;
    let attempts = 0;

    const tryPort = () => {
      if (attempts >= maxAttempts) {
        reject(
          new Error(`Could not start server after ${maxAttempts} attempts`)
        );
        return;
      }

      try {
        const server = serve({
          fetch: app.fetch,
          port: currentPort,
          hostname: "0.0.0.0",
        });

        // Register server with shutdown manager
        shutdownManager.setServer(server);

        server.once("error", (error: NodeJS.ErrnoException) => {
          if (error.code === "EADDRINUSE") {
            attempts++;
            currentPort++;
            logger.warn(
              { port: currentPort - 1, nextPort: currentPort },
              "Port busy, trying next"
            );
            tryPort();
          } else {
            reject(error);
          }
        });

        process.nextTick(() => {
          if (currentPort !== startPort) {
            logger.warn(
              { requestedPort: startPort, actualPort: currentPort },
              "Using alternate port"
            );
          }
          logServerStart(currentPort);
          resolve();
        });
      } catch (error) {
        reject(error);
      }
    };

    tryPort();
  });
};

/**
 * Register shutdown hooks
 */
const registerShutdownHooks = () => {
  const shutdownManager = getShutdownManager();

  // Close NATS connections first (external service)
  shutdownManager.register(
    "nats",
    async () => {
      logger.info("Closing NATS connection");
      const nats = getNatsClient();
      await nats.disconnect();
    },
    SHUTDOWN_PRIORITIES.EXTERNAL_CONNECTIONS
  );

  // Close Redis/Cache connections
  shutdownManager.register(
    "cache",
    async () => {
      logger.info("Closing cache connections");
      const cache = getCacheService();
      cache.close();
    },
    SHUTDOWN_PRIORITIES.CACHE
  );

  // Close Redis client
  shutdownManager.register(
    "redis",
    async () => {
      logger.info("Closing Redis connection");
      await redisClient.quit();
    },
    SHUTDOWN_PRIORITIES.CACHE - 1
  );

  // Cleanup circuit breakers
  shutdownManager.register(
    "circuits",
    async () => {
      logger.info("Destroying circuit breakers");
      getCircuitRegistry().destroyAll();
    },
    SHUTDOWN_PRIORITIES.CLEANUP
  );

  // Shutdown all services
  shutdownManager.register(
    "services",
    async () => {
      logger.info("Shutting down services");
      await shutdownServices();
    },
    SHUTDOWN_PRIORITIES.CLEANUP - 1
  );

  // Database connections are handled by the pool
  // Drizzle doesn't expose a close method directly

  // Setup signal handlers
  shutdownManager.setupSignalHandlers();
};

/**
 * Initialize feature flags
 */
const initFlags = async () => {
  // Use environment-based storage for feature flags
  // In production, you'd use Redis storage
  const storage = new EnvStorage();
  const defaultFlags: FeatureFlag[] = [
    { key: "call-recording", name: "Call Recording", status: "enabled", defaultValue: true },
    { key: "call-transcription", name: "Call Transcription", status: "enabled", defaultValue: true },
    { key: "ai-summarization", name: "AI Summarization", status: "enabled", defaultValue: true },
    { key: "screen-sharing", name: "Screen Sharing", status: "enabled", defaultValue: true },
    { key: "hd-video", name: "HD Video", status: "enabled", defaultValue: true },
  ];

  await initFeatureFlags({
    storage,
    flags: defaultFlags,
  });
  logger.info("Feature flags initialized");
};

/**
 * Initialize event subscriptions from other services
 */
const initEventSubscriptions = async () => {
  try {
    const nats = getNatsClient();

    // Only subscribe if NATS is available
    if (nats.isConnected()) {
      const subscriber = createSubscriber(nats);

      // Subscribe to media events from Shonen-Media
      await subscriber.subscribe(SUBJECT_PATTERNS.ALL_MEDIA_EVENTS, async (event: SurfEvent) => {
        logger.debug({ eventType: event.type }, "Received media event");
        // Handle media events (participant connected/disconnected, quality changes)
      });

      // Subscribe to AI events from Shonen-AI
      await subscriber.subscribe(SUBJECT_PATTERNS.ALL_AI_EVENTS, async (event: SurfEvent) => {
        logger.debug({ eventType: event.type }, "Received AI event");
        // Handle AI events (transcript ready, notes generated)
      });

      // Initialize MediaService-specific NATS subscriptions
      await initializeMediaEventSubscriptions();

      logger.info("Event subscriptions initialized");
    }
  } catch (error) {
    logger.warn({ error: error instanceof Error ? error.message : String(error) }, "NATS not available, skipping subscriptions");
  }
};

/**
 * Main startup function
 */
const main = async () => {
  try {
    logger.info({ env: env.NODE_ENV }, "Starting Shonen Service");

    // Initialize feature flags
    await initFlags();

    // Initialize services (cache, NATS connections)
    logger.info("Initializing services...");
    await initializeServices();

    // Initialize event subscriptions from other services
    await initEventSubscriptions();

    // Register shutdown hooks before starting server
    registerShutdownHooks();

    // Start the server
    await startServerWithEventHandling(Number(port));
  } catch (error) {
    logger.fatal(
      { error: error instanceof Error ? error.message : String(error) },
      "Failed to start server"
    );
    process.exit(1);
  }
};

// Start the application
main();
