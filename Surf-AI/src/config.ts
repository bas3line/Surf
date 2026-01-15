import { cpus } from "os"

export const config = {
  port: Number(Bun.env.PORT) || 3001,
  host: Bun.env.HOST || "0.0.0.0",
  corsOrigins: (Bun.env.CORS_ORIGIN || "http://localhost:3000").split(","),
  workers: Number(Bun.env.WORKERS) || cpus().length,
  ai: {
    baseUrl: Bun.env.AI_BASE_URL || "https://llm.chutes.ai/v1/chat/completions",
    whisperEndpoint: Bun.env.AI_WHISPER_ENDPOINT || "https://chutes-whisper-large-v3.chutes.ai/transcribe",
    apiKey: Bun.env.AI_API_KEY || "",
    model: Bun.env.AI_MODEL || "deepseek-ai/DeepSeek-V3-0324",
    timeout: Number(Bun.env.AI_TIMEOUT) || 120_000,
  },
  supermemory: {
    apiKey: Bun.env.SUPERMEMORY_API_KEY || "",
    baseUrl: Bun.env.SUPERMEMORY_BASE_URL || "https://api.supermemory.ai",
    timeout: Number(Bun.env.SUPERMEMORY_TIMEOUT) || 30_000,
  },
  meetBackendUrl: Bun.env.MEET_BACKEND_URL || "http://localhost:1284",
  adminApiKey: Bun.env.ADMIN_API_KEY || "",
  nodeEnv: Bun.env.NODE_ENV || "development",
  isProduction: Bun.env.NODE_ENV === "production",
}
