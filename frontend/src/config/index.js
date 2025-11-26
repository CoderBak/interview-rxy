export default {
  // API Configuration
  api: {
    baseUrl: process.env.VUE_APP_API_URL || '/api',
    timeout: 30000 // 30 seconds
  },

  // UI Configuration
  ui: {
    textTruncationLimit: 100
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

  // Interview Configuration
  interview: {
    maxFollowUps: {
      background: 2,
      regular: 4
    },
    minQuestionsBeforeEnd: 3
  },

  // Summary Configuration
  summary: {
    scoreRange: {
      min: 1,
      max: 10
    }
  }
};