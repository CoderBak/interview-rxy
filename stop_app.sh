#!/bin/bash

# AI Interview System Stop Script
# Version 3.0 - Enhanced with better cleanup and TTS awareness

set -e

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

# Configuration
PID_DIR="./pids"
LOG_DIR=${LOG_DIR:-"./logs"}
BACKEND_PORT=${PORT:-3000}
FRONTEND_PORT=${FRONTEND_PORT:-5002}  # Updated to actual Vue port
REDIS_HOST=${REDIS_HOST:-"localhost"}
REDIS_PORT=${REDIS_PORT:-6379}
GRACEFUL_TIMEOUT=10
FORCE_KILL_TIMEOUT=5

# TTS Service configuration
ENABLE_TTS=${ENABLE_TTS:-true}
TTS_SERVICE_URL=${TTS_SERVICE_URL:-"http://localhost:8001"}

# PM2 configuration
USE_PM2=${USE_PM2:-false}

echo "========================================="
echo "   AI Interview System Stop Script       "
echo "   Version 3.0 - Clean Shutdown          "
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

get_process_name() {
    local pid=$1
    if [ -z "$pid" ]; then
        echo "unknown"
        return
    fi
    
    if command_exists ps; then
        ps -p $pid -o comm= 2>/dev/null || echo "unknown"
    else
        echo "PID:$pid"
    fi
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

check_redis() {
    if command_exists redis-cli; then
        redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping >/dev/null 2>&1
    else
        return 1
    fi
}

# ===================================
# Process Management Functions
# ===================================

stop_process_gracefully() {
    local name=$1
    local pid=$2
    local timeout=${3:-$GRACEFUL_TIMEOUT}
    
    if ! ps -p $pid > /dev/null 2>&1; then
        return 1
    fi
    
    # Send SIGTERM for graceful shutdown
    kill -TERM $pid 2>/dev/null || return 1
    
    # Wait for process to exit
    local count=0
    while [ $count -lt $timeout ]; do
        if ! ps -p $pid > /dev/null 2>&1; then
            return 0
        fi
        sleep 1
        ((count++))
    done
    
    return 1
}

stop_process() {
    local name=$1
    local pid_file=$2
    local stopped=false
    
    if [ -f "$pid_file" ]; then
        local pid=$(cat "$pid_file")
        local process_name=$(get_process_name $pid)
        
        if ps -p $pid > /dev/null 2>&1; then
            print_status "info" "Stopping $name (PID: $pid, Process: $process_name)..."
            
            # Try graceful shutdown first
            if stop_process_gracefully "$name" "$pid"; then
                print_status "success" "$name stopped gracefully"
                stopped=true
            else
                # Force kill if graceful shutdown failed
                print_status "warning" "$name did not stop gracefully, forcing shutdown..."
                kill -9 $pid 2>/dev/null || true
                
                # Wait a bit and check
                sleep 1
                if ! ps -p $pid > /dev/null 2>&1; then
                    print_status "success" "$name was forcefully terminated"
                    stopped=true
                else
                    print_status "error" "Failed to stop $name (PID: $pid)"
                fi
            fi
        else
            print_status "warning" "$name process (PID: $pid) not found"
        fi
        
        # Remove PID file
        rm -f "$pid_file"
    else
        print_status "warning" "No PID file found for $name"
    fi
    
    return $([ "$stopped" = true ] && echo 0 || echo 1)
}

kill_by_pattern() {
    local pattern=$1
    local name=$2
    local pids=$(ps aux | grep "$pattern" | grep -v grep | awk '{print $2}')
    
    if [ ! -z "$pids" ]; then
        print_status "warning" "Found $name processes: $(echo $pids | tr '\n' ' ')"
        for pid in $pids; do
            local process_name=$(get_process_name $pid)
            print_status "info" "Stopping process $pid ($process_name)..."
            
            if stop_process_gracefully "$process_name" "$pid" 5; then
                print_status "success" "Process $pid stopped gracefully"
            else
                kill -9 $pid 2>/dev/null || true
                print_status "success" "Process $pid forcefully terminated"
            fi
        done
        return 0
    fi
    return 1
}

# ===================================
# PM2 Management
# ===================================

stop_pm2_processes() {
    print_status "step" "Stopping PM2 processes..."
    
    if ! command_exists pm2; then
        print_status "warning" "PM2 not found"
        return 1
    fi
    
    # Check if PM2 daemon is running
    if ! pm2 list >/dev/null 2>&1; then
        print_status "info" "PM2 daemon not running"
        return 0
    fi
    
    # Stop all PM2 processes
    print_status "info" "Stopping all PM2 processes..."
    pm2 stop all >/dev/null 2>&1 || true
    
    # Delete all PM2 processes
    print_status "info" "Deleting all PM2 processes..."
    pm2 delete all >/dev/null 2>&1 || true
    
    # Kill PM2 daemon
    print_status "info" "Killing PM2 daemon..."
    pm2 kill >/dev/null 2>&1 || true
    
    print_status "success" "PM2 processes stopped"
    return 0
}

# ===================================
# Port Cleanup
# ===================================

cleanup_ports() {
    print_status "step" "Checking for processes on application ports..."
    
    local cleaned=0
    
    # Check backend port
    if check_port $BACKEND_PORT; then
        local pid=$(lsof -t -i:$BACKEND_PORT 2>/dev/null || echo "")
        if [ ! -z "$pid" ]; then
            local process_name=$(get_process_name $pid)
            print_status "warning" "Port $BACKEND_PORT (Backend) still in use by process $pid ($process_name)"
            print_status "info" "Auto-killing process on port $BACKEND_PORT..."
            kill -9 $pid 2>/dev/null || true
            sleep 1
            if ! check_port $BACKEND_PORT; then
                print_status "success" "Port $BACKEND_PORT is now free"
                ((cleaned++))
            fi
        fi
    else
        print_status "info" "Port $BACKEND_PORT (Backend) is free"
    fi
    
    # Check frontend port
    if check_port $FRONTEND_PORT; then
        local pid=$(lsof -t -i:$FRONTEND_PORT 2>/dev/null || echo "")
        if [ ! -z "$pid" ]; then
            local process_name=$(get_process_name $pid)
            print_status "warning" "Port $FRONTEND_PORT (Frontend) still in use by process $pid ($process_name)"
            print_status "info" "Auto-killing process on port $FRONTEND_PORT..."
            kill -9 $pid 2>/dev/null || true
            sleep 1
            if ! check_port $FRONTEND_PORT; then
                print_status "success" "Port $FRONTEND_PORT is now free"
                ((cleaned++))
            fi
        fi
    else
        print_status "info" "Port $FRONTEND_PORT (Frontend) is free"
    fi
    
    return $cleaned
}

# ===================================
# Log Management
# ===================================

save_logs() {
    if [ -d "$LOG_DIR" ] && [ "$(ls -A $LOG_DIR 2>/dev/null)" ]; then
        print_status "info" "Logs preserved in $LOG_DIR/"
        
        # Show last few lines of backend log
        if [ -f "$LOG_DIR/backend.log" ]; then
            echo ""
            print_status "info" "Last backend log entries:"
            tail -5 "$LOG_DIR/backend.log" 2>/dev/null | sed 's/^/  /' || true
            
            # Check for TTS activity
            local tts_logs=$(grep -i "TTS\|Higgs-Audio" "$LOG_DIR/backend.log" | tail -3 2>/dev/null)
            if [ ! -z "$tts_logs" ]; then
                echo ""
                print_status "tts" "Recent TTS activity:"
                echo "$tts_logs" | sed 's/^/  /'
            fi
        fi
        
        # Check for frontend logs
        local frontend_log=$(ls -t "$LOG_DIR"/frontend*.log 2>/dev/null | head -1)
        if [ -f "$frontend_log" ]; then
            echo ""
            print_status "info" "Last frontend log entries:"
            tail -5 "$frontend_log" 2>/dev/null | sed 's/^/  /' || true
        fi
        
        # Show AI queue status if available
        if [ -f "$LOG_DIR/backend.log" ]; then
            local queue_status=$(grep -i "AI Queue\|queue" "$LOG_DIR/backend.log" | tail -3 2>/dev/null)
            if [ ! -z "$queue_status" ]; then
                echo ""
                print_status "info" "Recent AI Queue activity:"
                echo "$queue_status" | sed 's/^/  /'
            fi
        fi
    fi
}

# ===================================
# Cleanup Functions
# ===================================

cleanup_temp_files() {
    print_status "step" "Cleaning up temporary files..."
    
    # Clean up PID directory if empty
    if [ -d "$PID_DIR" ] && [ -z "$(ls -A $PID_DIR 2>/dev/null)" ]; then
        rmdir "$PID_DIR"
        print_status "info" "Removed empty PID directory"
    fi
    
    # Clean up any npm/yarn lock files that might cause issues
    rm -f backend/.npm.lock frontend/.npm.lock 2>/dev/null || true
    
    # Clean up any temporary build files
    rm -rf frontend/dist/.temp 2>/dev/null || true
    
    # Clean up old audio cache files (older than 7 days)
    if [ -d "audio-cache" ]; then
        find audio-cache -type f -mtime +7 -delete 2>/dev/null || true
        print_status "info" "Cleaned old audio cache files"
    fi
    
    print_status "success" "Temporary files cleaned up"
}

check_tts_status() {
    print_status "step" "Checking TTS Service status..."
    
    if [ "$ENABLE_TTS" != "true" ]; then
        print_status "info" "TTS service is disabled"
        return 0
    fi
    
    # Check if TTS service is still running
    if curl -s -f -H "Authorization: Bearer $TTS_API_KEY" "$TTS_SERVICE_URL/health" >/dev/null 2>&1; then
        print_status "tts" "Higgs-Audio TTS service is still running at $TTS_SERVICE_URL"
        print_status "info" "Note: TTS service runs on GPU server and is not managed by this script"
        print_status "info" "To stop TTS service, SSH to GPU server and stop higgs_tts_server.py"
    else
        print_status "info" "TTS service is not accessible"
    fi
}

check_nginx_status() {
    if command_exists nginx && check_port 5000; then
        print_status "info" "Nginx is still running on port 5000 (HTTPS)"
        print_status "info" "To stop Nginx: sudo systemctl stop nginx"
    fi
}

stop_nginx_if_production() {
    print_status "step" "Checking production mode services..."
    
    # Check if we're in production mode by looking for built dist folder
    if [ -d "frontend/dist" ]; then
        print_status "info" "Production build detected"
        
        # Check if nginx is serving our app
        if command_exists nginx && check_port 5000; then
            print_status "warning" "Nginx is serving production build on port 5000"
            
            # Check if we should stop nginx
            if [ "${STOP_NGINX:-false}" = "true" ]; then
                print_status "info" "Stopping Nginx..."
                if command_exists systemctl; then
                    sudo systemctl stop nginx 2>/dev/null || {
                        print_status "warning" "Could not stop nginx with systemctl, trying direct kill"
                        sudo nginx -s stop 2>/dev/null || true
                    }
                else
                    sudo nginx -s stop 2>/dev/null || true
                fi
                sleep 1
                if ! check_port 5000; then
                    print_status "success" "Nginx stopped successfully"
                else
                    print_status "error" "Failed to stop Nginx"
                fi
            else
                print_status "info" "Nginx will continue running (use --stop-nginx to stop it)"
            fi
        fi
        
        # Also check for any serve processes serving the dist folder
        local serve_pids=$(ps aux | grep -E "serve.*dist|http-server.*dist|node.*static.*dist" | grep -v grep | awk '{print $2}')
        if [ ! -z "$serve_pids" ]; then
            print_status "warning" "Found static file servers serving dist: $serve_pids"
            for pid in $serve_pids; do
                kill -9 $pid 2>/dev/null || true
            done
            print_status "success" "Stopped static file servers"
        fi
    fi
}

# ===================================
# Main Execution
# ===================================

main() {
    local exit_code=0
    
    # Check if using PM2
    if [ "$USE_PM2" = "true" ]; then
        stop_pm2_processes || exit_code=1
    else
        # Stop services using PID files
        print_status "step" "Stopping services..."
        
        stop_process "Backend server" "$PID_DIR/backend.pid" || exit_code=1
        stop_process "Frontend server" "$PID_DIR/frontend.pid" || exit_code=1
        
        # Additional cleanup - kill any remaining processes
        print_status "step" "Checking for remaining processes..."
        
        local found_processes=false
        
        # Backend processes - check both possible paths
        if kill_by_pattern "node.*backend/app.js" "backend"; then
            found_processes=true
        fi
        if kill_by_pattern "node.*shx/2/backend/app.js" "backend"; then
            found_processes=true
        fi
        
        # Frontend processes (development)
        if kill_by_pattern "vue-cli-service serve" "frontend dev server"; then
            found_processes=true
        fi
        
        # Webpack dev server processes
        if kill_by_pattern "webpack-dev-server" "webpack dev server"; then
            found_processes=true
        fi
        
        # Frontend processes (production - static servers)
        if kill_by_pattern "serve.*dist" "static file server"; then
            found_processes=true
        fi
        if kill_by_pattern "http-server.*dist" "http-server"; then
            found_processes=true
        fi
        if kill_by_pattern "node.*static.*dist" "node static server"; then
            found_processes=true
        fi
        
        if [ "$found_processes" = false ]; then
            print_status "info" "No remaining processes found"
        fi
    fi
    
    # Clean up ports
    cleanup_ports
    
    # Check TTS status
    check_tts_status
    
    # Handle production mode services
    stop_nginx_if_production
    
    # Check Nginx status
    check_nginx_status
    
    # Save logs information
    save_logs
    
    # Clean up temporary files
    cleanup_temp_files
    
    # Final status
    echo ""
    echo "========================================="
    if [ $exit_code -eq 0 ]; then
        print_status "success" "AI Interview System stopped successfully"
    else
        print_status "warning" "AI Interview System stopped with warnings"
    fi
    echo "========================================="
    echo ""
    
    # Show status of remaining services
    echo -e "${BLUE}Service Status:${NC}"
    
    # MongoDB status
    if check_port 27017; then
        echo -e "  MongoDB: ${YELLOW}Still running${NC}"
        echo "    To stop: sudo systemctl stop mongod"
    else
        echo -e "  MongoDB: ${GREEN}Stopped${NC}"
    fi
    
    # Redis status
    if check_redis; then
        echo -e "  Redis: ${YELLOW}Still running${NC}"
        echo "    To stop: sudo systemctl stop redis"
    else
        echo -e "  Redis: ${GREEN}Stopped${NC}"
    fi
    
    # Nginx status
    if check_port 5000; then
        echo -e "  Nginx: ${YELLOW}Still running${NC}"
        echo "    To stop: sudo systemctl stop nginx"
    else
        echo -e "  Nginx: ${GREEN}Stopped${NC}"
    fi
    
    # TTS status
    if [ "$ENABLE_TTS" = "true" ] && curl -s -f -H "Authorization: Bearer $TTS_API_KEY" "$TTS_SERVICE_URL/health" >/dev/null 2>&1; then
        echo -e "  TTS: ${YELLOW}Still running (GPU server)${NC}"
        echo "    Note: Managed separately on GPU server"
    else
        echo -e "  TTS: ${GREEN}Not accessible${NC}"
    fi
    echo ""
    
    # Show useful commands
    echo -e "${BLUE}Useful commands:${NC}"
    echo -e "  View backend logs: ${GREEN}cat $LOG_DIR/backend.log${NC}"
    echo -e "  View frontend logs: ${GREEN}cat $LOG_DIR/frontend-*.log${NC}"
    echo -e "  Start again (dev): ${GREEN}./start_app.sh${NC}"
    echo -e "  Start in production: ${GREEN}./start_app.sh --production${NC}"
    echo -e "  Start without rebuild: ${GREEN}./start_app.sh --no-rebuild${NC}"
    
    if [ "$USE_PM2" = "true" ]; then
        echo -e "  Check PM2 status: ${GREEN}pm2 status${NC}"
    fi
    
    return $exit_code
}

# ===================================
# Script Arguments Handling
# ===================================

show_help() {
    echo "Usage: $0 [OPTIONS]"
    echo ""
    echo "Options:"
    echo "  --force, -f       Force stop all processes without graceful shutdown"
    echo "  --clean           Also clean logs and cache files"
    echo "  --stop-nginx      Also stop Nginx server (production mode)"
    echo "  --production      Stop production mode services"
    echo "  --help, -h        Show this help message"
    echo ""
    echo "Environment variables:"
    echo "  USE_PM2           Use PM2 for process management"
    echo "  LOG_DIR           Directory for log files (default: ./logs)"
    echo "  STOP_NGINX        Stop Nginx server when true"
    echo ""
    echo "Examples:"
    echo "  $0                # Normal graceful shutdown (dev mode)"
    echo "  $0 --production   # Stop production services including Nginx"
    echo "  $0 --stop-nginx   # Stop services and also stop Nginx"
    echo "  $0 --force        # Force kill all processes"
    echo "  $0 --clean        # Stop and clean up logs/cache"
    echo ""
    echo "Note: Production mode serves frontend via Nginx on port 5000"
    echo "      Development mode uses vue-cli-service on port 5002"
    exit 0
}

# Handle script arguments
SKIP_MAIN=false

# Parse multiple arguments
for arg in "$@"; do
    case "$arg" in
        --stop-nginx)
            export STOP_NGINX=true
            print_status "info" "Will stop Nginx if running"
            ;;
        --production)
            # Don't automatically stop nginx in production mode
            # User must explicitly use --stop-nginx if they want to stop it
            export FRONTEND_BUILD_MODE=build
            print_status "info" "Production mode: will NOT stop Nginx (use --stop-nginx to stop it)"
            ;;
    esac
done

# Handle main command
case "${1:-}" in
    --stop-nginx|--production)
        # These are handled above, just run main
        main "$@"
        ;;
    --force|-f)
        print_status "warning" "Force stopping all processes..."
        
        # Kill all Node.js processes related to our app
        pkill -f "node.*backend/app.js" 2>/dev/null || true
        pkill -f "node.*shx/2/backend" 2>/dev/null || true
        pkill -f "vue-cli-service" 2>/dev/null || true
        pkill -f "webpack-dev-server" 2>/dev/null || true
        
        # Clean up PID files
        rm -rf "$PID_DIR"
        
        # Kill processes on our ports
        for port in $BACKEND_PORT $FRONTEND_PORT; do
            local pid=$(lsof -t -i:$port 2>/dev/null)
            if [ ! -z "$pid" ]; then
                kill -9 $pid 2>/dev/null || true
            fi
        done
        
        print_status "success" "All processes force stopped"
        exit 0
        ;;
    --clean)
        # Run normal stop first
        main
        
        # Additional cleanup
        print_status "step" "Performing deep cleanup..."
        
        # Clean logs older than 7 days
        if [ -d "$LOG_DIR" ]; then
            find "$LOG_DIR" -type f -mtime +7 -delete 2>/dev/null || true
            print_status "info" "Cleaned old log files"
        fi
        
        # Clean all audio cache
        if [ -d "audio-cache" ]; then
            rm -rf audio-cache/*
            print_status "info" "Cleaned all audio cache"
        fi
        
        # Clean backup directories older than 30 days
        if [ -d "backups" ]; then
            find backups -type d -name "logs_*" -mtime +30 -exec rm -rf {} + 2>/dev/null || true
            print_status "info" "Cleaned old backup directories"
        fi
        
        print_status "success" "Deep cleanup completed"
        exit 0
        ;;
    --help|-h)
        show_help
        ;;
    "")
        # No arguments, run main
        main "$@"
        ;;
    *)
        print_status "error" "Unknown option: $1"
        echo "Use --help for usage information"
        exit 1
        ;;
esac