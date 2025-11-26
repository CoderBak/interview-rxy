class ApiClientBase {
  constructor(baseURL, timeout = 30000) {
    this.baseURL = baseURL;
    this.timeout = timeout;
    this.headers = {
      'Content-Type': 'application/json'
    };
  }

  async request(method, url, data = null, config = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const options = {
        method,
        headers: { ...this.headers, ...config.headers },
        signal: controller.signal
      };

      if (data && ['POST', 'PUT', 'PATCH'].includes(method)) {
        options.body = JSON.stringify(data);
      }

      const fullUrl = this.baseURL ? `${this.baseURL}${url}` : url;
      const response = await fetch(fullUrl, options);

      clearTimeout(timeoutId);

      if (!response.ok) {
        const error = await this.parseError(response);
        throw error;
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error.name === 'AbortError') {
        throw new Error('Request timeout');
      }
      
      throw this.handleError(error);
    }
  }

  async parseError(response) {
    try {
      const errorData = await response.json();
      const error = new Error(errorData.message || `HTTP ${response.status}`);
      error.status = response.status;
      error.data = errorData;
      return error;
    } catch {
      const error = new Error(`HTTP ${response.status}: ${response.statusText}`);
      error.status = response.status;
      return error;
    }
  }

  handleError(error) {
    if (error.status) {
      return error;
    }
    
    if (error.message) {
      return new Error(`Network error: ${error.message}`);
    }
    
    return new Error('Unknown error occurred');
  }

  setHeader(key, value) {
    this.headers[key] = value;
  }

  removeHeader(key) {
    delete this.headers[key];
  }

  async get(url, config = {}) {
    return this.request('GET', url, null, config);
  }

  async post(url, data, config = {}) {
    return this.request('POST', url, data, config);
  }

  async put(url, data, config = {}) {
    return this.request('PUT', url, data, config);
  }

  async patch(url, data, config = {}) {
    return this.request('PATCH', url, data, config);
  }

  async delete(url, config = {}) {
    return this.request('DELETE', url, null, config);
  }
}

// Export for CommonJS (Node.js)
module.exports = ApiClientBase;