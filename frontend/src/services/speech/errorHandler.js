export class ErrorHandler {
  constructor() {
    this.errorCounts = {};
    this.maxRetries = 3;
  }

  handleRecognitionError(error, platformInfo) {
    const errorType = error.error || error.name || 'unknown';
    
    this.errorCounts[errorType] = (this.errorCounts[errorType] || 0) + 1;

    console.error('❌ 语音识别错误:', {
      类型: errorType,
      消息: error.message,
      次数: this.errorCounts[errorType],
      平台: platformInfo
    });

    const errorInfo = this.getErrorInfo(error, platformInfo);
    
    return {
      ...errorInfo,
      shouldRetry: this.shouldRetry(errorType),
      retryDelay: this.getRetryDelay(errorType, platformInfo)
    };
  }

  getErrorInfo(error, platformInfo) {
    const errorType = error.error || error.name || 'unknown';
    
    const errorMap = {
      'network': {
        message: '网络连接错误',
        userMessage: '请检查网络连接',
        recoverable: true
      },
      'no-speech': {
        message: '未检测到语音输入',
        userMessage: '请对着麦克风说话',
        recoverable: true
      },
      'audio-capture': {
        message: '无法访问麦克风',
        userMessage: '请检查麦克风权限设置',
        recoverable: true
      },
      'not-allowed': {
        message: '麦克风权限被拒绝',
        userMessage: '请在浏览器设置中允许麦克风访问',
        recoverable: false
      },
      'service-not-allowed': {
        message: '语音服务不可用',
        userMessage: platformInfo.isMacOSEdge() ? 
          'macOS Edge 语音服务暂时不可用，请稍后重试' : 
          '语音服务暂时不可用',
        recoverable: true
      },
      'aborted': {
        message: '识别被中止',
        userMessage: '语音识别已停止',
        recoverable: true
      },
      'language-not-supported': {
        message: '不支持的语言',
        userMessage: '当前语言不被支持，请切换语言',
        recoverable: false
      }
    };

    return errorMap[errorType] || {
      message: `未知错误: ${errorType}`,
      userMessage: '发生未知错误，请重试',
      recoverable: true
    };
  }

  shouldRetry(errorType) {
    const nonRetryableErrors = ['not-allowed', 'language-not-supported'];
    
    if (nonRetryableErrors.includes(errorType)) {
      return false;
    }

    return this.errorCounts[errorType] <= this.maxRetries;
  }

  getRetryDelay(errorType, platformInfo) {
    const baseDelay = platformInfo.isMacOSEdge() ? 800 : 300;
    const retryCount = this.errorCounts[errorType] || 1;
    
    return Math.min(baseDelay * retryCount, 5000);
  }

  getRetryStrategy(platformInfo) {
    if (platformInfo.isMacOSEdge()) {
      return {
        maxRetries: 5,
        baseDelay: 800,
        maxDelay: 5000,
        backoffFactor: 1.5
      };
    }

    return {
      maxRetries: 3,
      baseDelay: 300,
      maxDelay: 3000,
      backoffFactor: 2
    };
  }

  resetErrorCount(errorType) {
    if (errorType) {
      delete this.errorCounts[errorType];
    } else {
      this.errorCounts = {};
    }
  }

  getErrorCounts() {
    return { ...this.errorCounts };
  }

  formatErrorForUser(error, platformInfo) {
    const errorInfo = this.getErrorInfo(error, platformInfo);
    
    let message = errorInfo.userMessage;
    
    if (errorInfo.recoverable && this.shouldRetry(error.error)) {
      message += '（将自动重试）';
    }

    return message;
  }
}