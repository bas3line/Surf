# Surf

A production-grade, open-source video conferencing platform built with modern web technologies. Surf combines a powerful WebRTC SFU (Selective Forwarding Unit) with AI-powered features to deliver a scalable, real-time communication solution.

## 🌊 Overview

Surf is a complete video conferencing solution consisting of:

- **Surf-Media**: High-performance WebRTC SFU written in Rust for real-time audio/video streaming
- **Surf-Service**: Modern TypeScript/Node.js backend API built with Hono
- **Surf-AI**: AI-powered transcription and processing service
- **Surf-Bench**: Performance benchmarking tools
- **Surf-Utils**: Shared utilities and documentation

## 🏗️ Architecture

```
┌──────────────────────┐
│    Web Client        │
│    (Next.js App)     │
└──────────┬───────────┘
           │ HTTP/WebSocket
           ▼
┌──────────────────────┐    WebRTC Media    ┌──────────────────────┐
│   API Server         │◄──────────────────►│   Media Server       │
│   (Hono + Node.js)   │                    │   (Rust SFU)         │
└──────────┬───────────┘                    └──────────┬───────────┘
           │                                           │
           │         ┌─────────────────────────────────┼──────────┐
           │         │                                 │          │
           ▼         ▼                                 ▼          ▼
      ┌────────┐  ┌──────┐                      ┌────────┐  ┌────────┐
      │ Redis  │  │ NATS │                      │   AI   │  │   R2   │
      │ Cache  │  │ Msg  │                      │Service │  │Storage │
      └────────┘  └──────┘                      └────────┘  └────────┘
```

## ✨ Features

- **Real-time Video/Audio**: WebRTC-based SFU for efficient media routing
- **AI Transcription**: Real-time transcription and AI-powered features
- **Recording**: Server-side recording with cloud storage (R2/S3)
- **Scalable Architecture**: Redis caching, NATS messaging for horizontal scaling
- **Modern Stack**: Rust for performance-critical media handling, TypeScript for business logic
- **Production-Ready**: Monitoring, metrics, rate limiting, and security built-in

## 🚀 Quick Start

### Prerequisites

- **Rust** (1.75+) - [Install Rust](https://rustup.rs/)
- **Bun** (1.1.0+) - [Install Bun](https://bun.sh/)
- **Node.js** (20+)
- **Docker** & **Docker Compose** (for infrastructure)

### Development Setup

1. **Clone the repository**

```bash
git clone https://github.com/bas3line/Surf.git
cd Surf
```

2. **Start infrastructure services**

```bash
# Start Redis, NATS, PostgreSQL, and other dependencies
bun run dev:infra
```

3. **Set up environment variables**

```bash
# Surf-Service
cd Surf-Service
cp .env.example .env
# Edit .env with your configuration

# Surf-Media
cd ../Surf-Media
cp .env.example .env
# Edit .env with your configuration
```

4. **Install dependencies**

```bash
# Surf-Service (monorepo with workspaces)
cd Surf-Service
bun install

# Surf-AI
cd ../Surf-AI
bun install
```

5. **Run the development servers**

```bash
# Option 1: Use the convenience script (runs both Media and Service)
./dev.sh

# Option 2: Run services individually

# Terminal 1 - Surf-Media (Rust SFU)
cd Surf-Media
cargo run

# Terminal 2 - Surf-Service (API + Web)
cd Surf-Service
bun run dev

# Terminal 3 - Surf-AI (Optional)
cd Surf-AI
bun run dev
```

### Access the Application

- **Web App**: http://localhost:3000
- **API Server**: http://localhost:1284
- **Media Server**: http://localhost:9091
- **AI Service**: http://localhost:3001

## 📦 Project Structure

```
Surf/
├── Surf-Media/           # Rust WebRTC SFU (media server)
│   ├── src/
│   │   ├── media/       # WebRTC peer connections
│   │   ├── audio/       # Audio processing & codecs
│   │   ├── cache/       # Redis session management
│   │   ├── recording/   # Server-side recording
│   │   └── api/         # HTTP/WebSocket API
│   └── Cargo.toml
│
├── Surf-Service/         # TypeScript monorepo (API + Web)
│   ├── apps/
│   │   ├── api/         # Hono backend API
│   │   ├── web/         # Next.js web client
│   │   └── docs/        # Documentation site
│   ├── packages/
│   │   ├── db/          # Database (Drizzle ORM)
│   │   ├── auth/        # Authentication (Better Auth)
│   │   ├── cache/       # Redis cache layer
│   │   ├── nats/        # NATS messaging
│   │   └── types/       # Shared TypeScript types
│   └── package.json
│
├── Surf-AI/              # AI transcription service
│   └── src/
│
├── Surf-Bench/           # Performance benchmarks
│
├── Surf-Utils/           # Utilities and docs
│
└── dev.sh               # Development launcher script
```

## 🛠️ Technology Stack

### Backend
- **Rust** - High-performance media server (WebRTC, SFU)
- **TypeScript** - Business logic and API
- **Hono** - Fast, lightweight web framework
- **Drizzle ORM** - Type-safe database access
- **Better Auth** - Modern authentication

### Frontend
- **Next.js 16** - React framework with App Router
- **React 19** - UI library
- **TailwindCSS** - Styling
- **Radix UI** - Accessible components
- **Zustand** - State management

### Infrastructure
- **PostgreSQL** - Primary database
- **Redis** - Caching and session storage
- **NATS** - Message broker
- **R2/S3** - Object storage for recordings
- **Docker** - Containerization

### WebRTC & Media
- **mediasoup-client** - WebRTC client library
- **Opus** - Audio codec
- **WebRTC** (Rust) - Native WebRTC implementation

## 🔧 Development

### Available Scripts

```bash
# Surf-Service
bun run dev              # Start web + API
bun run dev:all          # Start all services
bun run dev:docs         # Start documentation site
bun run build            # Build all packages
bun run lint             # Lint code
bun run format           # Check code formatting
bun run format:fix       # Fix code formatting

# Database
bun run db:generate      # Generate migrations
bun run db:migrate       # Run migrations
bun run db:push          # Push schema changes
bun run db:studio        # Open Drizzle Studio

# Infrastructure
bun run dev:infra        # Start Docker services
bun run dev:infra:down   # Stop Docker services
bun run docker:clean     # Clean Docker volumes
```

### Building for Production

```bash
# Surf-Media (Rust)
cd Surf-Media
cargo build --release

# Surf-Service (TypeScript)
cd Surf-Service
bun run build

# Run production builds
cd Surf-Media
./target/release/surf-media

cd Surf-Service
bun run start
```

## 📊 Monitoring & Metrics

- Prometheus-compatible metrics endpoint
- Built-in logging with Pino
- Performance monitoring
- Rate limiting and security features

## 🤝 Contributing

We welcome contributions! Please see:

- [CONTRIBUTING.md](Surf-Media/CONTRIBUTING.md) - Contribution guidelines
- [CODE_OF_CONDUCT.md](Surf-Media/CODE_OF_CONDUCT.md) - Code of conduct

## 🔐 Security

Found a security vulnerability? Please read [SECURITY.md](Surf-Media/SECURITY.md) for responsible disclosure guidelines.

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](Surf-Media/LICENSE) file for details.

## 📬 Contact

- **Email**: hi@ykira.com
- **Discord**: https://discord.gg/meets

## 🙏 Acknowledgments

Built with modern open-source technologies and powered by the amazing Rust and TypeScript communities.

---

**Note**: This is an active development project. APIs and features may change. Check individual component READMEs for more detailed documentation:
- [Surf-Media README](Surf-Media/README.md)
- [Surf-Service README](Surf-Service/README.md)
