FROM oven/bun:latest AS builder

WORKDIR /workspace

# Build-time args for NEXT_PUBLIC_ env vars (required at build time)
ARG NEXT_PUBLIC_BACKEND_URL
ARG NEXT_PUBLIC_CALLBACK_URL
ARG NEXT_PUBLIC_WS_PRODUCTION_URL
ARG NEXT_PUBLIC_MEDIA_WS_URL
ARG NEXT_PUBLIC_AI_SERVICE_URL

# Set them as env vars for the build
ENV NEXT_PUBLIC_BACKEND_URL=$NEXT_PUBLIC_BACKEND_URL
ENV NEXT_PUBLIC_CALLBACK_URL=$NEXT_PUBLIC_CALLBACK_URL
ENV NEXT_PUBLIC_WS_PRODUCTION_URL=$NEXT_PUBLIC_WS_PRODUCTION_URL
ENV NEXT_PUBLIC_MEDIA_WS_URL=$NEXT_PUBLIC_MEDIA_WS_URL
ENV NEXT_PUBLIC_AI_SERVICE_URL=$NEXT_PUBLIC_AI_SERVICE_URL

# Copy root package files
COPY package.json ./package.json
COPY bun.lock ./bun.lock
COPY turbo.json ./turbo.json

# Copy packages
COPY packages ./packages

# Copy web app
COPY apps/web ./apps/web

# Install dependencies
RUN bun install

# Build web app
WORKDIR /workspace/apps/web
RUN bun run build

# Production image
FROM oven/bun:latest

WORKDIR /app

# Copy built files
COPY --from=builder /workspace/apps/web/.next ./.next
COPY --from=builder /workspace/apps/web/public ./public
COPY --from=builder /workspace/apps/web/package.json ./package.json
COPY --from=builder /workspace/node_modules ./node_modules
COPY --from=builder /workspace/apps/web/next.config.* ./

# Railway sets PORT dynamically (default 8080)
ENV PORT=8080
EXPOSE 8080

# Start Next.js
CMD ["bun", "run", "start"]
