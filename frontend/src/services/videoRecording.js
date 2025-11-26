/**
 * 视频录制服务
 * 负责录制访谈过程中的视频并发送到服务器
 */

class VideoRecordingService {
  constructor() {
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.isRecording = false;
    this.sessionId = null;
    this.stream = null;
    this.websocket = null;
    
    // 配置
    this.serverUrl = process.env.VUE_APP_VIDEO_SERVER_URL || 'http://localhost:8002';
    this.wsUrl = this.serverUrl.replace('http', 'ws');
    this.chunkInterval = 1000; // 每秒发送一次数据块
    this.chunkTimer = null;
  }

  /**
   * 初始化视频流
   * @param {MediaStream} stream - 摄像头视频流
   */
  async initialize(stream) {
    console.log('[VIDEO SERVICE] initialize called');
    if (!stream) {
      console.error('[VIDEO SERVICE] No video stream provided');
      throw new Error('No video stream provided');
    }
    
    this.stream = stream;
    console.log('[VIDEO SERVICE] Stream set, tracks:', stream.getTracks().map(t => t.kind));
    console.log('[VIDEO SERVICE] Server URL:', this.serverUrl);
    console.log('[VIDEO SERVICE] Service initialized successfully');
  }

  /**
   * 开始录制
   * @param {string} interviewId - 访谈ID
   * @param {number} questionIndex - 问题索引
   * @returns {Promise<string>} 会话ID
   */
  async startRecording(interviewId, questionIndex) {
    console.log('[VIDEO SERVICE] startRecording called');
    console.log('[VIDEO SERVICE] - interviewId:', interviewId);
    console.log('[VIDEO SERVICE] - questionIndex:', questionIndex);
    console.log('[VIDEO SERVICE] - hasStream:', !!this.stream);
    console.log('[VIDEO SERVICE] - isRecording:', this.isRecording);
    
    if (!this.stream) {
      console.error('[VIDEO SERVICE] No stream available');
      throw new Error('No video stream available. Call initialize() first.');
    }

    if (this.isRecording) {
      console.warn('[VIDEO SERVICE] Already recording, returning existing session');
      return this.sessionId;
    }

    try {
      // 1. 通知服务器开始录制
      const url = `${this.serverUrl}/recording/start`;
      console.log('[VIDEO SERVICE] Sending POST to:', url);
      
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
        throw new Error(`Failed to start recording: ${response.statusText}`);
      }

      const data = await response.json();
      console.log('[VIDEO SERVICE] Response data:', data);
      
      this.sessionId = data.session_id;
      console.log('[VIDEO SERVICE] Session ID set:', this.sessionId);
      console.log('[VIDEO SERVICE] Video path:', data.video_path);

      // 2. 创建 MediaRecorder
      // 优先使用MP4格式以获得更好的视频质量
      let options = {};
      
      // 按优先级尝试不同的格式
      const formatOptions = [
        { mimeType: 'video/mp4;codecs=h264,aac', videoBitsPerSecond: 2500000 }, // 2.5 Mbps for better quality
        { mimeType: 'video/mp4', videoBitsPerSecond: 2500000 },
        { mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 2000000 }, // VP9 has better quality than VP8
        { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 1500000 },
        { mimeType: 'video/webm', videoBitsPerSecond: 1000000 }
      ];
      
      // 找到第一个支持的格式
      for (const formatOption of formatOptions) {
        if (MediaRecorder.isTypeSupported(formatOption.mimeType)) {
          options = formatOption;
          console.log('[VIDEO SERVICE] Using format:', formatOption.mimeType);
          console.log('[VIDEO SERVICE] Bitrate:', formatOption.videoBitsPerSecond);
          break;
        }
      }
      
      // 如果没有找到支持的格式，使用默认值
      if (!options.mimeType) {
        console.warn('[VIDEO SERVICE] No supported format found, using default');
        options = { videoBitsPerSecond: 1000000 };
      }

      this.mediaRecorder = new MediaRecorder(this.stream, options);
      this.recordedChunks = [];

      // 3. 设置事件处理器
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          console.log('[VIDEO SERVICE] Data available, size:', event.data.size);
          this.recordedChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstart = () => {
        console.log('[VIDEO SERVICE] MediaRecorder started');
        this.isRecording = true;
        
        // 启动定期发送数据块
        console.log('[VIDEO SERVICE] Starting chunk upload timer');
        this.startChunkUpload();
      };

      this.mediaRecorder.onstop = () => {
        console.log('MediaRecorder stopped');
        this.isRecording = false;
        
        // 停止定期发送
        this.stopChunkUpload();
        
        // 发送剩余的数据块
        this.uploadRemainingChunks();
      };

      this.mediaRecorder.onerror = (error) => {
        console.error('MediaRecorder error:', error);
        this.stopRecording();
      };

      // 4. 开始录制
      console.log('[VIDEO SERVICE] Starting MediaRecorder with interval:', this.chunkInterval);
      this.mediaRecorder.start(this.chunkInterval); // 每秒生成一个数据块
      console.log('[VIDEO SERVICE] MediaRecorder.start() called, state:', this.mediaRecorder.state);

      return this.sessionId;

    } catch (error) {
      console.error('[VIDEO SERVICE] Failed to start recording:', error);
      console.error('[VIDEO SERVICE] Error details:', error.message, error.stack);
      this.cleanup();
      throw error;
    }
  }

  /**
   * 停止录制
   * @returns {Promise<Object>} 录制结果
   */
  async stopRecording() {
    if (!this.isRecording || !this.mediaRecorder) {
      console.warn('No recording in progress');
      return null;
    }

    try {
      // 停止 MediaRecorder
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }

      // 等待所有数据块上传完成
      await this.uploadRemainingChunks();

      // 通知服务器停止录制
      const response = await fetch(`${this.serverUrl}/recording/stop/${this.sessionId}`, {
        method: 'POST'
      });

      if (!response.ok) {
        throw new Error(`Failed to stop recording: ${response.statusText}`);
      }

      const result = await response.json();
      console.log('Recording stopped:', result);

      // 清理
      this.cleanup();

      return result;

    } catch (error) {
      console.error('Failed to stop recording:', error);
      this.cleanup();
      throw error;
    }
  }

  /**
   * 启动定期上传数据块
   */
  startChunkUpload() {
    this.chunkTimer = setInterval(async () => {
      if (this.recordedChunks.length > 0) {
        await this.uploadChunks();
      }
    }, this.chunkInterval);
  }

  /**
   * 停止定期上传
   */
  stopChunkUpload() {
    if (this.chunkTimer) {
      clearInterval(this.chunkTimer);
      this.chunkTimer = null;
    }
  }

  /**
   * 上传数据块
   */
  async uploadChunks() {
    if (this.recordedChunks.length === 0 || !this.sessionId) {
      return;
    }

    try {
      // 合并所有数据块，根据实际格式设置正确的MIME类型
      const mimeType = this.mediaRecorder?.mimeType || 'video/webm';
      const blob = new Blob(this.recordedChunks, { type: mimeType });
      
      // 创建 FormData，根据实际格式设置文件扩展名
      const formData = new FormData();
      const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
      formData.append('chunk', blob, `chunk.${extension}`);

      // 发送到服务器
      const response = await fetch(`${this.serverUrl}/recording/chunk/${this.sessionId}`, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        console.error('Failed to upload chunk:', response.statusText);
      } else {
        // 清空已上传的数据块
        this.recordedChunks = [];
      }

    } catch (error) {
      console.error('Error uploading chunks:', error);
    }
  }

  /**
   * 上传剩余的数据块
   */
  async uploadRemainingChunks() {
    if (this.recordedChunks.length > 0) {
      await this.uploadChunks();
    }
  }

  /**
   * 使用 WebSocket 进行实时流传输（可选的高级功能）
   * @param {string} interviewId
   * @param {number} questionIndex
   */
  async startStreamRecording(interviewId, questionIndex) {
    if (!this.stream) {
      throw new Error('No video stream available');
    }

    try {
      // 1. 先创建录制会话
      const response = await fetch(`${this.serverUrl}/recording/start`, {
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

      const data = await response.json();
      this.sessionId = data.session_id;

      // 2. 建立 WebSocket 连接
      this.websocket = new WebSocket(`${this.wsUrl}/recording/stream/${this.sessionId}`);
      
      this.websocket.onopen = () => {
        console.log('WebSocket connected for streaming');
        this.startStreamingRecorder();
      };

      this.websocket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('Server response:', data);
      };

      this.websocket.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      this.websocket.onclose = () => {
        console.log('WebSocket closed');
        this.stopStreamingRecorder();
      };

    } catch (error) {
      console.error('Failed to start stream recording:', error);
      throw error;
    }
  }

  /**
   * 启动流式录制器
   */
  startStreamingRecorder() {
    const options = {
      mimeType: 'video/webm;codecs=vp8,opus',
      videoBitsPerSecond: 1000000
    };

    this.mediaRecorder = new MediaRecorder(this.stream, options);
    
    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0 && this.websocket && this.websocket.readyState === WebSocket.OPEN) {
        // 直接通过 WebSocket 发送数据
        this.websocket.send(event.data);
      }
    };

    this.mediaRecorder.start(100); // 每100ms发送一次，实现低延迟
    this.isRecording = true;
  }

  /**
   * 停止流式录制器
   */
  stopStreamingRecorder() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    
    if (this.websocket) {
      this.websocket.close();
      this.websocket = null;
    }
    
    this.isRecording = false;
  }

  /**
   * 获取录制状态
   * @returns {Promise<Object>}
   */
  async getStatus() {
    if (!this.sessionId) {
      return { is_recording: false };
    }

    try {
      const response = await fetch(`${this.serverUrl}/recording/status/${this.sessionId}`);
      if (!response.ok) {
        return { is_recording: false };
      }
      return await response.json();
    } catch (error) {
      console.error('Failed to get recording status:', error);
      return { is_recording: false };
    }
  }

  /**
   * 获取访谈的所有视频
   * @param {string} interviewId
   * @returns {Promise<Array>}
   */
  async getInterviewVideos(interviewId) {
    try {
      const response = await fetch(`${this.serverUrl}/videos/${interviewId}`);
      if (!response.ok) {
        return [];
      }
      const data = await response.json();
      return data.videos || [];
    } catch (error) {
      console.error('Failed to get interview videos:', error);
      return [];
    }
  }

  /**
   * 清理资源
   */
  cleanup() {
    this.stopChunkUpload();
    
    if (this.mediaRecorder) {
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
      this.mediaRecorder = null;
    }
    
    if (this.websocket) {
      this.websocket.close();
      this.websocket = null;
    }
    
    this.recordedChunks = [];
    this.isRecording = false;
    this.sessionId = null;
  }

  /**
   * 销毁服务（包括停止视频流）
   */
  destroy() {
    this.cleanup();
    
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
  }
}

// 导出单例
export default new VideoRecordingService();