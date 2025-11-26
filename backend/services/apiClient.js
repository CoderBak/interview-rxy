const axios = require('axios');
const config = require('../config');
const aiQueueService = require('./aiQueueService');

class APIClient {
  constructor(baseURL, timeout = config.ai.timeout) {
    this.client = axios.create({
      baseURL,
      timeout,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    this.setupInterceptors();
  }

  setupInterceptors() {
    // Request interceptor for adding auth tokens
    this.client.interceptors.request.use(
      (requestConfig) => {
        // Log requests in development
        if (config.isDevelopment) {
          console.log(`API Request: ${requestConfig.method?.toUpperCase()} ${requestConfig.url}`);
        }
        return requestConfig;
      },
      (error) => {
        console.error('Request error:', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => {
        return response;
      },
      async (error) => {
        const originalRequest = error.config;

        // Log detailed error information
        if (error.response) {
          console.error(`API Error ${error.response.status}:`, error.response.data);
          
          // Handle specific error codes
          if (error.response.status === 401 && !originalRequest._retry) {
            originalRequest._retry = true;
            // Implement token refresh logic here if needed
          }
        } else if (error.request) {
          console.error('No response received:', error.message);
        } else {
          console.error('Request setup error:', error.message);
        }

        return Promise.reject(error);
      }
    );
  }

  async get(url, config = {}) {
    return this.client.get(url, config);
  }

  async post(url, data, config = {}) {
    return this.client.post(url, data, config);
  }

  async put(url, data, config = {}) {
    return this.client.put(url, data, config);
  }

  async delete(url, config = {}) {
    return this.client.delete(url, config);
  }

  async patch(url, data, config = {}) {
    return this.client.patch(url, data, config);
  }
}

// Specialized AI API Client
class AIAPIClient extends APIClient {
  constructor() {
    super(config.ai.apiUrl, config.ai.timeout);
    this.apiKey = config.ai.apiKey;
    this.model = config.ai.model;
  }

  setupInterceptors() {
    super.setupInterceptors();

    // Add authorization header for AI requests
    this.client.interceptors.request.use(
      (requestConfig) => {
        if (this.apiKey) {
          requestConfig.headers['Authorization'] = `Bearer ${this.apiKey}`;
        }
        return requestConfig;
      }
    );
  }

  async chatCompletion(messages, options = {}) {
    // Use queue service for managed concurrency
    return aiQueueService.enqueue(async () => {
      const requestData = {
        model: this.model,
        messages,
        temperature: options.temperature || config.ai.temperature,
        top_p: options.top_p || 0.9,
        max_tokens: options.max_tokens || config.ai.maxTokens,
        ...options
      };

      try {
        const response = await this.post('/chat/completions', requestData);
        
        // Handle different response formats
        if (response.data.choices && response.data.choices.length > 0) {
          return response.data.choices[0].message.content.trim();
        } else if (response.data.output && response.data.output.text) {
          return response.data.output.text.trim();
        } else if (response.data.response) {
          return response.data.response.trim();
        }
        
        throw new Error('Invalid AI API response format');
      } catch (error) {
        // Return null to trigger fallback mode
        console.error('AI API Error:', error.message);
        return null;
      }
    }, {
      priority: options.priority || 0,
      timeout: options.timeout
    });
  }
}

// Export singleton instances
const aiClient = new AIAPIClient();

module.exports = {
  APIClient,
  AIAPIClient,
  aiClient
};