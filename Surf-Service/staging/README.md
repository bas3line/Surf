# Surf Meet - Staging Setup

## Quick Start (15 minutes)

### 1. Get a VPS

**Recommended: Hetzner CX22** (~€4.5/month)
- 2 vCPU, 4GB RAM, 40GB SSD
- Location: Choose closest to your users
- OS: Ubuntu 22.04

### 2. Point DNS to VPS

Add these DNS records (Cloudflare or your DNS provider):

| Type | Name | Value |
|------|------|-------|
| A | staging.meet | 139.59.71.141 |
| A | api.staging.meet | 139.59.71.141 |
| A | ws.staging.meet | 139.59.71.141 |
| A | ai.staging.meet | 139.59.71.141 |
| A | media.staging.meet | 139.59.71.141 |

### 3. Setup VPS

SSH into your VPS and run:

```bash
# Run setup script
curl -sSL https://raw.githubusercontent.com/your-org/surf-meet/main/staging/setup-vps.sh | bash

# Or manually:
apt update && apt install -y docker.io docker-compose-plugin
```

### 4. Clone Repositories

```bash
cd /opt/surf-meet

git clone https://github.com/surfmeet/surf.git meet
```

### 5. Configure Environment

```bash
cd meet/staging
cp .env.staging.example .env.staging
nano .env.staging  # Fill in your values
```

**Important values to set:**
- `POSTGRES_PASSWORD` - Strong password
- `BETTER_AUTH_SECRET` - Generate with `openssl rand -base64 32`
- `GOOGLE_CLIENT_ID/SECRET` - From Google Cloud Console
- `PUBLIC_IP` - Your VPS public IP

### 6. Update Caddyfile

Edit `Caddyfile` and replace `{$DOMAIN}` with your actual domain:

```
staging.meet.surf {
    reverse_proxy frontend:3000
}
# ... etc
```

### 7. Deploy

```bash
# Build and start all services
docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --build

# Run database migrations
docker compose -f docker-compose.staging.yml exec api bun run db:migrate

# Check status
docker compose -f docker-compose.staging.yml ps
```

### 8. (Optional) Add Cloudflare Access Protection

For investor demo security:

1. Go to [Cloudflare Zero Trust](https://one.dash.cloudflare.com/)
2. Access > Applications > Add Application
3. Choose "Self-hosted"
4. Add your staging domain
5. Set access policy: "Allow only specific emails"
6. Add your team's emails

**Free tier includes 50 users!**

---

## Architecture

```
Internet
    │
    ▼
┌─────────────────────────────┐
│        Cloudflare           │
│   (Access + DNS + CDN)      │
└─────────────┬───────────────┘
              │
              ▼
┌─────────────────────────────┐
│          Caddy              │
│    (Reverse Proxy + TLS)    │
└─────────────┬───────────────┘
              │
    ┌─────────┼─────────┐
    │         │         │
    ▼         ▼         ▼
┌───────┐ ┌───────┐ ┌───────┐
│Frontend│ │  API  │ │  WS   │
│Next.js │ │ Hono  │ │Server │
└───────┘ └───────┘ └───────┘
    │         │         │
    └─────────┼─────────┘
              │
    ┌─────────┼─────────┐
    │         │         │
    ▼         ▼         ▼
┌───────┐ ┌───────┐ ┌───────┐
│Postgres│ │ Redis │ │ Media │
│  DB    │ │ Cache │ │Server │
└───────┘ └───────┘ └───────┘
```

---

## Commands

```bash
# View logs
docker compose -f docker-compose.staging.yml logs -f

# Restart a service
docker compose -f docker-compose.staging.yml restart frontend

# Rebuild and deploy
docker compose -f docker-compose.staging.yml up -d --build

# Stop everything
docker compose -f docker-compose.staging.yml down

# Database shell
docker compose -f docker-compose.staging.yml exec postgres psql -U postgres -d call

# Redis CLI
docker compose -f docker-compose.staging.yml exec redis redis-cli
```

---

## Troubleshooting

### Services not starting?
```bash
docker compose -f docker-compose.staging.yml logs <service-name>
```

### Database connection issues?
```bash
# Check if postgres is healthy
docker compose -f docker-compose.staging.yml ps postgres
```

### WebRTC/TURN not working?
- Ensure UDP port 3478 is open in firewall
- Check `PUBLIC_IP` in .env.staging matches your VPS IP

---

## Cost Breakdown

| Item | Monthly Cost |
|------|-------------|
| Hetzner CX22 | ~€5 |
| Domain (if new) | ~€1 |
| Cloudflare | Free |
| **Total** | **~€6/month** |

vs. Vercel/Netlify: $20+/month each, and still need backend hosting
