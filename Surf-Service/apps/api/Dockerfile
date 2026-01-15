FROM oven/bun:1.3.4 AS builder

WORKDIR /workspace

# Copy root package files
COPY package.json ./package.json
COPY bun.lock ./bun.lock
COPY turbo.json ./turbo.json

# Copy packages
COPY packages ./packages

# Copy api app
COPY apps/api ./apps/api

# Install dependencies
RUN bun install

# Build API
WORKDIR /workspace/apps/api
RUN bun run build

# Production image
FROM oven/bun:1.3.4

WORKDIR /app

# Copy built files and dependencies
COPY --from=builder /workspace/apps/api/dist ./dist
COPY --from=builder /workspace/apps/api/package.json ./package.json
COPY --from=builder /workspace/node_modules ./node_modules

# Railway sets PORT dynamically (default 8080)
ENV PORT=8080
EXPOSE 8080

# Start the application
CMD ["bun", "run", "dist/index.js"]
