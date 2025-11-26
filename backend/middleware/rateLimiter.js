const rateLimit = require('express-rate-limit');
const RedisStore = require('rate-limit-redis');
const cacheService = require('../services/cacheService');
const config = require('../config');

/**
 * Create rate limiter with Redis store
 * Falls back to memory store if Redis is not available
 */
const createRateLimiter = (options = {}) => {
  const defaultOptions = {
    windowMs: config.rateLimit?.windowMs || 15 * 60 * 1000, // 15 minutes
    max: config.rateLimit?.max || 100, // Limit each IP to 100 requests per windowMs
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
    handler: (req, res) => {
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'You have exceeded the rate limit. Please try again later.',
        retryAfter: Math.round(options.windowMs / 1000) // seconds
      });
    }
  };

  const limiterOptions = { ...defaultOptions, ...options };

  // Try to use Redis store if available
  if (cacheService.isConnected && cacheService.redis) {
    limiterOptions.store = new RedisStore({
      client: cacheService.redis,
      prefix: 'rl:', // Rate limit prefix
    });
    console.log('Rate limiter using Redis store');
  } else {
    console.log('Rate limiter using memory store (Redis not available)');
  }

  return rateLimit(limiterOptions);
};

/**
 * Rate limiters for different endpoints
 */

// General API rate limiter
exports.generalLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100
});

// Strict limiter for interview creation
exports.interviewCreateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // Max 10 interviews per hour per IP
  message: 'Too many interviews created. Please wait before creating another.',
  skipSuccessfulRequests: false
});

// Limiter for AI-intensive operations
exports.aiOperationLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 30, // Max 30 AI operations per 5 minutes
  message: 'Too many AI requests. Please slow down to ensure quality responses.',
  skipFailedRequests: true
});

// Limiter for summary generation
exports.summaryLimiter = createRateLimiter({
  windowMs: 30 * 60 * 1000, // 30 minutes
  max: 20, // Max 20 summaries per 30 minutes
  message: 'Too many summary requests. Please wait before generating another.'
});

// Per-user rate limiter (requires user identification)
exports.createUserLimiter = (userId) => {
  return createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 200, // Higher limit for authenticated users
    keyGenerator: () => `user:${userId}`, // Use user ID instead of IP
    skipSuccessfulRequests: false
  });
};

/**
 * Dynamic rate limiter based on system load
 */
exports.dynamicLimiter = async (req, res, next) => {
  try {
    // Get current system metrics
    const queueStatus = require('../services/aiQueueService').getStatus();
    const queueMetrics = require('../services/aiQueueService').getMetrics();
    
    // Adjust rate limit based on queue length and active requests
    let maxRequests = 100;
    
    if (queueStatus.queueLength > 50) {
      maxRequests = 50; // Reduce limit when queue is getting full
    } else if (queueStatus.queueLength > 80) {
      maxRequests = 20; // Severely limit when queue is almost full
    }
    
    if (queueMetrics.successRate && parseFloat(queueMetrics.successRate) < 90) {
      maxRequests = Math.floor(maxRequests * 0.8); // Reduce by 20% if success rate is low
    }
    
    const limiter = createRateLimiter({
      windowMs: 15 * 60 * 1000,
      max: maxRequests,
      message: 'System is under heavy load. Please try again later.'
    });
    
    return limiter(req, res, next);
  } catch (error) {
    console.error('Dynamic limiter error:', error);
    // Fall back to general limiter
    return exports.generalLimiter(req, res, next);
  }
};

/**
 * IP-based rate limiter with different tiers
 */
exports.tieredLimiter = (req, res, next) => {
  // Check if IP is in whitelist (e.g., internal services)
  const whitelist = process.env.RATE_LIMIT_WHITELIST?.split(',') || [];
  if (whitelist.includes(req.ip)) {
    return next();
  }
  
  // Check if IP is in blacklist
  const blacklist = process.env.RATE_LIMIT_BLACKLIST?.split(',') || [];
  if (blacklist.includes(req.ip)) {
    return res.status(429).json({
      error: 'Forbidden',
      message: 'Your IP has been blocked due to abuse.'
    });
  }
  
  // Apply general rate limiting
  return exports.generalLimiter(req, res, next);
};

/**
 * Cost-based rate limiter for expensive operations
 */
class CostBasedLimiter {
  constructor(maxCost = 1000, windowMs = 60000) {
    this.maxCost = maxCost;
    this.windowMs = windowMs;
    this.costs = new Map();
  }

  async checkLimit(key, cost) {
    const now = Date.now();
    const userCosts = this.costs.get(key) || [];
    
    // Remove expired entries
    const validCosts = userCosts.filter(entry => now - entry.time < this.windowMs);
    
    // Calculate total cost
    const totalCost = validCosts.reduce((sum, entry) => sum + entry.cost, 0);
    
    if (totalCost + cost > this.maxCost) {
      return {
        allowed: false,
        remaining: Math.max(0, this.maxCost - totalCost),
        resetTime: Math.min(...validCosts.map(e => e.time)) + this.windowMs
      };
    }
    
    // Add new cost entry
    validCosts.push({ time: now, cost });
    this.costs.set(key, validCosts);
    
    return {
      allowed: true,
      remaining: this.maxCost - (totalCost + cost),
      resetTime: now + this.windowMs
    };
  }
}

// Export cost-based limiter for AI operations
exports.aiCostLimiter = new CostBasedLimiter(1000, 60 * 60 * 1000); // 1000 cost units per hour

/**
 * Middleware to apply cost-based limiting
 */
exports.costLimitMiddleware = (costFunction) => {
  return async (req, res, next) => {
    const cost = typeof costFunction === 'function' ? costFunction(req) : costFunction;
    const key = req.user?.id || req.ip;
    
    const result = await exports.aiCostLimiter.checkLimit(key, cost);
    
    if (!result.allowed) {
      res.set({
        'X-RateLimit-Cost-Limit': exports.aiCostLimiter.maxCost,
        'X-RateLimit-Cost-Remaining': result.remaining,
        'X-RateLimit-Cost-Reset': new Date(result.resetTime).toISOString()
      });
      
      return res.status(429).json({
        error: 'Cost limit exceeded',
        message: 'You have exceeded your AI operation quota. Please wait before trying again.',
        remaining: result.remaining,
        resetTime: result.resetTime
      });
    }
    
    res.set({
      'X-RateLimit-Cost-Limit': exports.aiCostLimiter.maxCost,
      'X-RateLimit-Cost-Remaining': result.remaining
    });
    
    next();
  };
};