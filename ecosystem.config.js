const config = require('./shared/config');

module.exports = {
  apps: [
    {
      name: 'ai-interview-backend',
      script: './backend/app.js',
      instances: process.env.PM2_INSTANCES || 1,
      exec_mode: process.env.NODE_ENV === 'production' ? 'cluster' : 'fork',
      env: {
        NODE_ENV: 'development',
        PORT: config.server.backend.port,
        MONGO_URI: config.database.uri,
        BACKEND_URL: `${config.api.backend.baseUrl}${config.api.backend.prefix}`,
        // Concurrency settings
        AI_MAX_CONCURRENT: process.env.AI_MAX_CONCURRENT || 5,
        AI_MAX_QUEUE_SIZE: process.env.AI_MAX_QUEUE_SIZE || 100,
        AI_TIMEOUT: process.env.AI_TIMEOUT || 30000,
        AI_RETRY_ATTEMPTS: process.env.AI_RETRY_ATTEMPTS || 3,
        // Redis settings
        REDIS_HOST: process.env.REDIS_HOST || 'localhost',
        REDIS_PORT: process.env.REDIS_PORT || 6379
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: config.server.backend.port,
        HOST: config.server.backend.host,
        MONGO_URI: config.database.uri,
        BACKEND_URL: `${config.api.backend.baseUrl}${config.api.backend.prefix}`,
        // Production optimizations
        instances: 'max',
        exec_mode: 'cluster'
      },
      // Enhanced logging
      log_file: config.files.logs.combined,
      out_file: config.files.logs.out,
      error_file: config.files.logs.error,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      time: true,
      // Performance settings
      max_memory_restart: config.pm2.maxMemoryRestart || '1G',
      restart_delay: config.pm2.restartDelay || 4000,
      max_restarts: config.pm2.maxRestarts || 10,
      min_uptime: config.pm2.minUptime || '10s',
      // Graceful shutdown
      kill_timeout: 5000,
      listen_timeout: 5000,
      wait_ready: true,
      // Health monitoring
      autorestart: true,
      watch: false,
      ignore_watch: ['node_modules', 'logs', '.git'],
      // Advanced features
      instance_var: 'INSTANCE_ID',
      // Startup hooks
      post_update: ['npm install --production'],
      // Error handling
      error_file: './logs/pm2-backend-error.log',
      out_file: './logs/pm2-backend-out.log',
      combine_logs: true
    },
    {
      name: 'ai-interview-frontend',
      script: 'npm',
      args: 'run serve',
      cwd: './frontend',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'development',
        PORT: process.env.FRONTEND_PORT || 8080
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: process.env.FRONTEND_PORT || 8080
      },
      error_file: './logs/pm2-frontend-error.log',
      out_file: './logs/pm2-frontend-out.log',
      log_file: './logs/pm2-frontend-combined.log',
      time: true,
      autorestart: true,
      max_restarts: 5,
      min_uptime: '30s'
    }
  ],
  
  // Deploy configuration (optional)
  deploy: {
    production: {
      user: 'deploy',
      host: 'your-server.com',
      ref: 'origin/master',
      repo: 'git@github.com:your-repo/ai-interview-system.git',
      path: '/var/www/ai-interview',
      'pre-deploy-local': '',
      'post-deploy': 'npm install && pm2 reload ecosystem.config.js --env production',
      'pre-setup': ''
    }
  }
}; 