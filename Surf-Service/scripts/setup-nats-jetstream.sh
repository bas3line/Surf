#!/bin/bash

# NATS JetStream Setup Script
# This script will enable JetStream on your NATS server

set -e

NATS_SERVER="3.109.216.197"
SSH_KEY="$HOME/Documents/pem_keys/indnatsserver.pem"
SSH_USER="admin"

echo "═══════════════════════════════════════════════════════"
echo "  NATS JetStream Setup"
echo "═══════════════════════════════════════════════════════"
echo ""
echo "Server: $NATS_SERVER"
echo "User: $SSH_USER"
echo ""

# Check if SSH key exists
if [ ! -f "$SSH_KEY" ]; then
    echo "❌ SSH key not found: $SSH_KEY"
    exit 1
fi

echo "Connecting to NATS server..."
echo ""

# Create a temporary script to run on the server
cat > /tmp/setup-jetstream.sh << 'REMOTE_SCRIPT'
#!/bin/bash

echo "Checking NATS installation..."

# Check if NATS server is running
if ! systemctl is-active --quiet nats-server 2>/dev/null && ! pgrep -x nats-server > /dev/null; then
    echo "⚠️  NATS server is not running"
    echo ""
    echo "Please start NATS server first:"
    echo "  sudo systemctl start nats-server"
    echo ""
    echo "Or if using Docker:"
    echo "  docker start nats"
    exit 1
fi

# Check current NATS configuration
NATS_CONFIG="/etc/nats/nats-server.conf"
if [ ! -f "$NATS_CONFIG" ]; then
    NATS_CONFIG="/usr/local/etc/nats-server.conf"
fi
if [ ! -f "$NATS_CONFIG" ]; then
    NATS_CONFIG="$HOME/nats-server.conf"
fi

echo "Looking for NATS config file..."
if [ -f "$NATS_CONFIG" ]; then
    echo "✓ Found config: $NATS_CONFIG"
else
    echo "❌ NATS config file not found"
    echo ""
    echo "Creating default config at ~/nats-server.conf..."
    NATS_CONFIG="$HOME/nats-server.conf"
fi

# Backup existing config
if [ -f "$NATS_CONFIG" ]; then
    sudo cp "$NATS_CONFIG" "${NATS_CONFIG}.backup.$(date +%Y%m%d_%H%M%S)" 2>/dev/null || \
        cp "$NATS_CONFIG" "${NATS_CONFIG}.backup.$(date +%Y%m%d_%H%M%S)"
    echo "✓ Backed up existing config"
fi

# Create/update NATS config with JetStream enabled
echo ""
echo "Creating NATS configuration with JetStream..."

sudo tee "$NATS_CONFIG" > /dev/null 2>&1 || tee "$NATS_CONFIG" > /dev/null << 'EOF'
# NATS Server Configuration
# Listen for client connections
port: 4222

# HTTP monitoring port
http_port: 8222

# Server name
server_name: surf-nats

# Logging
debug: false
trace: false
logtime: true

# JetStream Configuration
jetstream {
  # Enable JetStream
  enabled: true
  
  # Store directory for persistent data
  store_dir: "/var/lib/nats/jetstream"
  
  # Maximum memory usage (1GB)
  max_memory_store: 1073741824
  
  # Maximum file storage (10GB)
  max_file_store: 10737418240
}

# Limits
max_connections: 10000
max_payload: 8388608  # 8MB

# Cluster configuration (optional - for multi-node setup)
# cluster {
#   name: surf-cluster
#   listen: 0.0.0.0:6222
#   routes: []
# }
EOF

echo "✓ Configuration updated"

# Create JetStream data directory
JETSTREAM_DIR="/var/lib/nats/jetstream"
if [ ! -d "$JETSTREAM_DIR" ]; then
    sudo mkdir -p "$JETSTREAM_DIR" 2>/dev/null || mkdir -p "$HOME/nats-jetstream"
    if [ -d "$JETSTREAM_DIR" ]; then
        sudo chown -R $USER:$USER "$JETSTREAM_DIR" 2>/dev/null || true
        echo "✓ Created JetStream directory: $JETSTREAM_DIR"
    else
        echo "✓ Will use: $HOME/nats-jetstream"
        sed -i "s|/var/lib/nats/jetstream|$HOME/nats-jetstream|g" "$NATS_CONFIG"
    fi
fi

echo ""
echo "═══════════════════════════════════════════════════════"
echo "  Configuration Complete!"
echo "═══════════════════════════════════════════════════════"
echo ""
echo "Next steps:"
echo ""
echo "1. Restart NATS server:"
echo "   sudo systemctl restart nats-server"
echo "   OR"
echo "   nats-server -c $NATS_CONFIG"
echo ""
echo "2. Verify JetStream is enabled:"
echo "   nats account info"
echo ""
echo "3. Check server status:"
echo "   nats server info"
echo ""
REMOTE_SCRIPT

# Copy script to server and execute
echo "Uploading setup script..."
scp -i "$SSH_KEY" -o StrictHostKeyChecking=no /tmp/setup-jetstream.sh "$SSH_USER@$NATS_SERVER:/tmp/" 2>/dev/null

echo "Running setup on server..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "$SSH_USER@$NATS_SERVER" "bash /tmp/setup-jetstream.sh"

# Cleanup
rm /tmp/setup-jetstream.sh

echo ""
echo "═══════════════════════════════════════════════════════"
echo "  Setup Complete!"
echo "═══════════════════════════════════════════════════════"
echo ""
echo "To restart NATS with new configuration, run:"
echo "  ssh -i $SSH_KEY $SSH_USER@$NATS_SERVER 'sudo systemctl restart nats-server'"
echo ""

