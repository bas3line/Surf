#!/bin/bash
# ===========================================
# SURF MEET - DEPLOY SCRIPT
# ===========================================
# Run this to deploy/redeploy the staging environment
# Usage: ./deploy.sh

set -e

STAGING_DIR="/opt/surf-meet"
COMPOSE_FILE="meet/staging/docker-compose.staging.yml"
ENV_FILE="meet/staging/.env.staging"

cd $STAGING_DIR

echo "🔄 Pulling latest code..."
cd meet && git pull origin main && cd ..
cd Surf-AI && git pull origin main && cd ..
cd Surf-Media && git pull origin main && cd ..

echo "🔨 Building and deploying..."
docker compose -f $COMPOSE_FILE --env-file $ENV_FILE build --no-cache
docker compose -f $COMPOSE_FILE --env-file $ENV_FILE up -d

echo "🧹 Cleaning up old images..."
docker image prune -f

echo "📊 Checking service status..."
docker compose -f $COMPOSE_FILE ps

echo ""
echo "✅ Deployment complete!"
echo "🔍 View logs: docker compose -f $COMPOSE_FILE logs -f"
