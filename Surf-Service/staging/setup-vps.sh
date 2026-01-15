#!/bin/bash
# ===========================================
# SURF MEET - VPS STAGING SETUP SCRIPT
# ===========================================
# Run this on your fresh Hetzner/DigitalOcean VPS
# Usage: curl -sSL https://raw.githubusercontent.com/yourrepo/setup.sh | bash
# Or: bash setup-vps.sh

set -e

echo "🚀 Setting up Surf Meet Staging Environment..."

# ===========================================
# 1. SYSTEM UPDATES & ESSENTIALS
# ===========================================
echo "📦 Updating system packages..."
apt-get update && apt-get upgrade -y
apt-get install -y \
    curl \
    git \
    ufw \
    fail2ban \
    htop \
    unzip

# ===========================================
# 2. INSTALL DOCKER
# ===========================================
echo "🐳 Installing Docker..."
if ! command -v docker &> /dev/null; then
    curl -fsSL https://get.docker.com | sh
    usermod -aG docker $USER
    systemctl enable docker
    systemctl start docker
fi

# Install Docker Compose plugin
echo "📦 Installing Docker Compose..."
apt-get install -y docker-compose-plugin

# ===========================================
# 3. FIREWALL SETUP
# ===========================================
echo "🔥 Configuring firewall..."
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80/tcp      # HTTP
ufw allow 443/tcp     # HTTPS
ufw allow 3478/tcp    # TURN TCP
ufw allow 3478/udp    # TURN UDP
ufw --force enable

# ===========================================
# 4. CREATE APP DIRECTORY
# ===========================================
echo "📁 Creating app directory..."
mkdir -p /opt/surf-meet
cd /opt/surf-meet

# ===========================================
# 5. INSTRUCTIONS
# ===========================================
echo ""
echo "✅ VPS Setup Complete!"
echo ""
echo "Next steps:"
echo "1. Clone your repos to /opt/surf-meet/"
echo "   git clone <your-meet-repo> meet"
echo "   git clone <your-ai-service-repo> Surf-AI"
echo "   git clone <your-media-server-repo> Surf-Media"
echo ""
echo "2. Copy and configure environment:"
echo "   cd meet/staging"
echo "   cp .env.staging.example .env.staging"
echo "   nano .env.staging  # Fill in your values"
echo ""
echo "3. Update Caddyfile with your domain:"
echo "   export DOMAIN=staging.meet.surf"
echo ""
echo "4. Start the staging environment:"
echo "   docker compose -f docker-compose.staging.yml --env-file .env.staging up -d"
echo ""
echo "5. Run database migrations:"
echo "   docker compose exec api bun run db:migrate"
echo ""
echo "6. (Optional) Set up Cloudflare Access for authentication protection"
echo ""
echo "🎉 Your staging will be live at https://staging.meet.surf"
