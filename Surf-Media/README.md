# Surf Media Engine

Production-grade WebRTC SFU (Selective Forwarding Unit) with AI integration, built in Rust.

## What is this?

A media server that handles real-time audio/video for video calling applications. It receives media streams from participants and forwards them to others in the same room (SFU architecture).

## Architecture

```
┌─────────────────┐     WebSocket      ┌──────────────────┐
│  Browser/Client │ ◄──────────────────► │  Surf Media      │
│  (TypeScript)   │     WebRTC Media   │  (This Server)   │
└─────────────────┘                    └────────┬─────────┘
                                                │
                    ┌───────────────────────────┼───────────────────────────┐
                    │                           │                           │
                    ▼                           ▼                           ▼
            ┌───────────────┐          ┌───────────────┐          ┌───────────────┐
            │  Redis Cache  │          │  AI Service   │          │  R2 Storage   │
            │  (Sessions)   │          │ (Transcription)│          │ (Recordings)  │
            └───────────────┘          └───────────────┘          └───────────────┘
```

## Core Components

### Media Engine (`src/media/`)
- WebRTC peer connection management
- SFU track routing (receives from one, forwards to many)
- Participant session handling
- Audio buffering for AI transcription

### Audio Processing (`src/audio/`)
- Codec support (Opus)
- Audio mixing and processing
- Voice Activity Detection (VAD)
- Jitter buffer management

### Cache Layer (`src/cache/`)
- Redis-backed session storage
- Room participant tracking
- Rate limiting
- Distributed locks for multi-instance deployments

### Recording (`src/recording/`)
- Server-side recording capture
- R2/S3 upload with streaming support
- Per-participant audio/video buffering

### API (`src/api/`)
- HTTP endpoints for room management
- WebSocket signaling for WebRTC
- Authentication middleware

## Features

- **SFU Architecture**: Efficient media routing without mixing
- **Redis Caching**: Session state, presence, rate limiting
- **AI Integration**: Send audio to external AI service for transcription
- **Recording**: Capture and upload to S3/R2 storage
- **Metrics**: Prometheus-compatible metrics export

## Configuration

Environment variables:

```bash
# Server
HOST=0.0.0.0
PORT=3000

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=optional

# AI Service
AI_SERVICE_URL=http://localhost:3001

# R2/S3 Storage
R2_ENDPOINT=https://xxx.r2.cloudflarestorage.com
R2_ACCESS_KEY_ID=xxx
R2_SECRET_ACCESS_KEY=xxx
R2_BUCKET=recordings

# Auth
INTERNAL_API_KEY=your-api-key
BACKEND_URL=https://your-backend.com
```

## Building

```bash
# Development
cargo build

# Release (optimized)
cargo build --release

# With all features
cargo build --release --features full
```

## Feature Flags

| Flag | Description |
|------|-------------|
| `redis-cache` | Enable Redis caching (default) |
| `redis-cluster` | Redis cluster support |
| `opus` | Opus audio codec support |
| `postgres` | PostgreSQL database support |
| `full` | All features enabled |

## Running

```bash
# Development
cargo run

# Production
./target/release/surf-media
```

The server exposes:
- HTTP API on `PORT`
- Metrics on `PORT + 1`

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## Security

Found a vulnerability? Please read [SECURITY.md](SECURITY.md) for responsible disclosure.

## Contact

- **Email**: hi@ykira.com
- **Discord**: https://discord.gg/meets

## License

MIT License - see [LICENSE](LICENSE) for details.