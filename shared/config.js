const path = require('path');

const config = {
  // Server Configuration
  server: {
    backend: {
      port: process.env.BACKEND_PORT || 3000,
      host: process.env.BACKEND_HOST || '0.0.0.0',
      env: process.env.NODE_ENV || 'production'
    },
    frontend: {
      port: process.env.FRONTEND_PORT || 5000,
      host: process.env.FRONTEND_HOST || 'localhost'
    }
  },

  // Database Configuration
  database: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/interview_db',
    options: {
      useNewUrlParser: true,
      useUnifiedTopology: true
    }
  },

  // API Configuration
  api: {
    backend: {
      baseUrl: process.env.BACKEND_URL || `http://localhost:${process.env.BACKEND_PORT || 3000}`,
      prefix: '/api',
      timeout: 30000 // 30 seconds
    },
    ai: {
      apiKey: process.env.AI_API_KEY,
      apiUrl: process.env.AI_API_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: process.env.AI_MODEL || 'qwen-plus',
      timeout: process.env.AI_TIMEOUT || 30000
    }
  },

  // Session Configuration
  session: {
    secret: process.env.SESSION_SECRET || 'your-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      httpOnly: true,
      maxAge: 86400000 // 24 hours
    }
  },

  // CORS Configuration
  cors: {
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : [
      'http://localhost:5000',
      'https://localhost:5000',
      'http://localhost:3000'
    ],
    credentials: true,
    optionsSuccessStatus: 200
  },

  // Rate Limiting
  rateLimit: {
    windowMs: 900000, // 15 minutes
    max: 100 // requests per window
  },

  // File Configuration
  files: {
    upload: {
      maxSize: 10485760, // 10MB
      allowedTypes: ['application/json', 'text/plain']
    },
    logs: {
      backend: path.join(__dirname, '../logs/backend.log'),
      frontend: path.join(__dirname, '../logs/frontend.log'),
      combined: path.join(__dirname, '../logs/combined.log'),
      out: path.join(__dirname, '../logs/out.log'),
      error: path.join(__dirname, '../logs/error.log')
    }
  },

  // Cache Configuration
  cache: {
    ttl: 900, // 15 minutes
    checkPeriod: 600 // 10 minutes
  },

  // Process Management (PM2)
  pm2: {
    maxMemoryRestart: '1G',
    restartDelay: 4000,
    maxRestarts: 10,
    minUptime: '10s'
  },

  // UI Configuration
  ui: {
    textTruncationLimit: 100
  },

  // Interview Configuration
  interview: {
    maxFollowUps: {
      background: 2,
      regular: 4
    },
    minQuestionsBeforeEnd: 3,
    autoEndAfterAllQuestions: true
  },

  // AI Model Parameters
  ai: {
    defaultParams: {
      temperature: 0.8,
      top_p: 0.9,
      repetition_penalty: 1.02,
      max_tokens: 2000
    },
    taskParams: {
      evaluation: {
        temperature: 0.6,
        top_p: 0.9,
        repetition_penalty: 1.02,
        max_tokens: 512
      },
      summary: {
        temperature: 0.7,
        top_p: 0.9,
        repetition_penalty: 1.0,
        max_tokens: 1024
      },
      question: {
        temperature: 0.8,
        top_p: 0.9,
        repetition_penalty: 1.02,
        max_tokens: 300
      },
      transition: {
        temperature: 0.7,
        top_p: 0.9,
        repetition_penalty: 1.02,
        max_tokens: 200
      }
    }
  },

  // Summary Configuration
  summary: {
    generateOnEnd: true,
    includeScores: true,
    scoreRange: {
      min: 1,
      max: 10
    }
  },

  // Speech Service Configuration
  speech: {
    delays: {
      macOSEdge: 500,
      retryBase: {
        macOSEdge: 800,
        default: 300
      },
      permissionCheck: 1000,
      macOSEdgeStart: 200
    }
  },

  // Logging Configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: 'combined'
  },

  // Environment-specific overrides
  development: {
    server: {
      backend: {
        port: 3000
      }
    },
    api: {
      ai: {
        timeout: 60000 // Longer timeout for development
      }
    },
    logging: {
      level: 'debug'
    }
  }
};

// Apply environment-specific overrides
if (process.env.NODE_ENV === 'development' && config.development) {
  Object.assign(config, config.development);
}

// Export for CommonJS (Node.js)
module.exports = config;