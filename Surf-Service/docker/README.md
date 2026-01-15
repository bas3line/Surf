# Docker Deployment

## Quick Start

```bash
# Clone repo
git clone https://github.com/surfmeet/surf.git
cd meet

# Create env file
cp docker/.env.example docker/.env
nano docker/.env  # Fill in your values

# Start everything
docker compose --env-file docker/.env up -d --build
```

## Services

| Service | Port | Description |
|---------|------|-------------|
| web     | 3000 | Next.js frontend |
| api     | 3001 | Hono API backend |
| caddy   | 80/443 | Reverse proxy with auto SSL |

## Commands

```bash
# Start
docker compose --env-file docker/.env up -d

# Rebuild and start
docker compose --env-file docker/.env up -d --build

# View logs
docker compose logs -f

# View specific service logs
docker compose logs -f api
docker compose logs -f web

# Stop
docker compose down

# Stop and remove volumes
docker compose down -v
```

## Media Server

The media server runs separately (Rust binary). Start it on the host:

```bash
cd /path/to/Surf-Media
./surf-media
```

Or add it to systemd/pm2.

## SSL Certificates

Caddy automatically provisions SSL certificates from Let's Encrypt.

Make sure your DNS records point to the server:
- `staging.meet.surf` → your-server-ip
- `api.staging.meet.surf` → your-server-ip
- `media.staging.meet.surf` → your-server-ip

## Environment Variables

See `docker/.env.example` for all required variables.
