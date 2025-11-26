import { ElMessage, ElNotification } from 'element-plus';

class ErrorHandler {
  constructor() {
    this.errorCounts = new Map();
    this.errorThreshold = 3; // Show notification after 3 similar errors
    this.resetInterval = 60000; // Reset counts every minute
    
    // Start reset interval
    setInterval(() => this.errorCounts.clear(), this.resetInterval);
  }

  handle(error, context = {}) {
    console.error(`[${context.component || 'App'}] Error:`, error);

    const errorInfo = this.parseError(error);
    const shouldNotify = this.shouldShowNotification(errorInfo);

    if (shouldNotify) {
      this.showNotification(errorInfo, context);
    } else {
      this.showMessage(errorInfo, context);
    }

    // Track error
    this.trackError(errorInfo);

    return errorInfo;
  }

  parseError(error) {
    // Handle API response errors
    if (error.response) {
      const { data, status } = error.response;
      return {
        type: 'api',
        status,
        code: data?.error?.code || 'API_ERROR',
        message: data?.error?.message || this.getStatusMessage(status),
        details: data?.error?.details
      };
    }

    // Handle network errors
    if (error.request) {
      return {
        type: 'network',
        code: 'NETWORK_ERROR',
        message: '网络连接失败，请检查您的网络设置',
        details: { url: error.config?.url }
      };
    }

    // Handle application errors
    if (error.code) {
      return {
        type: 'application',
        code: error.code,
        message: error.message,
        details: error.details
      };
    }

    // Handle unknown errors
    return {
      type: 'unknown',
      code: 'UNKNOWN_ERROR',
      message: error.message || '发生未知错误',
      details: null
    };
  }

  getStatusMessage(status) {
    const messages = {
      400: '请求参数错误',
      401: '未授权，请登录',
      403: '访问被拒绝',
      404: '请求的资源不存在',
      409: '数据冲突',
      429: '请求过于频繁，请稍后再试',
      500: '服务器错误',
      502: '服务暂时不可用',
      503: '服务维护中'
    };

    return messages[status] || `HTTP错误 ${status}`;
  }

  shouldShowNotification(errorInfo) {
    // Always show notification for server errors
    if (errorInfo.status >= 500) return true;
    
    // Show notification for repeated errors
    const errorKey = `${errorInfo.code}_${errorInfo.message}`;
    const count = this.errorCounts.get(errorKey) || 0;
    
    return count >= this.errorThreshold;
  }

  showMessage(errorInfo, context) {
    const duration = context.duration || 3000;
    const showClose = context.showClose !== false;

    ElMessage({
      message: errorInfo.message,
      type: 'error',
      duration,
      showClose
    });
  }

  showNotification(errorInfo, context) {
    const title = context.title || this.getErrorTitle(errorInfo);
    
    ElNotification({
      title,
      message: errorInfo.message,
      type: 'error',
      duration: 5000,
      position: 'top-right'
    });
  }

  getErrorTitle(errorInfo) {
    const titles = {
      'NETWORK_ERROR': '网络错误',
      'VALIDATION_ERROR': '数据验证失败',
      'NOT_FOUND': '资源未找到',
      'UNAUTHORIZED': '认证失败',
      'FORBIDDEN': '权限不足',
      'RATE_LIMIT_EXCEEDED': '请求限制',
      'AI_SERVICE_ERROR': 'AI服务错误',
      'DATABASE_ERROR': '数据库错误'
    };

    return titles[errorInfo.code] || '操作失败';
  }

  trackError(errorInfo) {
    const errorKey = `${errorInfo.code}_${errorInfo.message}`;
    const count = this.errorCounts.get(errorKey) || 0;
    this.errorCounts.set(errorKey, count + 1);
  }

  // Handle specific error types
  handleValidationError(error, fields) {
    const errorInfo = this.parseError(error);
    
    if (errorInfo.details && Array.isArray(errorInfo.details)) {
      // Show field-specific errors
      errorInfo.details.forEach(detail => {
        const field = fields[detail.field];
        if (field) {
          ElMessage({
            message: `${field}: ${detail.message}`,
            type: 'error',
            duration: 4000
          });
        }
      });
    } else {
      this.handle(error, { component: 'Validation' });
    }
  }

  handleAuthError(error) {
    const errorInfo = this.parseError(error);
    
    if (errorInfo.status === 401) {
      // Clear auth data
      localStorage.removeItem('authToken');
      
      // Show message and redirect
      ElMessage({
        message: '登录已过期，请重新登录',
        type: 'warning',
        duration: 3000,
        onClose: () => {
          window.location.href = '/login';
        }
      });
    } else {
      this.handle(error, { component: 'Auth' });
    }
  }

  handleAIServiceError(error) {
    const errorInfo = this.parseError(error);
    
    ElNotification({
      title: 'AI服务暂时不可用',
      message: 'AI服务遇到问题，部分功能可能受限。我们正在努力修复。',
      type: 'warning',
      duration: 8000,
      position: 'top-right'
    });

    return errorInfo;
  }
}

export default new ErrorHandler();