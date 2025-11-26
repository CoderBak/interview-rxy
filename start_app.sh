#!/bin/bash

# AI Interview System Startup Script
# Version 3.0 - Refactored for better reliability and production support

set -e  # Exit on error
set -o pipefail  # Exit on pipe failure

# Script directory
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

# Load environment variables from backend/.env
if [ -f "backend/.env" ]; then
    export $(cat backend/.env | grep -v '^#' | xargs)
fi

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
MAGENTA='\033[0;35m'
NC='\033[0m' # No Color

# ===================================
# Configuration with production defaults
# ===================================
BACKEND_PORT=${PORT:-3000}
FRONTEND_PORT=${FRONTEND_PORT:-5002}  # Actual Vue dev server port
FRONTEND_BUILD_MODE=${FRONTEND_BUILD_MODE:-"serve"}  # "serve" for dev, "build" for production
FORCE_REBUILD=${FORCE_REBUILD:-true}  # Default to true to ensure changes take effect
MONGODB_PORT=${MONGODB_PORT:-27017}
MONGODB_URI=${MONGODB_URI:-"mongodb://localhost:27017/interview_db"}
REDIS_HOST=${REDIS_HOST:-"localhost"}
REDIS_PORT=${REDIS_PORT:-6379}
MIN_NODE_VERSION=${MIN_NODE_VERSION:-14}
LOG_DIR=${LOG_DIR:-"./logs"}
PID_DIR="./pids"
CONFIG_FILE="./shared/config.js"

# Production URLs
PRODUCTION_URL="https://127.0.0.1:5000"
EXTERNAL_URL="https://121.41.25.186:5000"

# TTS Service configuration
ENABLE_TTS=${ENABLE_TTS:-true}
TTS_SERVICE_URL=${TTS_SERVICE_URL:-"http://localhost:8001"}
TTS_API_KEY=${TTS_API_KEY:-"tts-key"}
TTS_SERVICE_TYPE=${TTS_SERVICE_TYPE:-"higgs"}

# Concurrency settings
AI_MAX_CONCURRENT=${AI_MAX_CONCURRENT:-5}
AI_MAX_QUEUE_SIZE=${AI_MAX_QUEUE_SIZE:-500}  # Increased for high concurrency
AI_TIMEOUT=${AI_TIMEOUT:-30000}
AI_RETRY_ATTEMPTS=${AI_RETRY_ATTEMPTS:-3}

# PM2 configuration
USE_PM2=${USE_PM2:-false}
PM2_CONFIG="ecosystem.config.js"

echo "========================================="
echo "   AI Interview System Startup Script    "
echo "   Version 3.0 - Production Ready        "
echo "========================================="
echo ""

# ===================================
# Helper Functions
# ===================================

print_status() {
    local status=$1
    local message=$2
    case $status in
        "success") echo -e "${GREEN}✓ $message${NC}" ;;
        "error") echo -e "${RED}✗ $message${NC}" ;;
        "warning") echo -e "${YELLOW}⚠ $message${NC}" ;;
        "info") echo -e "${BLUE}ℹ $message${NC}" ;;
        "step") echo -e "${CYAN}▶ $message${NC}" ;;
        "tts") echo -e "${MAGENTA}♪ $message${NC}" ;;
    esac
}

command_exists() {
    command -v "$1" >/dev/null 2>&1
}

check_port() {
    local port=$1
    if command_exists lsof; then
        lsof -Pi :$port -sTCP:LISTEN -t >/dev/null 2>&1
    elif command_exists netstat; then
        netstat -tuln 2>/dev/null | grep -q ":$port "
    else
        nc -z localhost $port 2>/dev/null
    fi
}

get_port_process() {
    local port=$1
    if command_exists lsof; then
        lsof -t -i:$port 2>/dev/null || echo ""
    else
        echo ""
    fi
}

check_node_version() {
    local current_version=$(node -v | cut -d'v' -f2)
    local required_version=$1
    
    if [ "$(printf '%s\n' "$required_version" "$current_version" | sort -V | head -n1)" = "$required_version" ]; then
        return 0
    else
        return 1
    fi
}

check_mongodb() {
    if command_exists mongosh; then
        mongosh --quiet --eval "db.adminCommand('ping')" "$MONGODB_URI" >/dev/null 2>&1
    elif command_exists mongo; then
        mongo --quiet --eval "db.adminCommand('ping')" "$MONGODB_URI" >/dev/null 2>&1
    else
        return 1
    fi
}

check_redis() {
    if command_exists redis-cli; then
        redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping >/dev/null 2>&1
    else
        return 1
    fi
}

wait_for_service() {
    local name=$1
    local url=$2
    local max_attempts=${3:-30}
    local attempt=0
    
    echo -n "Waiting for $name to be ready"
    while [ $attempt -lt $max_attempts ]; do
        if curl --noproxy localhost -s -f "$url" >/dev/null 2>&1; then
            echo ""
            return 0
        fi
        echo -n "."
        sleep 1
        ((attempt++))
    done
    echo ""
    return 1
}

# ===================================
# Setup Functions
# ===================================

create_directories() {
    mkdir -p "$LOG_DIR"
    mkdir -p "$PID_DIR"
    mkdir -p "backups"
    mkdir -p "audio-cache"  # For TTS audio caching
}

backup_logs() {
    if [ -d "$LOG_DIR" ] && [ "$(ls -A $LOG_DIR 2>/dev/null)" ]; then
        local backup_dir="backups/logs_$(date +%Y%m%d_%H%M%S)"
        mkdir -p "$backup_dir"
        cp -r "$LOG_DIR"/* "$backup_dir" 2>/dev/null || true
        # Clear old log files
        > "$LOG_DIR/backend.log" 2>/dev/null || true
        > "$LOG_DIR/frontend-$FRONTEND_PORT.log" 2>/dev/null || true
        print_status "info" "Previous logs backed up to $backup_dir"
    fi
}

# ===================================
# Environment Checks
# ===================================

check_environment() {
    print_status "step" "Checking environment..."
    
    # Check Node.js
    if ! command_exists node; then
        print_status "error" "Node.js is not installed. Please install Node.js v$MIN_NODE_VERSION or higher."
        exit 1
    fi
    
    if ! check_node_version "$MIN_NODE_VERSION"; then
        print_status "error" "Node.js version is too old. Found $(node -v), need v$MIN_NODE_VERSION or higher."
        exit 1
    fi
    print_status "success" "Node.js $(node -v) is installed"
    
    # Check npm/yarn
    if command_exists yarn; then
        print_status "success" "Yarn $(yarn -v) is installed"
        PKG_MANAGER="yarn"
    elif command_exists npm; then
        print_status "success" "npm $(npm -v) is installed"
        PKG_MANAGER="npm"
    else
        print_status "error" "Neither npm nor yarn is installed."
        exit 1
    fi
    
    # Check PM2 if requested
    if [ "$USE_PM2" = "true" ]; then
        if ! command_exists pm2; then
            print_status "warning" "PM2 not found. Installing globally..."
            $PKG_MANAGER install -g pm2
        else
            print_status "success" "PM2 $(pm2 -v) is installed"
        fi
    fi
}

check_mongodb_service() {
    print_status "step" "Checking MongoDB..."
    
    if ! check_mongodb; then
        print_status "warning" "MongoDB is not accessible at $MONGODB_URI"
        
        # Try to start MongoDB if it's installed locally
        if command_exists mongod && [ "$MONGODB_URI" = "mongodb://localhost:27017/interview_db" ]; then
            print_status "info" "Attempting to start local MongoDB..."
            
            if command_exists systemctl; then
                sudo systemctl start mongod 2>/dev/null || true
            elif command_exists brew; then
                brew services start mongodb-community 2>/dev/null || true
            else
                mongod --fork --logpath "$LOG_DIR/mongodb.log" --dbpath /usr/local/var/mongodb 2>/dev/null || true
            fi
            
            sleep 3
            
            if check_mongodb; then
                print_status "success" "MongoDB started successfully"
            else
                print_status "error" "Failed to start MongoDB. Please start it manually."
                exit 1
            fi
        else
            print_status "error" "Cannot connect to MongoDB at $MONGODB_URI"
            exit 1
        fi
    else
        print_status "success" "MongoDB is accessible"
    fi
}

check_redis_service() {
    print_status "step" "Checking Redis (optional for caching)..."
    
    if ! check_redis; then
        print_status "warning" "Redis is not accessible at $REDIS_HOST:$REDIS_PORT"
        print_status "info" "System will run without Redis caching"
    else
        print_status "success" "Redis is accessible - caching enabled"
    fi
}

check_tts_service() {
    print_status "step" "Checking TTS Service..."
    
    if [ "$ENABLE_TTS" != "true" ]; then
        print_status "info" "TTS service is disabled"
        return 0
    fi
    
    # Check if TTS service is accessible
    if curl -s -f -H "Authorization: Bearer $TTS_API_KEY" "$TTS_SERVICE_URL/health" >/dev/null 2>&1; then
        print_status "tts" "Higgs-Audio TTS service is accessible at $TTS_SERVICE_URL"
        
        # Get detailed status
        local tts_status=$(curl -s -H "Authorization: Bearer $TTS_API_KEY" "$TTS_SERVICE_URL/health" 2>/dev/null)
        if echo "$tts_status" | grep -q "healthy"; then
            print_status "success" "TTS service is healthy (Higgs-Audio V2 3B)"
        fi
    else
        print_status "warning" "TTS service not accessible at $TTS_SERVICE_URL"
        print_status "info" "TTS features will be unavailable"
        print_status "info" "To enable TTS, ensure higgs_tts_server.py is running on GPU server"
    fi
}

check_nginx_service() {
    print_status "step" "Checking Nginx (for HTTPS access)..."
    
    if command_exists nginx; then
        if nginx -t 2>/dev/null; then
            print_status "success" "Nginx configuration is valid"
        else
            print_status "warning" "Nginx configuration has errors"
        fi
        
        if check_port 5000; then
            print_status "success" "Nginx is running on port 5000 (HTTPS)"
        else
            print_status "warning" "Nginx is not running on port 5000"
            print_status "info" "HTTPS access at $PRODUCTION_URL will not be available"
        fi
    else
        print_status "warning" "Nginx is not installed"
        print_status "info" "HTTPS access will not be available"
    fi
}

check_ports() {
    print_status "step" "Checking ports..."
    local port_issues=0
    
    # Check backend port
    if check_port $BACKEND_PORT; then
        local pid=$(get_port_process $BACKEND_PORT)
        print_status "warning" "Port $BACKEND_PORT (Backend) is already in use${pid:+ (PID: $pid)}"
        
        # Auto-kill the process
        if [ ! -z "$pid" ]; then
            print_status "info" "Killing process on port $BACKEND_PORT..."
            kill -9 $pid 2>/dev/null || true
            sleep 1
            if ! check_port $BACKEND_PORT; then
                print_status "success" "Port $BACKEND_PORT is now free"
            else
                port_issues=$((port_issues + 1))
            fi
        else
            port_issues=$((port_issues + 1))
        fi
    else
        print_status "success" "Port $BACKEND_PORT (Backend) is available"
    fi
    
    # Check frontend port (only in dev mode)
    if [ "$FRONTEND_BUILD_MODE" = "serve" ]; then
        if check_port $FRONTEND_PORT; then
            local pid=$(get_port_process $FRONTEND_PORT)
            print_status "warning" "Port $FRONTEND_PORT (Frontend) is already in use${pid:+ (PID: $pid)}"
            
            # Auto-kill the process
            if [ ! -z "$pid" ]; then
                print_status "info" "Killing process on port $FRONTEND_PORT..."
                kill -9 $pid 2>/dev/null || true
                sleep 1
                if ! check_port $FRONTEND_PORT; then
                    print_status "success" "Port $FRONTEND_PORT is now free"
                else
                    port_issues=$((port_issues + 1))
                fi
            else
                port_issues=$((port_issues + 1))
            fi
        else
            print_status "success" "Port $FRONTEND_PORT (Frontend) is available"
        fi
    fi
    
    if [ $port_issues -gt 0 ]; then
        print_status "error" "Could not free all required ports. Please check manually."
        exit 1
    fi
}

# ===================================
# Dependency Management
# ===================================

install_dependencies() {
    print_status "step" "Checking dependencies..."
    
    # Backend dependencies
    if [ ! -d "backend/node_modules" ] || [ "backend/package.json" -nt "backend/node_modules" ]; then
        print_status "info" "Installing backend dependencies..."
        cd backend
        $PKG_MANAGER install
        cd ..
        print_status "success" "Backend dependencies installed"
    else
        print_status "success" "Backend dependencies are up to date"
    fi
    
    # Frontend dependencies
    if [ ! -d "frontend/node_modules" ] || [ "frontend/package.json" -nt "frontend/node_modules" ]; then
        print_status "info" "Installing frontend dependencies..."
        cd frontend
        $PKG_MANAGER install
        cd ..
        print_status "success" "Frontend dependencies installed"
    else
        print_status "success" "Frontend dependencies are up to date"
    fi
}

check_configuration() {
    print_status "step" "Checking configuration..."
    
    # Check backend .env
    if [ ! -f "backend/.env" ]; then
        if [ -f ".env.example" ]; then
            cp .env.example backend/.env
            print_status "warning" "Created backend/.env from template. Please update with your configuration."
        else
            print_status "error" "No .env file found in backend directory"
            exit 1
        fi
    else
        print_status "success" "Backend configuration exists"
    fi
    
    # Display important settings
    print_status "info" "Configuration:"
    echo "   - Backend port: $BACKEND_PORT"
    echo "   - Frontend port: $FRONTEND_PORT"
    echo "   - Frontend mode: $FRONTEND_BUILD_MODE"
    echo "   - MongoDB: $MONGODB_URI"
    echo "   - Redis: $REDIS_HOST:$REDIS_PORT"
    echo "   - TTS enabled: $ENABLE_TTS"
    echo "   - AI concurrent requests: $AI_MAX_CONCURRENT"
    echo "   - AI queue size: $AI_MAX_QUEUE_SIZE"
}

# ===================================
# Service Starting Functions
# ===================================

start_backend() {
    print_status "info" "Starting backend server..."
    
    cd backend
    
    # Export environment variables for backend
    export PORT=$BACKEND_PORT
    export ENABLE_TTS=$ENABLE_TTS
    export TTS_SERVICE_URL=$TTS_SERVICE_URL
    export TTS_API_KEY=$TTS_API_KEY
    export TTS_SERVICE_TYPE=$TTS_SERVICE_TYPE
    export AI_MAX_CONCURRENT=$AI_MAX_CONCURRENT
    export AI_MAX_QUEUE_SIZE=$AI_MAX_QUEUE_SIZE
    
    nohup node app.js > "../$LOG_DIR/backend.log" 2>&1 &
    local backend_pid=$!
    echo $backend_pid > "../$PID_DIR/backend.pid"
    cd ..
    
    print_status "success" "Backend started (PID: $backend_pid)"
    
    # Wait for backend to be ready
    if wait_for_service "backend" "http://localhost:$BACKEND_PORT/api/topics" 30; then
        print_status "success" "Backend is ready"
        
        # Check TTS endpoint if enabled
        if [ "$ENABLE_TTS" = "true" ]; then
            if curl -s "http://localhost:$BACKEND_PORT/api/tts/health" | grep -q "success"; then
                print_status "tts" "TTS endpoint is available at /api/tts/*"
            fi
        fi
    else
        print_status "error" "Backend failed to start properly"
        kill $backend_pid 2>/dev/null || true
        rm -f "$PID_DIR/backend.pid"
        exit 1
    fi
}

start_frontend_dev() {
    print_status "info" "Starting frontend development server..."
    
    cd frontend
    
    # Export port for Vue to use
    export PORT=$FRONTEND_PORT
    
    if [ "$PKG_MANAGER" = "yarn" ]; then
        nohup yarn serve > "../$LOG_DIR/frontend-$FRONTEND_PORT.log" 2>&1 &
    else
        nohup npm run serve > "../$LOG_DIR/frontend-$FRONTEND_PORT.log" 2>&1 &
    fi
    
    local frontend_pid=$!
    echo $frontend_pid > "../$PID_DIR/frontend.pid"
    cd ..
    
    print_status "success" "Frontend dev server started (PID: $frontend_pid)"
    print_status "info" "Frontend will be available at http://localhost:$FRONTEND_PORT"
    
    # Wait a bit for Vue to start
    sleep 5
    
    # Check if Vue selected a different port
    if grep -q "App running at" "$LOG_DIR/frontend-$FRONTEND_PORT.log" 2>/dev/null; then
        local actual_port=$(grep "Local:" "$LOG_DIR/frontend-$FRONTEND_PORT.log" | grep -oE "[0-9]+" | tail -1)
        if [ "$actual_port" != "$FRONTEND_PORT" ]; then
            print_status "warning" "Vue is running on port $actual_port instead of $FRONTEND_PORT"
            print_status "info" "Access frontend at http://localhost:$actual_port"
        fi
    fi
}

start_frontend_production() {
    print_status "info" "Building frontend for production..."
    
    cd frontend
    
    # Always rebuild in production mode when FORCE_REBUILD is true
    if [ "$FORCE_REBUILD" = "true" ] || [ ! -d "dist" ]; then
        print_status "info" "Rebuilding frontend (FORCE_REBUILD=$FORCE_REBUILD)..."
        
        # Clean previous build
        rm -rf dist
        
        # Build with production optimizations
        if [ "$PKG_MANAGER" = "yarn" ]; then
            NODE_ENV=production yarn build
        else
            NODE_ENV=production npm run build
        fi
        
        # Check if build was successful
        if [ -d "dist" ] && [ -f "dist/index.html" ]; then
            print_status "success" "Frontend built successfully"
            
            # Add cache busting
            local timestamp=$(date +%s)
            if command_exists sed; then
                # Add version query parameter to force cache refresh
                sed -i.bak "s/\.js\"/\.js?v=$timestamp\"/g" dist/index.html 2>/dev/null || true
                sed -i.bak "s/\.css\"/\.css?v=$timestamp\"/g" dist/index.html 2>/dev/null || true
                rm -f dist/index.html.bak
            fi
            
            print_status "info" "Cache busting applied (v=$timestamp)"
        else
            print_status "error" "Frontend build failed"
            cd ..
            exit 1
        fi
    else
        print_status "info" "Using existing frontend build"
    fi
    
    cd ..
    
    # Check if nginx is configured to serve the files
    if command_exists nginx && check_port 5000; then
        print_status "success" "Frontend will be served by Nginx at:"
        echo "   - Local HTTPS: $PRODUCTION_URL"
        echo "   - External HTTPS: $EXTERNAL_URL"
        echo "   - TTS Test Page: $PRODUCTION_URL/tts-test"
    else
        print_status "warning" "Nginx is not running. Frontend files are built but not served."
        print_status "info" "Start nginx or use development mode to access the frontend"
    fi
}

start_with_pm2() {
    print_status "info" "Starting with PM2..."
    
    # Stop any existing PM2 processes
    pm2 delete all 2>/dev/null || true
    
    # Start the application
    pm2 start "$PM2_CONFIG" --env production
    
    # Save PM2 configuration
    pm2 save
    
    # Set up PM2 startup script
    pm2 startup 2>/dev/null || true
    
    print_status "success" "Application started with PM2"
    pm2 status
}

# ===================================
# Main Execution
# ===================================

main() {
    # Create necessary directories
    create_directories
    
    # Backup existing logs
    backup_logs
    
    # Run all checks
    check_environment
    check_mongodb_service
    check_redis_service
    check_tts_service
    check_nginx_service
    check_ports
    install_dependencies
    check_configuration
    
    # Start the application
    echo ""
    print_status "step" "Starting AI Interview System..."
    echo ""
    
    if [ "$USE_PM2" = "true" ] && [ -f "$PM2_CONFIG" ]; then
        start_with_pm2
    else
        # Start backend
        start_backend
        
        # Start frontend based on mode
        if [ "$FRONTEND_BUILD_MODE" = "build" ]; then
            start_frontend_production
        else
            start_frontend_dev
        fi
    fi
    
    # Display success message
    echo ""
    echo "========================================="
    print_status "success" "AI Interview System started successfully!"
    echo "========================================="
    echo ""
    
    # Display access information
    echo -e "${BLUE}Access URLs:${NC}"
    if [ "$FRONTEND_BUILD_MODE" = "build" ]; then
        echo -e "  ${GREEN}Production (HTTPS):${NC}"
        echo -e "    Local: $PRODUCTION_URL"
        echo -e "    External: $EXTERNAL_URL"
        echo -e "    TTS Test: $EXTERNAL_URL/tts-test"
    else
        echo -e "  ${GREEN}Development:${NC}"
        echo -e "    Frontend: http://localhost:$FRONTEND_PORT"
        echo -e "    TTS Test: http://localhost:$FRONTEND_PORT/tts-test"
    fi
    echo -e "  ${GREEN}Backend API:${NC} http://localhost:$BACKEND_PORT/api"
    echo ""
    
    # Display service status
    echo -e "${BLUE}Service Status:${NC}"
    echo -e "  MongoDB: ${GREEN}✓ Connected${NC}"
    
    if check_redis; then
        echo -e "  Redis: ${GREEN}✓ Connected (caching enabled)${NC}"
    else
        echo -e "  Redis: ${YELLOW}✗ Not connected (caching disabled)${NC}"
    fi
    
    if [ "$ENABLE_TTS" = "true" ] && curl -s -f -H "Authorization: Bearer $TTS_API_KEY" "$TTS_SERVICE_URL/health" >/dev/null 2>&1; then
        echo -e "  TTS: ${GREEN}✓ Higgs-Audio V2 3B ready${NC}"
    else
        echo -e "  TTS: ${YELLOW}✗ Not available${NC}"
    fi
    
    if check_port 5000; then
        echo -e "  Nginx: ${GREEN}✓ Running (HTTPS on port 5000)${NC}"
    else
        echo -e "  Nginx: ${YELLOW}✗ Not running${NC}"
    fi
    echo ""
    
    # Display monitoring endpoints
    echo -e "${BLUE}Monitoring Endpoints:${NC}"
    echo -e "  Health: http://localhost:$BACKEND_PORT/api/status/health"
    echo -e "  Queue: http://localhost:$BACKEND_PORT/api/status/queue"
    echo -e "  Metrics: http://localhost:$BACKEND_PORT/api/status/metrics"
    if [ "$ENABLE_TTS" = "true" ]; then
        echo -e "  TTS Health: http://localhost:$BACKEND_PORT/api/tts/health"
    fi
    echo ""
    
    # Display commands
    if [ "$USE_PM2" = "true" ]; then
        echo -e "${BLUE}PM2 Commands:${NC}"
        echo -e "  Status: ${GREEN}pm2 status${NC}"
        echo -e "  Logs: ${GREEN}pm2 logs${NC}"
        echo -e "  Stop: ${GREEN}pm2 stop all${NC}"
        echo -e "  Restart: ${GREEN}pm2 restart all${NC}"
    else
        echo -e "${BLUE}Commands:${NC}"
        echo -e "  Stop: ${GREEN}./stop_app.sh${NC}"
        echo -e "  Backend logs: ${GREEN}tail -f $LOG_DIR/backend.log${NC}"
        if [ "$FRONTEND_BUILD_MODE" != "build" ]; then
            echo -e "  Frontend logs: ${GREEN}tail -f $LOG_DIR/frontend-$FRONTEND_PORT.log${NC}"
        fi
    fi
    echo ""
    
    # Display tips
    print_status "info" "Tips:"
    echo "  - Frontend changes require rebuild in production mode"
    echo "  - Use FORCE_REBUILD=false to skip rebuild if no changes"
    echo "  - Check logs if services don't respond immediately"
    
    if [ "$FRONTEND_BUILD_MODE" = "build" ]; then
        echo "  - Clear browser cache if you see old content"
    fi
}

# ===================================
# Script Arguments Handling
# ===================================

show_help() {
    echo "Usage: $0 [OPTIONS]"
    echo ""
    echo "Options:"
    echo "  --rebuild, -r     Force rebuild frontend (default in v3.0)"
    echo "  --no-rebuild      Skip frontend rebuild"
    echo "  --production, -p  Start in production mode (build frontend)"
    echo "  --development, -d Start in development mode (default)"
    echo "  --help, -h        Show this help message"
    echo ""
    echo "Environment variables:"
    echo "  FRONTEND_BUILD_MODE  'serve' for dev, 'build' for production"
    echo "  FORCE_REBUILD        Force frontend rebuild (default: true)"
    echo "  USE_PM2              Use PM2 for process management"
    echo "  ENABLE_TTS           Enable TTS service (default: true)"
    echo ""
    echo "Examples:"
    echo "  $0                                    # Start in dev mode"
    echo "  $0 --production                       # Start in production mode"
    echo "  $0 --production --no-rebuild          # Production without rebuild"
    echo "  FRONTEND_BUILD_MODE=build $0          # Production via env var"
    exit 0
}

# Parse arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --rebuild|-r)
            export FORCE_REBUILD=true
            print_status "info" "Force rebuild enabled"
            shift
            ;;
        --no-rebuild)
            export FORCE_REBUILD=false
            print_status "info" "Rebuild disabled"
            shift
            ;;
        --production|-p)
            export FRONTEND_BUILD_MODE=build
            print_status "info" "Production mode enabled"
            shift
            ;;
        --development|-d)
            export FRONTEND_BUILD_MODE=serve
            print_status "info" "Development mode enabled"
            shift
            ;;
        --help|-h)
            show_help
            ;;
        *)
            print_status "error" "Unknown option: $1"
            echo "Use --help for usage information"
            exit 1
            ;;
    esac
done

# Run main function
main