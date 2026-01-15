#!/bin/bash

# Shonen Service Development Script
# Starts all services needed for local development

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_header() {
    echo -e "\n${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"
}

print_status() {
    echo -e "${GREEN}✓${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

# Check if a command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check if a port is in use
port_in_use() {
    lsof -i ":$1" >/dev/null 2>&1
}

# Kill process on port
kill_port() {
    local port=$1
    if port_in_use "$port"; then
        print_warning "Killing process on port $port"
        lsof -ti ":$port" | xargs kill -9 2>/dev/null || true
        sleep 1
    fi
}

# Cleanup function
cleanup() {
    print_header "Shutting down..."

    # Kill local NATS if running
    if [ -n "$NATS_PID" ] && kill -0 "$NATS_PID" 2>/dev/null; then
        kill "$NATS_PID" 2>/dev/null || true
        print_status "Stopped NATS (local)"
    fi

    # Stop Docker NATS if we started it
    if [ "$NATS_DOCKER_STARTED" = true ]; then
        docker stop shonen-dev-nats 2>/dev/null || true
        print_status "Stopped NATS (Docker)"
    fi

    # Kill turbo dev
    pkill -f "turbo dev" 2>/dev/null || true
    pkill -f "nodemon" 2>/dev/null || true
    pkill -f "next dev" 2>/dev/null || true

    print_status "Cleanup complete"
    exit 0
}

# Set up trap for cleanup
trap cleanup SIGINT SIGTERM

print_header "Shonen Service - Development Mode"

# Check prerequisites
echo "Checking prerequisites..."

if ! command_exists bun; then
    print_error "bun is not installed. Please install bun first."
    exit 1
fi
print_status "bun found"

if ! command_exists node; then
    print_error "node is not installed. Please install Node.js first."
    exit 1
fi
print_status "node found ($(node --version))"

# Check for .env file
if [ ! -f ".env" ]; then
    print_warning ".env file not found. Creating from .env.example..."
    if [ -f ".env.example" ]; then
        cp .env.example .env
        print_status "Created .env from .env.example"
        print_warning "Please update .env with your configuration"
    else
        print_error "No .env.example found. Please create a .env file."
        exit 1
    fi
fi
print_status ".env file found"

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    print_header "Installing dependencies..."
    bun install
fi

# Redis Configuration - use from .env
print_header "Redis Configuration"

# Load Redis config from .env
REDIS_HOST=$(grep -E "^REDIS_HOST=" .env 2>/dev/null | cut -d'=' -f2 | tr -d '"')
REDIS_PORT=$(grep -E "^REDIS_PORT=" .env 2>/dev/null | cut -d'=' -f2 | tr -d '"')

if [ -n "$REDIS_HOST" ] && [ "$REDIS_HOST" != "localhost" ] && [ "$REDIS_HOST" != "127.0.0.1" ]; then
    print_status "Using remote Redis: $REDIS_HOST:${REDIS_PORT:-6379}"
else
    # Local Redis - check if running or start it
    REDIS_PORT="${REDIS_PORT:-6379}"
    if port_in_use "$REDIS_PORT"; then
        print_status "Redis already running on port $REDIS_PORT"
    elif command_exists redis-server; then
        print_status "Starting local Redis server..."
        redis-server --daemonize yes --port "$REDIS_PORT" --loglevel warning
        sleep 1
        if port_in_use "$REDIS_PORT"; then
            print_status "Redis started on port $REDIS_PORT"
        else
            print_warning "Failed to start Redis, continuing without it"
        fi
    elif command_exists valkey-server; then
        print_status "Starting local Valkey server..."
        valkey-server --daemonize yes --port "$REDIS_PORT" --loglevel warning
        sleep 1
        if port_in_use "$REDIS_PORT"; then
            print_status "Valkey started on port $REDIS_PORT"
        else
            print_warning "Failed to start Valkey, continuing without it"
        fi
    else
        print_warning "No local Redis and no remote configured"
        print_warning "Cache will use fallback mode"
    fi
fi

# NATS Configuration
print_header "NATS Configuration"

NATS_DOCKER_STARTED=false

# Always set NATS_URL - the code expects NATS to be available
export NATS_URL="nats://localhost:4222"

if port_in_use 4222; then
    print_status "NATS already running on port 4222"
elif command_exists nats-server; then
    print_status "Starting NATS server (local)..."
    nats-server -js -sd /tmp/nats-data &
    NATS_PID=$!
    sleep 2
    if port_in_use 4222; then
        print_status "NATS started on port 4222 (JetStream enabled)"
    else
        print_error "Failed to start local NATS"
        exit 1
    fi
elif command_exists docker; then
    print_status "Starting NATS server (Docker)..."
    docker run -d --rm --name shonen-dev-nats \
        -p 4222:4222 \
        -p 8222:8222 \
        nats:2-alpine --js --sd /data >/dev/null 2>&1
    sleep 2
    if port_in_use 4222; then
        print_status "NATS started on port 4222 (Docker, JetStream enabled)"
        NATS_DOCKER_STARTED=true
    else
        print_error "Failed to start NATS via Docker"
        exit 1
    fi
else
    print_error "NATS is required but neither nats-server nor Docker found"
    print_warning "To install: brew install nats-server (macOS) or install Docker"
    exit 1
fi

# Build packages first
print_header "Building packages..."
bun run build 2>&1 | grep -E "(Building|Build success|error)" || true
print_status "Packages built"

# Start development servers
print_header "Starting development servers..."

echo ""
echo -e "${GREEN}Starting Turbo dev mode...${NC}"
echo ""
echo -e "  ${BLUE}Web:${NC}    http://localhost:3000"
echo -e "  ${BLUE}API:${NC}    http://localhost:1284"
echo -e "  ${BLUE}Redis:${NC}  localhost:6379"
if [ -n "$NATS_URL" ]; then
    echo -e "  ${BLUE}NATS:${NC}   localhost:4222"
fi
echo ""
echo -e "${YELLOW}Press Ctrl+C to stop all services${NC}"
echo ""

# Run turbo dev
exec bun run dev
