# Surf Meet - Project Context

## Project Overview

**Surf Meet** is a full-stack, AI-native video conferencing platform built as a monorepo. A modern alternative to Zoom/Google Meet with AI-powered features for smart meetings.

**Live URL**: https://surf.live
**Package Manager**: Bun 1.1.0
**Build Tool**: Turborepo 2.7.2
**Node Version**: >= 20

---

## Tech Stack

### Frontend (apps/web)

- **Framework**: Next.js 16.1.0 (App Router, Server Components)
- **React**: 19.2.3
- **Language**: TypeScript 5.9.3
- **Styling**: Tailwind CSS 4.1.18 + shadcn/ui
- **UI Components**: `@surf/ui` package + Radix UI primitives
- **State Management**:
  - React Context API
  - Zustand 5.0.9 (global state)
  - TanStack React Query 5.90.12 (server state)
- **Real-time**:
  - mediasoup-client 3.18.3 (WebRTC)
  - Socket.io-client 4.8.1 (WebSockets)
- **Forms**: React Hook Form 7.69.0 + Zod 4.2.1
- **Notifications**: Sonner (toast)
- **Animation**: Motion 12.23.26 (Framer Motion)
- **Icons**: Lucide React, Tabler Icons, Heroicons

### Backend (apps/api)

- **Framework**: Hono 4.11.1
- **Runtime**: Node.js / Bun
- **Language**: TypeScript 5.9.3
- **Database**: PostgreSQL (Railway hosted)
- **ORM**: Drizzle ORM 0.45.1
- **Authentication**: Better Auth 1.4.7 (@surf/auth)
- **File Storage**: AWS S3 / Cloudflare R2
- **Caching**: Redis/Valkey (ioredis 5.8.2)
- **Email**: Unosend API
- **Validation**: Zod 4.2.0
- **Rate Limiting**: rate-limiter-flexible 9.0.1
- **Build Tool**: tsup 8.5.1

### Media Server

- **Protocol**: WebRTC via mediasoup
- **Entry Points**:
  - `mediasoup-server.ts` - WebRTC SFU server
  - `websocket-server.ts` - WebSocket signaling
- **Environment**: `NEXT_PUBLIC_WS_PRODUCTION_URL`

### Database

- **Type**: PostgreSQL
- **Host**: Railway (maglev.proxy.rlwy.net:38618)
- **ORM**: Drizzle ORM 0.45.1
- **Migration Tool**: Drizzle Kit 0.31.8
- **Schema Location**: packages/db/src/schema.ts

### Shared Packages

- `@surf/ui` - 50+ shared UI components (shadcn/ui based)
- `@surf/db` - Database schema and Drizzle utilities
- `@surf/auth` - Better Auth configuration
- `@surf/eslint-config` - Shared ESLint rules
- `@surf/typescript-config` - Shared TypeScript config

---

## Architecture

### Monorepo Structure

```
Surf-Service/
├── apps/
│   ├── web/                 # Next.js 16 frontend (Port 3000)
│   │   ├── app/
│   │   │   ├── (app)/app/   # Protected app routes
│   │   │   └── (home)/      # Public marketing pages
│   │   ├── components/
│   │   │   ├── app/         # App-specific components
│   │   │   ├── call/        # Call/meeting UI
│   │   │   ├── modal/       # Modal dialogs
│   │   │   ├── auth/        # Authentication UI
│   │   │   ├── ui/          # Base components
│   │   │   └── providers/   # Context providers
│   │   ├── hooks/
│   │   ├── contexts/
│   │   └── lib/
│   └── api/                 # Hono backend (Port 1284)
│       └── src/
│           ├── routes/      # HTTP route handlers
│           ├── services/    # Business logic (18 modules)
│           ├── middleware/
│           └── lib/
├── packages/
│   ├── db/                  # Drizzle ORM schemas (60+ tables)
│   ├── ui/                  # Shared UI components
│   ├── auth/                # Authentication config
│   ├── eslint-config/
│   └── typescript-config/
├── docker/                  # Docker configuration
└── .github/                 # GitHub Actions
```

### Frontend Pages

**App Routes** (`/apps/web/app/(app)/app/`):
- Dashboard (`page.tsx`) - Overview with calendar and stats
- Contacts (`contacts/`) - Contact management
- Schedule (`schedule/`) - Meeting scheduling
- Recordings (`recordings/`) - Recording management
- Analytics (`analytics/`) - Usage statistics
- Settings (`settings/`) - User preferences
- Focus Mode (`focus/`) - Distraction-free calls
- Notifications (`notifications/`) - Notification center
- Call Room (`[id]/`) - Video call interface
- AI Notes (`ai-notes/`) - AI-generated notes

**Public Pages** (`/apps/web/app/(home)/`):
- Homepage, Pricing, Security, Privacy, Terms, Roadmap, Contact

### API Routes

Located in `/apps/api/src/routes/`:
- `auth/` - Authentication endpoints
- `calls/` - Call CRUD operations
- `contacts/` - Contact management
- `email/` - Email service
- `schedule/` - Meeting scheduling
- `recording/` - Recording operations
- `chat/` - Real-time chat
- `calendar/` - Calendar sync (Google/Outlook)
- `notifications/` - Push notifications
- `analytics/` - Usage analytics
- `notes/` - Meeting notes
- `ai-notes/` - AI-generated summaries
- `polls/` - Poll management
- `media/` - Media uploads
- `settings/` - User settings
- `room/` - Room management
- `thoughts/` - User feedback

### Service Layer

Located in `/apps/api/src/services/`:
- `call/call.service.ts` - Call creation, joining, closing
- `contact/contact.service.ts` - Contact requests and management
- `email/email.service.ts` - Email sending (Unosend)
- `chat/chat.service.ts` - Message persistence
- `recording/recording.service.ts` - Recording metadata and storage
- `schedule/schedule.service.ts` - Meeting scheduling logic
- `analytics/` - Usage tracking

---

## Database Schema

### Core Tables (60+)

**Authentication:**
- `user` - User accounts
- `session` - Active sessions
- `account` - OAuth provider accounts
- `verification` - Email verification tokens
- `rateLimitAttempts` - Rate limiting data

**Calls & Meetings:**
- `calls` - Call metadata (name, creator, access type, recording status)
- `callParticipants` - Participation records
- `callInvitations` - Call invites
- `callJoinRequests` - Waiting room requests
- `callReactions` - Live emoji reactions
- `hiddenCalls` - User hidden calls

**Contacts:**
- `contacts` - Direct contacts between users
- `contactRequests` - Pending contact requests

**Communication:**
- `chatMessages` - In-call chat persistence
- `whiteboards` - Collaborative boards
- `whiteboardElements` - Whiteboard items
- `meetingNotes` - Manual notes
- `polls`, `pollOptions`, `pollVotes` - Polling system

**Recording & Media:**
- `callRecordings` - Recording metadata
  - `fileSize` (BIGINT for >2GB)
  - `status`: recording, processing, completed, failed
  - `expiresAt` - Auto-delete after 7 days

**Scheduling & Calendar:**
- `scheduledMeetings` - Planned meetings with recurrence
- `calendarConnections` - OAuth tokens for Google/Outlook
- `syncedCalendarEvents` - External calendar events

**AI Features:**
- `aiGeneratedNotes` - AI-summarized meeting notes
- `aiNoteShares` - Note sharing between users

**Settings & Analytics:**
- `userSettings` - User preferences
- `meetingAnalyticsSnapshots` - Daily aggregated stats

### Key Enums

- `contactRequestStatus`: pending, accepted, rejected
- `meetingAccessType`: open, request
- `recordingStatus`: recording, processing, completed, failed
- `calendarProvider`: google, outlook
- `recurrencePattern`: none, daily, weekly, biweekly, monthly
- `pollStatus`: active, closed
- `reactionType`: thumbs_up, heart, clap, laugh, surprised, etc.

---

## Key Features

### 1. Video Calls
- Create calls with 6-character codes
- WebRTC via mediasoup (SFU architecture)
- Access control (open vs. request-based)
- Waiting room functionality
- Call locking
- Real-time reactions

### 2. Recordings
- Server-side recording to S3/R2
- WebM format (VP8 + Opus)
- Auto-thumbnail generation
- Download with progress tracking
- 7-day auto-deletion
- Supports files >2GB

### 3. Contact Management
- Add contacts by email
- Contact requests with notifications
- Bidirectional relationships
- Search and filtering

### 4. Meeting Scheduling
- Schedule future meetings
- Recurrence patterns (daily, weekly, biweekly, monthly)
- Calendar integration (Google + Outlook)
- Email reminders

### 5. Chat & Collaboration
- In-call text chat (max 2000 chars)
- Message persistence
- Rate limiting (30 msgs/min)
- Reaction support

### 6. Whiteboarding
- Real-time collaborative drawing
- Multiple tools (path, shapes, text, images)
- User attribution
- Persistence

### 7. Meeting Notes
- Manual note taking
- AI-generated summaries
- Key points extraction
- Action items tracking
- Note sharing

### 8. Analytics
- Daily meeting statistics
- Duration tracking
- Participant counts
- Engagement metrics

---

## Authentication

### Better Auth Configuration

- **Methods**: Email/Password, Google OAuth
- **Session Storage**: PostgreSQL via Drizzle adapter
- **Cookie Domain**: Dynamic (.surf.live)

**Trusted Origins:**
- localhost:3000, localhost:1284
- surf.live, api.surf.live
- staging.surf.live, api.staging.surf.live
- Vercel deployment URLs

**Security:**
- Secure cookies (HTTPS in production)
- Cross-subdomain cookies
- SameSite cookie attributes
- HTTP-only cookies

---

## Environment Variables

### Required

```bash
DATABASE_URL=postgresql://...
NEXT_PUBLIC_BACKEND_URL=http://localhost:1284
FRONTEND_URL=http://localhost:3000
BACKEND_URL=http://localhost:1284
BETTER_AUTH_SECRET=<random_secret>
```

### Optional

```bash
# OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Email (Unosend)
EMAIL_FROM=
UNOSEND_API_KEY=

# Media Server
NEXT_PUBLIC_WS_PRODUCTION_URL=wss://media.example.com
MEDIASOUP_ANNOUNCED_IP=127.0.0.1

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_USERNAME=
REDIS_PASSWORD=

# Storage (R2/S3)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
R2_PUBLIC_URL=

# Calendar
COOKIE_DOMAIN=
AUTH_URL=

# Discord integration
DISCORD_URL=
```

---

## Common Patterns

### 1. API Calls (Frontend)

```typescript
const response = await fetch(`${API_BASE}/api/endpoint`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  credentials: "include", // ALWAYS include for session cookies
  body: JSON.stringify(data),
});
```

### 2. Database Queries (Backend)

```typescript
import { db } from "@surf/db";
import { calls } from "@surf/db/schema";
import { eq } from "drizzle-orm";

const call = await db.select().from(calls).where(eq(calls.id, callId)).limit(1);
```

### 3. Authentication Check

```typescript
// Server-side
const session = await auth.api.getSession({
  headers: await headers(),
});

// Client-side
const { session } = useSession();
```

### 4. File Uploads (R2)

```typescript
const formData = new FormData();
formData.append("file", blob, "filename.webm");

const response = await fetch(`${API_BASE}/api/recording/upload/${id}`, {
  method: "POST",
  credentials: "include",
  body: formData,
});
```

---

## Security Patterns

### Session Cookies
- Always use `credentials: "include"` in fetch calls
- Forward cookies in server components:
  ```typescript
  const cookieHeader = incomingHeaders.get("cookie");
  headers: { ...(cookieHeader && { Cookie: cookieHeader }) }
  ```

### Input Validation
- Zod schemas on all API endpoints
- Sanitize user inputs (especially chat)
- Rate limiting for chat messages (30/min)

### File Storage
- Never expose R2 URLs directly
- Use backend proxy for authenticated streaming
- Generate presigned URLs for temporary access

### SQL Injection Prevention
- Always use Drizzle ORM parameterized queries
- Never use raw SQL with user input

---

## Development Workflow

### Starting the Project

```bash
# Install dependencies
bun install

# Terminal 1: Frontend
bun run dev --filter=web    # Port 3000

# Terminal 2: Backend
bun run dev --filter=api    # Port 1284

# Or run both with Turborepo
bun run dev
```

### Database Operations

```bash
cd packages/db

# Generate migration from schema changes
bun run db:generate

# Apply migrations
bun run db:migrate

# Studio (GUI)
bun run db:studio
```

### Build & Deploy

```bash
# Build all
bun run build

# Type checking
bun run typecheck

# Linting
bun run lint
```

---

## Docker Setup

**Services (docker-compose.yml):**
- **API Service** - Hono backend (Port 3001 in Docker)
- **Web Service** - Next.js frontend (Port 3000)
- **Caddy** - Reverse proxy with HTTPS (Ports 80, 443)

---

## File Naming Conventions

- **Components**: PascalCase (`CallSummary.tsx`)
- **Hooks**: camelCase with `use` prefix (`use-call-media-controls.ts`)
- **Utilities**: kebab-case (`video-thumbnail.ts`)
- **Types**: PascalCase (`Recording`, `CallStatus`)

### Import Order

1. External packages (react, next, etc.)
2. Internal packages (@surf/*)
3. Local imports (../, ./)
4. Types (type imports last)

---

## Quality & Tooling

- **ESLint**: 9.39.2 with shared config
- **Prettier**: 3.7.4 for formatting
- **Husky & Lint-staged**: Pre-commit hooks
- **CommitLint**: Conventional commit validation
- **TypeScript**: Strict mode enabled

---

## Infrastructure

- **Database**: Railway PostgreSQL
- **Cache**: Railway Redis/Valkey
- **Storage**: Cloudflare R2 / AWS S3
- **Email**: Unosend
- **Domain**: surf.live

---

## Troubleshooting

### Session Not Persisting
**Problem**: User logged out on refresh
**Solution**: Ensure `credentials: "include"` in all fetch calls

### WebRTC Connection Failed
**Problem**: Can't connect to media server
**Solution**:
1. Check media server is running
2. Verify `NEXT_PUBLIC_WS_PRODUCTION_URL` in .env
3. Check firewall/CORS settings

### Migration Errors
**Problem**: "type already exists" error
**Solution**: Mark existing migrations as applied in drizzle migrations table

### R2 Upload Failed
**Problem**: Recording upload fails
**Solution**:
1. Verify R2 credentials in .env
2. Check bucket name and permissions

---

## Recent Changes

### Version 0.3 (Current)
- Calendar integration improvements
- Schedule section updates
- Animated stats card enhancements
- Auth configuration updates

---

**Last Updated**: December 27, 2025
**Version**: 0.3
**Build Tool**: Turborepo 2.7.2
