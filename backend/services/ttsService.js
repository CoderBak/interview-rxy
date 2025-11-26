/**
 * TTS 客户端服务 - 与远程 GPU 服务器通信
 */
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');
const config = require('../config');

class TTSService {
  constructor() {
    // GPU 服务器地址配置
    this.ttsServerUrl = process.env.TTS_SERVER_URL || config.tts?.serverUrl || 'http://localhost:8001';
    this.apiKey = process.env.TTS_API_KEY || config.tts?.apiKey || 'your-secure-api-key';
    this.enabled = process.env.ENABLE_TTS === 'true' || config.tts?.enabled === true;
    this.timeout = parseInt(process.env.TTS_TIMEOUT) || config.tts?.timeout || 30000;
    
    // 音频缓存目录
    this.cacheDir = path.join(__dirname, '../../audio-cache');
    if (this.enabled && !fs.existsSync(this.cacheDir)) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    }
    
    // 加载音色配置
    this.voices = config.tts?.voices || {};
    this.defaultVoice = config.tts?.defaultVoice || 'zh_man_sichuan';
    this.voiceRefsDir = path.join(__dirname, '..', config.tts?.voiceRefsDir || './voice-refs');
    this.generationParams = config.tts?.generationParams || {};
    
    // 记录当前访谈使用的音色（确保一致性）
    this.interviewVoices = new Map(); // interviewId -> voiceId
    
    // 加载音色文件到内存（可选）
    this.voiceCache = new Map(); // voiceId -> {audio: Buffer, transcript: string}
    
    console.log('TTS Service initialized:', {
      enabled: this.enabled,
      serverUrl: this.ttsServerUrl,
      cacheDir: this.cacheDir,
      availableVoices: Object.keys(this.voices),
      defaultVoice: this.defaultVoice
    });
  }

  /**
   * 获取授权头
   */
  getAuthHeaders() {
    return {
      'Authorization': `Bearer ${this.apiKey}`
    };
  }

  /**
   * 获取访谈的音色ID
   * @param {string} interviewId - 访谈ID
   * @param {string} voiceId - 指定的音色ID（可选）
   * @returns {string} - 音色ID
   */
  getInterviewVoice(interviewId, voiceId = null) {
    // 如果已经有记录的音色，使用记录的音色保持一致性
    if (interviewId && this.interviewVoices.has(interviewId)) {
      return this.interviewVoices.get(interviewId);
    }
    
    // 如果指定了音色，使用指定的音色
    if (voiceId && this.voices[voiceId]) {
      if (interviewId) {
        this.interviewVoices.set(interviewId, voiceId);
      }
      return voiceId;
    }
    
    // 使用默认音色
    const defaultVoiceId = this.defaultVoice;
    if (interviewId) {
      this.interviewVoices.set(interviewId, defaultVoiceId);
    }
    return defaultVoiceId;
  }

  /**
   * 将文本转换为语音
   * @param {string} text - 要转换的文本
   * @param {string|Object} voiceOrOptions - 音色ID或选项对象
   * @param {Object} options - 额外的生成选项
   * @returns {Promise<Buffer>} - 音频数据
   */
  async textToSpeech(text, voiceOrOptions = null, options = {}) {
    if (!this.enabled) {
      console.log('TTS service is disabled');
      return null;
    }

    // 处理参数兼容性
    let voiceId = this.defaultVoice;
    let finalOptions = options;
    
    if (typeof voiceOrOptions === 'string') {
      // 如果是字符串，可能是音色ID或旧的styleKey
      voiceId = voiceOrOptions;
    } else if (typeof voiceOrOptions === 'object' && voiceOrOptions !== null) {
      // 如果是对象，作为选项处理
      finalOptions = voiceOrOptions;
      voiceId = finalOptions.voiceId || finalOptions.voice || this.defaultVoice;
    }
    
    // 获取音色配置
    const voice = this.voices[voiceId] || this.voices[this.defaultVoice];
    if (!voice) {
      console.error(`Voice ${voiceId} not found, using default`);
      voiceId = this.defaultVoice;
    }

    try {
      console.log(`Generating speech with voice: ${voiceId}, text: ${text.substring(0, 50)}...`);
      
      // 如果音色有音频文件，使用音色克隆
      if (voice.audioFile) {
        const response = await axios.post(
          `${this.ttsServerUrl}/tts/generate-with-voice`,
          {
            text: text,
            voice_id: voiceId,
            // Higgs-Audio 参数
            temperature: finalOptions.temperature || 0.7,
            top_p: finalOptions.top_p || 0.95,
            top_k: finalOptions.top_k || 50,
            max_new_tokens: finalOptions.max_new_tokens || 1024,
            ras_win_len: finalOptions.ras_win_len || 7,
            ras_win_max_num_repeat: finalOptions.ras_win_max_num_repeat || 2
            },
          {
            headers: this.getAuthHeaders(),
            responseType: 'arraybuffer',
            timeout: this.timeout * 2, // 音色克隆需要更长时间
            validateStatus: function (status) {
              return status < 500;
            }
          }
        );

        if (response.status === 200) {
          const audioBuffer = Buffer.from(response.data);
          
          // 可选：保存到本地缓存
          if (finalOptions.saveToCache) {
            const filename = `${Date.now()}_${voiceId}.wav`;
            const filePath = path.join(this.cacheDir, filename);
            fs.writeFileSync(filePath, audioBuffer);
            console.log(`Audio saved to cache: ${filePath}`);
          }
          
          return audioBuffer;
        } else {
          throw new Error(`TTS API returned status ${response.status}`);
        }
      } else {
        // 如果没有音频文件，使用普通生成（作为后备）
        console.warn(`Voice ${voiceId} has no audio file, using default generation`);
        const response = await axios.post(
          `${this.ttsServerUrl}/tts/generate`,
          {
            text: text,
            style_key: 'friendly', // 使用默认风格
            temperature: finalOptions.temperature || 0.7,
            top_p: finalOptions.top_p || 0.95,
            top_k: finalOptions.top_k || 50,
            max_new_tokens: finalOptions.max_new_tokens || 1024
          },
          {
            headers: this.getAuthHeaders(),
            responseType: 'arraybuffer',
            timeout: this.timeout,
            validateStatus: function (status) {
              return status < 500;
            }
          }
        );

        if (response.status === 200) {
          return Buffer.from(response.data);
        } else {
          throw new Error(`TTS API returned status ${response.status}`);
        }
      }
      
    } catch (error) {
      console.error('TTS generation error:', error.message);
      if (error.response) {
        console.error('Response data:', error.response.data);
        console.error('Response status:', error.response.status);
      }
      throw error;
    }
  }

  /**
   * 批量生成语音
   * @param {Array<string>} texts - 文本数组
   * @param {string} voiceId - 音色ID
   * @param {Object} options - 生成选项
   * @returns {Promise<Array>} - 结果数组
   */
  async batchTextToSpeech(texts, voiceId = null, options = {}) {
    if (!this.enabled) {
      console.log('TTS service is disabled');
      return texts.map(text => ({ text, status: 'disabled', audio: null }));
    }

    // 获取音色配置
    const actualVoiceId = voiceId || this.defaultVoice;
    const voice = this.voices[actualVoiceId] || this.voices[this.defaultVoice];
    
    // 合并生成参数
    const generationParams = {
      ...this.generationParams,
      ...(voice.generationParams || {}),
      ...options
    };

    try {
      const response = await axios.post(
        `${this.ttsServerUrl}/tts/batch`,
        {
          texts: texts,
          voice_prompt: voice.systemPrompt || voice.description,
          temperature: generationParams.temperature || 0.7,
          top_p: generationParams.top_p || 0.95,
          top_k: generationParams.top_k || 50,
          ras_win_len: generationParams.ras_win_len || 7,
          ras_win_max_num_repeat: generationParams.ras_win_max_num_repeat || 2
        },
        {
          headers: this.getAuthHeaders(),
          timeout: this.timeout * texts.length, // 增加超时时间
        }
      );

      return response.data.results;
    } catch (error) {
      console.error('Batch TTS generation error:', error.message);
      throw error;
    }
  }


  /**
   * 检查 TTS 服务健康状态
   * @returns {Promise<Object>}
   */
  async checkHealth() {
    try {
      const response = await axios.get(`${this.ttsServerUrl}/health`, {
        headers: this.getAuthHeaders(),
        timeout: 5000
      });
      
      const health = response.data;
      console.log('TTS service health:', health);
      
      return {
        healthy: health.status === 'healthy' && health.model_loaded,
        model_info: health.model_info,
        gpu_info: health.gpu_info,
        details: health
      };
    } catch (error) {
      console.error('TTS health check failed:', error.message);
      return {
        healthy: false,
        error: error.message
      };
    }
  }

  /**
   * 获取可用的音色
   * @returns {Array}
   */
  getAvailableVoices() {
    // 返回配置的音色列表
    return Object.keys(this.voices).map(voiceId => ({
      id: voiceId,
      name: this.voices[voiceId].name,
      description: this.voices[voiceId].description,
      isDefault: voiceId === this.defaultVoice
    }));
  }

  /**
   * 获取音色详情
   * @param {string} voiceId - 音色ID
   * @returns {Object|null}
   */
  getVoiceDetails(voiceId) {
    return this.voices[voiceId] || null;
  }

  /**
   * 清除访谈音色记录
   * @param {string} interviewId - 访谈ID
   */
  clearInterviewVoice(interviewId) {
    if (interviewId) {
      this.interviewVoices.delete(interviewId);
    }
  }

  /**
   * 清除远程服务器缓存
   * @returns {Promise<Object>}
   */
  async clearRemoteCache() {
    if (!this.enabled) {
      return { message: 'TTS service is disabled' };
    }

    try {
      const response = await axios.delete(
        `${this.ttsServerUrl}/cache/clear`,
        {
          headers: this.getAuthHeaders(),
          timeout: 5000
        }
      );
      return response.data;
    } catch (error) {
      console.error('Failed to clear remote cache:', error.message);
      throw error;
    }
  }

  /**
   * 清除本地缓存
   * @returns {Object}
   */
  clearLocalCache() {
    if (!fs.existsSync(this.cacheDir)) {
      return { message: 'No cache directory found' };
    }

    let count = 0;
    const files = fs.readdirSync(this.cacheDir);
    
    files.forEach(file => {
      if (file.endsWith('.mp3')) {
        fs.unlinkSync(path.join(this.cacheDir, file));
        count++;
      }
    });

    console.log(`Cleared ${count} local audio cache files`);
    return { message: `Cleared ${count} cached audio files` };
  }

  /**
   * 预生成常用语音
   * @param {Array<Object>} texts - 要预生成的文本和音色
   * @returns {Promise<void>}
   */
  async pregenerate(texts) {
    if (!this.enabled) {
      console.log('TTS service is disabled, skipping pregeneration');
      return;
    }

    console.log(`Pregenerating ${texts.length} audio files...`);
    
    for (const item of texts) {
      try {
        await this.textToSpeech(item.text, item.voice || item.voiceId || this.defaultVoice, {
          saveToCache: true,
          use_cache: true
        });
        console.log(`Pregenerated: ${item.text.substring(0, 30)}...`);
      } catch (error) {
        console.error(`Failed to pregenerate: ${item.text.substring(0, 30)}...`, error.message);
      }
    }
    
    console.log('Pregeneration completed');
  }
}

// 创建单例实例
const ttsService = new TTSService();

// 导出服务
module.exports = ttsService;