const EventEmitter = require('events');

/**
 * AI Request Queue Service
 * Manages concurrent AI API requests with queuing and rate limiting
 */
class AIQueueService extends EventEmitter {
  constructor(options = {}) {
    super();
    this.maxConcurrent = options.maxConcurrent || 100; // Max concurrent AI requests
    this.maxQueueSize = options.maxQueueSize || 500; // Max queue size
    this.timeout = options.timeout || 30000; // Request timeout in ms
    this.retryAttempts = options.retryAttempts || 3;
    this.retryDelay = options.retryDelay || 1000; // Initial retry delay
    
    this.queue = [];
    this.activeRequests = new Map();
    this.metrics = {
      totalRequests: 0,
      completedRequests: 0,
      failedRequests: 0,
      avgResponseTime: 0,
      queueLength: 0
    };
  }

  /**
   * Add a request to the queue
   * @param {Function} requestFn - The async function to execute
   * @param {Object} options - Request options
   * @returns {Promise} - Resolves with the result or rejects with error
   */
  async enqueue(requestFn, options = {}) {
    return new Promise((resolve, reject) => {
      // Check queue size
      if (this.queue.length >= this.maxQueueSize) {
        reject(new Error('Queue is full. Please try again later.'));
        return;
      }

      const request = {
        id: Date.now() + Math.random(),
        fn: requestFn,
        resolve,
        reject,
        attempts: 0,
        priority: options.priority || 0,
        timeout: options.timeout || this.timeout,
        createdAt: Date.now()
      };

      // Add to queue based on priority
      this.queue.push(request);
      this.queue.sort((a, b) => b.priority - a.priority);
      
      this.metrics.totalRequests++;
      this.metrics.queueLength = this.queue.length;
      
      this.emit('enqueued', { id: request.id, queueLength: this.queue.length });
      
      // Process queue
      this.processQueue();
    });
  }

  /**
   * Process the queue
   */
  async processQueue() {
    // Check if we can process more requests
    if (this.activeRequests.size >= this.maxConcurrent || this.queue.length === 0) {
      return;
    }

    // Get next request from queue
    const request = this.queue.shift();
    this.metrics.queueLength = this.queue.length;
    
    // Mark as active
    this.activeRequests.set(request.id, request);
    
    // Process the request
    this.processRequest(request);
    
    // Continue processing queue
    if (this.queue.length > 0) {
      setImmediate(() => this.processQueue());
    }
  }

  /**
   * Process a single request with retry logic
   */
  async processRequest(request) {
    const startTime = Date.now();
    
    try {
      // Set timeout
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Request timeout')), request.timeout);
      });
      
      // Execute request with timeout
      const result = await Promise.race([
        request.fn(),
        timeoutPromise
      ]);
      
      // Success
      const responseTime = Date.now() - startTime;
      this.updateMetrics(responseTime, true);
      
      request.resolve(result);
      this.emit('completed', { id: request.id, responseTime });
      
    } catch (error) {
      request.attempts++;
      
      // Check if we should retry
      if (request.attempts < this.retryAttempts && this.shouldRetry(error)) {
        const delay = this.calculateRetryDelay(request.attempts);
        
        this.emit('retry', { 
          id: request.id, 
          attempt: request.attempts, 
          delay,
          error: error.message 
        });
        
        setTimeout(() => {
          this.processRequest(request);
        }, delay);
        
        return;
      }
      
      // Failed after all retries
      const responseTime = Date.now() - startTime;
      this.updateMetrics(responseTime, false);
      
      request.reject(error);
      this.emit('failed', { id: request.id, error: error.message });
    } finally {
      // Remove from active requests
      this.activeRequests.delete(request.id);
      
      // Process next in queue
      this.processQueue();
    }
  }

  /**
   * Check if error is retryable
   */
  shouldRetry(error) {
    // Retry on timeout or network errors
    if (error.message.includes('timeout') || 
        error.message.includes('ECONNRESET') ||
        error.message.includes('ETIMEDOUT') ||
        error.message.includes('ENOTFOUND')) {
      return true;
    }
    
    // Retry on 5xx errors
    if (error.response && error.response.status >= 500) {
      return true;
    }
    
    // Don't retry on client errors (4xx)
    return false;
  }

  /**
   * Calculate retry delay with exponential backoff
   */
  calculateRetryDelay(attempt) {
    return Math.min(
      this.retryDelay * Math.pow(2, attempt - 1),
      30000 // Max 30 seconds
    );
  }

  /**
   * Update metrics
   */
  updateMetrics(responseTime, success) {
    if (success) {
      this.metrics.completedRequests++;
    } else {
      this.metrics.failedRequests++;
    }
    
    // Update average response time
    const totalRequests = this.metrics.completedRequests + this.metrics.failedRequests;
    this.metrics.avgResponseTime = 
      (this.metrics.avgResponseTime * (totalRequests - 1) + responseTime) / totalRequests;
  }

  /**
   * Get current metrics
   */
  getMetrics() {
    return {
      ...this.metrics,
      activeRequests: this.activeRequests.size,
      successRate: this.metrics.totalRequests > 0 
        ? (this.metrics.completedRequests / this.metrics.totalRequests * 100).toFixed(2) + '%'
        : '0%'
    };
  }

  /**
   * Clear the queue
   */
  clearQueue() {
    this.queue.forEach(request => {
      request.reject(new Error('Queue cleared'));
    });
    this.queue = [];
    this.metrics.queueLength = 0;
  }

  /**
   * Get queue status
   */
  getStatus() {
    return {
      queueLength: this.queue.length,
      activeRequests: this.activeRequests.size,
      maxConcurrent: this.maxConcurrent,
      isAvailable: this.activeRequests.size < this.maxConcurrent
    };
  }
}

// Create singleton instance
const aiQueueService = new AIQueueService({
  maxConcurrent: parseInt(process.env.AI_MAX_CONCURRENT) || 100,
  maxQueueSize: parseInt(process.env.AI_MAX_QUEUE_SIZE) || 500,
  timeout: parseInt(process.env.AI_TIMEOUT) || 30000,
  retryAttempts: parseInt(process.env.AI_RETRY_ATTEMPTS) || 3
});

// Log queue events in development
if (process.env.NODE_ENV !== 'production') {
  aiQueueService.on('enqueued', (data) => {
    console.log(`[AI Queue] Request enqueued: ${data.id}, Queue length: ${data.queueLength}`);
  });
  
  aiQueueService.on('completed', (data) => {
    console.log(`[AI Queue] Request completed: ${data.id}, Response time: ${data.responseTime}ms`);
  });
  
  aiQueueService.on('retry', (data) => {
    console.log(`[AI Queue] Retrying request: ${data.id}, Attempt: ${data.attempt}, Delay: ${data.delay}ms`);
  });
  
  aiQueueService.on('failed', (data) => {
    console.log(`[AI Queue] Request failed: ${data.id}, Error: ${data.error}`);
  });
}

module.exports = aiQueueService;