const { config: yamlConfig } = require('./configLoader');
const path = require('path');
const sharedConfig = require('../../shared/config');

// Load environment variables (for backward compatibility)
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const config = {
  // Environment
  env: process.env.NODE_ENV || yamlConfig.server.env || 'development',
  isDevelopment: (process.env.NODE_ENV || yamlConfig.server.env) === 'development',
  isProduction: (process.env.NODE_ENV || yamlConfig.server.env) === 'production',

  // Server
  server: {
    port: parseInt(process.env.PORT, 10) || yamlConfig.server.port || sharedConfig.server.backend.port,
    host: process.env.HOST || yamlConfig.server.host || sharedConfig.server.backend.host
  },

  // Database
  database: {
    uri: process.env.MONGODB_URI || yamlConfig.database.uri || sharedConfig.database.uri,
    options: yamlConfig.database.options || sharedConfig.database.options
  },

  // AI Service
  ai: {
    apiKey: process.env.AI_API_KEY || yamlConfig.ai.apiKey || sharedConfig.api.ai.apiKey,
    apiUrl: process.env.AI_API_URL || yamlConfig.ai.apiUrl || sharedConfig.api.ai.apiUrl,
    model: process.env.AI_MODEL || yamlConfig.ai.model || sharedConfig.api.ai.model,
    maxTokens: parseInt(process.env.AI_MAX_TOKENS, 10) || yamlConfig.ai.defaultParams.max_tokens || sharedConfig.ai.defaultParams.max_tokens,
    temperature: parseFloat(process.env.AI_TEMPERATURE) || yamlConfig.ai.defaultParams.temperature || sharedConfig.ai.defaultParams.temperature,
    timeout: parseInt(process.env.AI_TIMEOUT, 10) || yamlConfig.ai.timeout || sharedConfig.api.ai.timeout,
    // Add task-specific parameters from YAML or shared config
    taskParams: yamlConfig.ai.taskParams || sharedConfig.ai.taskParams
  },

  // Interview configuration from YAML or shared config
  interview: yamlConfig.interview || sharedConfig.interview,

  // Summary configuration from YAML or shared config
  summary: yamlConfig.summary || sharedConfig.summary,

  // CORS
  cors: {
    origins: process.env.ALLOWED_ORIGINS ? 
      process.env.ALLOWED_ORIGINS.split(',') : 
      yamlConfig.cors.origin || sharedConfig.cors.origin,
    credentials: yamlConfig.cors.credentials || sharedConfig.cors.credentials
  },

  // Session
  session: {
    secret: process.env.SESSION_SECRET || yamlConfig.session.secret || sharedConfig.session.secret,
    resave: yamlConfig.session.resave !== undefined ? yamlConfig.session.resave : sharedConfig.session.resave,
    saveUninitialized: yamlConfig.session.saveUninitialized !== undefined ? yamlConfig.session.saveUninitialized : sharedConfig.session.saveUninitialized,
    cookie: yamlConfig.session.cookie || sharedConfig.session.cookie
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || yamlConfig.logging.level,
    dir: process.env.LOG_DIR || './logs',
    files: yamlConfig.logging.files
  },

  // Additional configurations from YAML or shared config
  rateLimit: yamlConfig.rateLimit || sharedConfig.rateLimit,
  upload: yamlConfig.upload || sharedConfig.files.upload,
  cache: yamlConfig.cache || sharedConfig.cache,
  
  // TTS configuration from YAML
  tts: yamlConfig.tts || {}
};

// Validate required configuration
const validateConfig = () => {
  const required = [
    { key: 'ai.apiKey', value: config.ai.apiKey, name: 'AI_API_KEY' }
  ];

  const missing = required.filter(item => !item.value);
  
  if (missing.length > 0) {
    const missingKeys = missing.map(item => item.name).join(', ');
    throw new Error(`Missing required environment variables: ${missingKeys}`);
  }
};

// Only validate in production
if (config.isProduction) {
  validateConfig();
}

module.exports = config;