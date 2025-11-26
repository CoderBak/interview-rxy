/**
 * 截图服务
 * 负责在访谈过程中定时截取用户的面部图像并发送到服务器
 */

class ScreenshotService {
  constructor() {
    this.sessionId = null;
    this.screenshotTimers = [];
    this.screenshotCount = 0;
    this.videoElement = null;
    this.canvas = null;
    this.ctx = null;
    
    // 配置
    this.serverUrl = process.env.VUE_APP_VIDEO_SERVER_URL || 'http://localhost:8002';
    // 截图时间点（秒）
    this.screenshotTimings = [0.5, 1.5, 2.5, 3.5, 4.5];
  }

  /**
   * 初始化截图服务
   * @param {HTMLVideoElement} videoElement - 视频元素
   */
  initialize(videoElement) {
    console.log('[SCREENSHOT SERVICE] Initialize called');
    if (!videoElement) {
      console.error('[SCREENSHOT SERVICE] No video element provided');
      throw new Error('No video element provided');
    }
    
    this.videoElement = videoElement;
    
    // 创建离屏canvas用于截图
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    
    console.log('[SCREENSHOT SERVICE] Service initialized successfully');
  }

  /**
   * 开始截图会话
   * @param {string} interviewId - 访谈ID
   * @param {number} questionIndex - 问题轮次索引
   * @returns {Promise<string>} 会话ID
   */
  async startScreenshotSession(interviewId, questionIndex) {
    console.log('[SCREENSHOT SERVICE] Starting screenshot session');
    console.log('[SCREENSHOT SERVICE] - interviewId:', interviewId);
    console.log('[SCREENSHOT SERVICE] - questionIndex:', questionIndex);
    
    if (!this.videoElement) {
      console.error('[SCREENSHOT SERVICE] No video element available');
      throw new Error('No video element available. Call initialize() first.');
    }

    try {
      // 1. 通知服务器开始截图会话
      const url = `${this.serverUrl}/screenshot/start`;
      console.log('[SCREENSHOT SERVICE] Sending POST to:', url);
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          interview_id: interviewId,
          question_index: questionIndex,
          timestamp: new Date().toISOString()
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to start screenshot session: ${response.statusText}`);
      }

      const data = await response.json();
      console.log('[SCREENSHOT SERVICE] Response data:', data);
      
      this.sessionId = data.session_id;
      this.screenshotCount = 0;
      
      console.log('[SCREENSHOT SERVICE] Session ID set:', this.sessionId);

      // 2. 设置定时截图
      this.scheduleScreenshots();

      return this.sessionId;

    } catch (error) {
      console.error('[SCREENSHOT SERVICE] Failed to start session:', error);
      this.cleanup();
      throw error;
    }
  }

  /**
   * 设置定时截图
   */
  scheduleScreenshots() {
    console.log('[SCREENSHOT SERVICE] Scheduling screenshots at:', this.screenshotTimings);
    
    // 清除之前的定时器
    this.clearTimers();
    
    // 为每个时间点设置定时器
    this.screenshotTimings.forEach((timing) => {
      const timer = setTimeout(() => {
        this.captureAndSend(timing);
      }, timing * 1000); // 转换为毫秒
      
      this.screenshotTimers.push(timer);
    });
  }

  /**
   * 捕获截图并发送到服务器
   * @param {number} timing - 截图时间点（秒）
   */
  async captureAndSend(timing) {
    console.log(`[SCREENSHOT SERVICE] Capturing screenshot at ${timing}s`);
    
    if (!this.videoElement || !this.sessionId) {
      console.error('[SCREENSHOT SERVICE] Cannot capture: missing video or session');
      return;
    }

    try {
      // 设置canvas尺寸
      this.canvas.width = this.videoElement.videoWidth || 640;
      this.canvas.height = this.videoElement.videoHeight || 480;
      
      // 绘制当前视频帧到canvas
      this.ctx.drawImage(this.videoElement, 0, 0, this.canvas.width, this.canvas.height);
      
      // 转换为Blob
      const blob = await new Promise((resolve) => {
        this.canvas.toBlob(resolve, 'image/jpeg', 0.8); // JPEG格式，质量0.8
      });
      
      if (!blob) {
        console.error('[SCREENSHOT SERVICE] Failed to create blob from canvas');
        return;
      }
      
      // 创建FormData
      const formData = new FormData();
      formData.append('screenshot', blob, `screenshot_${timing}s.jpg`);
      formData.append('timing', timing.toString());
      formData.append('index', this.screenshotCount.toString());
      
      // 发送到服务器
      const response = await fetch(`${this.serverUrl}/screenshot/upload/${this.sessionId}`, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        console.error('[SCREENSHOT SERVICE] Failed to upload screenshot:', response.statusText);
      } else {
        const result = await response.json();
        console.log(`[SCREENSHOT SERVICE] Screenshot uploaded successfully at ${timing}s:`, result);
        this.screenshotCount++;
      }

    } catch (error) {
      console.error(`[SCREENSHOT SERVICE] Error capturing/sending screenshot at ${timing}s:`, error);
    }
  }

  /**
   * 停止截图会话
   * @returns {Promise<Object>} 会话结果
   */
  async stopSession() {
    console.log('[SCREENSHOT SERVICE] Stopping screenshot session');
    
    // 清除所有定时器
    this.clearTimers();
    
    if (!this.sessionId) {
      console.warn('[SCREENSHOT SERVICE] No active session to stop');
      return null;
    }

    try {
      // 通知服务器会话结束
      const response = await fetch(`${this.serverUrl}/screenshot/stop/${this.sessionId}`, {
        method: 'POST'
      });

      if (!response.ok) {
        throw new Error(`Failed to stop session: ${response.statusText}`);
      }

      const result = await response.json();
      console.log('[SCREENSHOT SERVICE] Session stopped:', result);

      // 清理
      this.cleanup();

      return result;

    } catch (error) {
      console.error('[SCREENSHOT SERVICE] Failed to stop session:', error);
      this.cleanup();
      throw error;
    }
  }

  /**
   * 立即捕获一张截图（用于特殊场景）
   * @param {string} label - 截图标签
   */
  async captureNow(label = 'manual') {
    console.log('[SCREENSHOT SERVICE] Capturing immediate screenshot:', label);
    
    if (!this.videoElement || !this.sessionId) {
      console.error('[SCREENSHOT SERVICE] Cannot capture: missing video or session');
      return;
    }

    try {
      // 设置canvas尺寸
      this.canvas.width = this.videoElement.videoWidth || 640;
      this.canvas.height = this.videoElement.videoHeight || 480;
      
      // 绘制当前视频帧到canvas
      this.ctx.drawImage(this.videoElement, 0, 0, this.canvas.width, this.canvas.height);
      
      // 转换为Blob
      const blob = await new Promise((resolve) => {
        this.canvas.toBlob(resolve, 'image/jpeg', 0.8);
      });
      
      if (!blob) {
        console.error('[SCREENSHOT SERVICE] Failed to create blob from canvas');
        return;
      }
      
      // 创建FormData
      const formData = new FormData();
      formData.append('screenshot', blob, `screenshot_${label}.jpg`);
      formData.append('label', label);
      
      // 发送到服务器
      const response = await fetch(`${this.serverUrl}/screenshot/upload/${this.sessionId}`, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        console.error('[SCREENSHOT SERVICE] Failed to upload immediate screenshot:', response.statusText);
      } else {
        const result = await response.json();
        console.log(`[SCREENSHOT SERVICE] Immediate screenshot uploaded:`, result);
      }

    } catch (error) {
      console.error('[SCREENSHOT SERVICE] Error capturing immediate screenshot:', error);
    }
  }

  /**
   * 获取会话的所有截图
   * @param {string} interviewId
   * @returns {Promise<Array>}
   */
  async getSessionScreenshots(interviewId) {
    try {
      const response = await fetch(`${this.serverUrl}/screenshots/${interviewId}`);
      if (!response.ok) {
        return [];
      }
      const data = await response.json();
      return data.screenshots || [];
    } catch (error) {
      console.error('[SCREENSHOT SERVICE] Failed to get screenshots:', error);
      return [];
    }
  }

  /**
   * 清除定时器
   */
  clearTimers() {
    this.screenshotTimers.forEach(timer => clearTimeout(timer));
    this.screenshotTimers = [];
  }

  /**
   * 清理资源
   */
  cleanup() {
    this.clearTimers();
    this.sessionId = null;
    this.screenshotCount = 0;
  }

  /**
   * 销毁服务
   */
  destroy() {
    this.cleanup();
    this.videoElement = null;
    this.canvas = null;
    this.ctx = null;
  }
}

// 导出单例
export default new ScreenshotService();