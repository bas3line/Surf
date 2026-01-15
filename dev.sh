#!/bin/bash

# Surf-Meet Development Script
# Runs both Surf-Media (Rust) and Surf-Service (TypeScript) concurrently

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Get the directory where this script is located
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo -e "${CYAN}╔════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║     Surf-Meet Development Launcher     ║${NC}"
echo -e "${CYAN}╚════════════════════════════════════════╝${NC}"
echo ""

# Check if required tools are installed
echo -e "${BLUE}[1/3]${NC} Checking dependencies..."

if ! command -v cargo &> /dev/null; then
    echo -e "${RED}✗ Cargo not found. Please install Rust: https://rustup.rs/${NC}"
    exit 1
fi

if ! command -v bun &> /dev/null; then
    echo -e "${RED}✗ Bun not found. Please install Bun: https://bun.sh/${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Cargo found: $(cargo --version)${NC}"
echo -e "${GREEN}✓ Bun found: $(bun --version)${NC}"
echo ""

# Function to cleanup background processes on exit
cleanup() {
    echo ""
    echo -e "${YELLOW}Shutting down services...${NC}"
    jobs -p | xargs -r kill 2>/dev/null || true
    wait 2>/dev/null || true
    echo -e "${GREEN}✓ All services stopped${NC}"
    exit 0
}

trap cleanup SIGINT SIGTERM EXIT

# Start Surf-Media (Rust)
echo -e "${BLUE}[2/3]${NC} Starting Surf-Media (Rust WebRTC SFU)..."
cd "$SCRIPT_DIR/Surf-Media"
(
    echo -e "${MAGENTA}[Surf-Media]${NC} Starting on http://localhost:9091"
    cargo run 2>&1 | sed "s/^/$(echo -e ${MAGENTA})[Surf-Media]$(echo -e ${NC}) /"
) &
MEDIA_PID=$!

# Wait a bit for Surf-Media to initialize
sleep 2

# Start Surf-Service (TypeScript)
echo -e "${BLUE}[3/3]${NC} Starting Surf-Service (Node.js API)..."
cd "$SCRIPT_DIR/Surf-Service"
(
    echo -e "${CYAN}[Surf-Service]${NC} Starting on http://localhost:1284"
    bun run dev 2>&1 | sed "s/^/$(echo -e ${CYAN})[Surf-Service]$(echo -e ${NC}) /"
) &
SERVICE_PID=$!

echo ""
echo -e "${GREEN}╔════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║          Services Running!             ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════╝${NC}"
echo ""
echo -e "${MAGENTA}Surf-Media:${NC}   http://localhost:9091 (WebRTC SFU)"
echo -e "${CYAN}Surf-Service:${NC} http://localhost:1284 (API Server)"
echo ""
echo -e "${YELLOW}Press Ctrl+C to stop all services${NC}"
echo ""

# Wait for both processes
wait $MEDIA_PID $SERVICE_PID

