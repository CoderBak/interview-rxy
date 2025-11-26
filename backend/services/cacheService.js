const Redis = require('ioredis');
const config = require('../config');

/**
 * Redis Cache Service
 * Provides caching functionality for AI responses and session data
 */
class CacheService {
  constructor() {
    this.redis = null;
    this.isConnected = false;
    this.defaultTTL = config.cache?.ttl || 900; // 15 minutes default
  }

  /**
   * Initialize Redis connection
   */
  async connect() {
    try {
      this.redis = new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: process.env.REDIS_PORT || 6379,
        password: process.env.REDIS_PASSWORD,
        db: process.env.REDIS_DB || 0,
        retryStrategy: (times) => {
          const delay = Math.min(times * 50, 2000);
          return delay;
        },
        maxRetriesPerRequest: 3,
        enableOfflineQueue: false,
        lazyConnect: true
      });

      // Handle connection events
      this.redis.on('connect', () => {
        console.log('Redis connected successfully');
        this.isConnected = true;
      });

      this.redis.on('error', (err) => {
        console.error('Redis connection error:', err);
        this.isConnected = false;
      });

      this.redis.on('close', () => {
        console.log('Redis connection closed');
        this.isConnected = false;
      });

      // Connect to Redis
      await this.redis.connect();
      
      // Test connection
      await this.redis.ping();
      
      return true;
    } catch (error) {
      console.error('Failed to connect to Redis:', error.message);
      console.log('Cache service will operate in degraded mode (no caching)');
      this.isConnected = false;
      return false;
    }
  }

  /**
   * Get value from cache
   * @param {string} key - Cache key
   * @returns {Promise<any>} - Cached value or null
   */
  async get(key) {
    if (!this.isConnected) return null;
    
    try {
      const value = await this.redis.get(key);
      if (value) {
        return JSON.parse(value);
      }
      return null;
    } catch (error) {
      console.error('Cache get error:', error);
      return null;
    }
  }

  /**
   * Set value in cache
   * @param {string} key - Cache key
   * @param {any} value - Value to cache
   * @param {number} ttl - Time to live in seconds
   * @returns {Promise<boolean>} - Success status
   */
  async set(key, value, ttl = null) {
    if (!this.isConnected) return false;
    
    try {
      const serialized = JSON.stringify(value);
      const expiry = ttl || this.defaultTTL;
      
      await this.redis.setex(key, expiry, serialized);
      return true;
    } catch (error) {
      console.error('Cache set error:', error);
      return false;
    }
  }

  /**
   * Delete value from cache
   * @param {string} key - Cache key
   * @returns {Promise<boolean>} - Success status
   */
  async delete(key) {
    if (!this.isConnected) return false;
    
    try {
      await this.redis.del(key);
      return true;
    } catch (error) {
      console.error('Cache delete error:', error);
      return false;
    }
  }

  /**
   * Delete multiple keys by pattern
   * @param {string} pattern - Key pattern (e.g., "interview:*")
   * @returns {Promise<number>} - Number of deleted keys
   */
  async deleteByPattern(pattern) {
    if (!this.isConnected) return 0;
    
    try {
      const keys = await this.redis.keys(pattern);
      if (keys.length > 0) {
        return await this.redis.del(...keys);
      }
      return 0;
    } catch (error) {
      console.error('Cache delete by pattern error:', error);
      return 0;
    }
  }

  /**
   * Check if key exists
   * @param {string} key - Cache key
   * @returns {Promise<boolean>} - Existence status
   */
  async exists(key) {
    if (!this.isConnected) return false;
    
    try {
      return await this.redis.exists(key) === 1;
    } catch (error) {
      console.error('Cache exists error:', error);
      return false;
    }
  }

  /**
   * Get remaining TTL for a key
   * @param {string} key - Cache key
   * @returns {Promise<number>} - TTL in seconds, -1 if no TTL, -2 if not exists
   */
  async ttl(key) {
    if (!this.isConnected) return -2;
    
    try {
      return await this.redis.ttl(key);
    } catch (error) {
      console.error('Cache TTL error:', error);
      return -2;
    }
  }

  /**
   * Cache AI response with a unique key
   * @param {string} promptType - Type of prompt
   * @param {object} params - Parameters used for the prompt
   * @param {any} response - AI response to cache
   * @param {number} ttl - Custom TTL
   * @returns {Promise<boolean>} - Success status
   */
  async cacheAIResponse(promptType, params, response, ttl = 1800) {
    const key = this.generateAICacheKey(promptType, params);
    return await this.set(key, response, ttl);
  }

  /**
   * Get cached AI response
   * @param {string} promptType - Type of prompt
   * @param {object} params - Parameters used for the prompt
   * @returns {Promise<any>} - Cached response or null
   */
  async getCachedAIResponse(promptType, params) {
    const key = this.generateAICacheKey(promptType, params);
    return await this.get(key);
  }

  /**
   * Generate cache key for AI responses
   * @param {string} promptType - Type of prompt
   * @param {object} params - Parameters
   * @returns {string} - Cache key
   */
  generateAICacheKey(promptType, params) {
    // Create a deterministic key from prompt type and params
    const sortedParams = Object.keys(params)
      .sort()
      .reduce((obj, key) => {
        // Only include string/number values in cache key
        if (typeof params[key] === 'string' || typeof params[key] === 'number') {
          obj[key] = params[key];
        }
        return obj;
      }, {});
    
    const paramString = JSON.stringify(sortedParams);
    const hash = require('crypto')
      .createHash('md5')
      .update(paramString)
      .digest('hex');
    
    return `ai:${promptType}:${hash}`;
  }

  /**
   * Store session data
   * @param {string} sessionId - Session ID
   * @param {object} data - Session data
   * @param {number} ttl - Session TTL (default 24 hours)
   * @returns {Promise<boolean>} - Success status
   */
  async setSession(sessionId, data, ttl = 86400) {
    const key = `session:${sessionId}`;
    return await this.set(key, data, ttl);
  }

  /**
   * Get session data
   * @param {string} sessionId - Session ID
   * @returns {Promise<object>} - Session data or null
   */
  async getSession(sessionId) {
    const key = `session:${sessionId}`;
    return await this.get(key);
  }

  /**
   * Implement distributed locking for concurrent operations
   * @param {string} resource - Resource identifier
   * @param {number} ttl - Lock TTL in seconds
   * @returns {Promise<string|null>} - Lock token or null if failed
   */
  async acquireLock(resource, ttl = 30) {
    if (!this.isConnected) return null;
    
    const lockKey = `lock:${resource}`;
    const token = require('crypto').randomBytes(16).toString('hex');
    
    try {
      const result = await this.redis.set(lockKey, token, 'EX', ttl, 'NX');
      return result === 'OK' ? token : null;
    } catch (error) {
      console.error('Lock acquire error:', error);
      return null;
    }
  }

  /**
   * Release a distributed lock
   * @param {string} resource - Resource identifier
   * @param {string} token - Lock token
   * @returns {Promise<boolean>} - Success status
   */
  async releaseLock(resource, token) {
    if (!this.isConnected) return false;
    
    const lockKey = `lock:${resource}`;
    
    try {
      const script = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;
      
      const result = await this.redis.eval(script, 1, lockKey, token);
      return result === 1;
    } catch (error) {
      console.error('Lock release error:', error);
      return false;
    }
  }

  /**
   * Get cache statistics
   * @returns {Promise<object>} - Cache statistics
   */
  async getStats() {
    if (!this.isConnected) {
      return { connected: false };
    }
    
    try {
      const info = await this.redis.info('stats');
      const dbSize = await this.redis.dbsize();
      
      return {
        connected: true,
        dbSize,
        info: info.split('\n').reduce((acc, line) => {
          const [key, value] = line.split(':');
          if (key && value) {
            acc[key] = value.trim();
          }
          return acc;
        }, {})
      };
    } catch (error) {
      console.error('Cache stats error:', error);
      return { connected: false, error: error.message };
    }
  }

  /**
   * Close Redis connection
   */
  async disconnect() {
    if (this.redis) {
      await this.redis.quit();
      this.isConnected = false;
      console.log('Redis disconnected');
    }
  }
}

// Create singleton instance
const cacheService = new CacheService();

// Auto-connect on module load
cacheService.connect().catch(err => {
  console.error('Failed to initialize cache service:', err);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  await cacheService.disconnect();
});

process.on('SIGTERM', async () => {
  await cacheService.disconnect();
});

module.exports = cacheService;