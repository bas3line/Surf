#!/bin/bash

# Shonen Service Migration Script
# Runs database migrations with an optional custom database URL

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

usage() {
    echo -e "${BLUE}Usage:${NC} $0 <command> [db_url]"
    echo ""
    echo -e "${BLUE}Commands:${NC}"
    echo "  up        Run pending migrations"
    echo "  down      Rollback the last migration"
    echo "  status    Show migration status"
    echo "  reset     Reset all migrations (DANGEROUS)"
    echo "  generate  Generate new migration from schema changes"
    echo "  push      Push schema changes directly (dev only)"
    echo "  studio    Open Drizzle Studio"
    echo ""
    echo -e "${BLUE}Arguments:${NC}"
    echo "  db_url    Optional database URL (overrides DATABASE_URL env var)"
    echo ""
    echo -e "${BLUE}Examples:${NC}"
    echo "  $0 up"
    echo "  $0 up postgres://user:pass@localhost:5432/mydb"
    echo "  $0 status"
    echo "  $0 generate"
    echo ""
    exit 1
}

# Check if command is provided
if [ -z "$1" ]; then
    usage
fi

COMMAND="$1"
DB_URL="$2"

# Get the script directory and project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Change to project root
cd "$PROJECT_ROOT"

print_header "Shonen Database Migrations"

# Check if bun is available
if ! command -v bun &> /dev/null; then
    print_error "bun is not installed. Please install bun first."
    exit 1
fi

# Set DATABASE_URL if provided
if [ -n "$DB_URL" ]; then
    export DATABASE_URL="$DB_URL"
    print_status "Using provided database URL"
else
    # Try to load from .env if DATABASE_URL not set
    if [ -z "$DATABASE_URL" ] && [ -f ".env" ]; then
        export $(grep -E "^DATABASE_URL=" .env | xargs)
        if [ -n "$DATABASE_URL" ]; then
            print_status "Using DATABASE_URL from .env"
        fi
    fi
fi

# Verify DATABASE_URL is set
if [ -z "$DATABASE_URL" ]; then
    print_error "DATABASE_URL is not set."
    echo "Please either:"
    echo "  1. Pass the database URL as second argument: $0 $COMMAND <db_url>"
    echo "  2. Set DATABASE_URL environment variable"
    echo "  3. Add DATABASE_URL to your .env file"
    exit 1
fi

# Mask password in URL for display
MASKED_URL=$(echo "$DATABASE_URL" | sed -E 's/:[^:@]+@/:****@/')
print_status "Database: $MASKED_URL"

# Change to db package directory
cd "$PROJECT_ROOT/packages/db"

case "$COMMAND" in
    up)
        print_header "Running migrations..."
        DATABASE_URL="$DATABASE_URL" bun run src/cli/migrate.ts up
        print_status "Migrations completed successfully"
        ;;
    down)
        print_header "Rolling back last migration..."
        DATABASE_URL="$DATABASE_URL" bun run src/cli/migrate.ts down
        print_status "Rollback completed successfully"
        ;;
    status)
        print_header "Migration status..."
        DATABASE_URL="$DATABASE_URL" bun run src/cli/migrate.ts status
        ;;
    reset)
        print_warning "This will reset ALL migrations and data!"
        read -p "Are you sure? (yes/no): " confirm
        if [ "$confirm" = "yes" ]; then
            print_header "Resetting migrations..."
            DATABASE_URL="$DATABASE_URL" bun run src/cli/migrate.ts reset
            print_status "Reset completed"
        else
            print_status "Reset cancelled"
        fi
        ;;
    generate)
        print_header "Generating migration..."
        DATABASE_URL="$DATABASE_URL" bun run db:generate
        print_status "Migration generated"
        ;;
    push)
        print_warning "This pushes schema changes directly without migrations (dev only)"
        print_header "Pushing schema..."
        DATABASE_URL="$DATABASE_URL" bun run db:push
        print_status "Schema pushed"
        ;;
    studio)
        print_header "Starting Drizzle Studio..."
        DATABASE_URL="$DATABASE_URL" bun run db:studio
        ;;
    *)
        print_error "Unknown command: $COMMAND"
        usage
        ;;
esac

echo ""
print_status "Done!"
