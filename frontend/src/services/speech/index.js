import { PlatformDetector } from './platformDetector';
import { LanguageManager } from './languageManager';
import { TextAccumulator } from './textAccumulator';
import { PermissionManager } from './permissionManager';
import { RecognitionConfig } from './recognitionConfig';
import { ErrorHandler } from './errorHandler';
import { RecognitionEventHandler } from './recognitionEventHandler';
import { DiagnosticService } from './diagnosticService';

export class SpeechService {
  constructor() {
    this.platformDetector = new PlatformDetector();
    this.platformInfo = this.platformDetector.getPlatformInfo();
    
    this.languageManager = new LanguageManager();
    this.textAccumulator = new TextAccumulator();
    this.permissionManager = new PermissionManager();
    this.recognitionConfig = new RecognitionConfig();
    this.errorHandler = new ErrorHandler();
    this.diagnosticService = new DiagnosticService();
    
    this.recognition = null;
    this.eventHandler = null;
    this.isListening = false;
    this.isSupported = false;
    
    this.initializeSpeechRecognition();
  }

  initializeSpeechRecognition() {
    if (!this.platformDetector.isSecureContext()) {
      console.error('⚠️ 安全上下文检测失败！', this.platformDetector.getContextInfo());
      console.warn('警告：当前不在安全上下文中，语音识别可能无法正常工作！');
    }

    if (this.recognitionConfig.isSupported()) {
      this.isSupported = true;
      
      try {
        this.recognition = this.recognitionConfig.createRecognition(this.platformDetector);
        this.languageManager.setupLanguage(this.recognition, this.platformInfo);
        
        this.eventHandler = new RecognitionEventHandler(
          this.textAccumulator,
          this.errorHandler,
          this.platformDetector
        );

        console.log('✅ 语音识别服务初始化成功', this.getStatus());
      } catch (error) {
        console.error('❌ 创建语音识别实例失败:', error);
        this.isSupported = false;
      }
    } else {
      console.warn('当前浏览器不支持语音识别');
    }
  }

  async startListening(options = {}) {
    if (!this.isSupported) {
      throw new Error('语音识别不被支持');
    }

    if (this.isListening) {
      console.warn('⚠️ 语音识别已在运行中');
      return;
    }

    const { continuous = false, append = false, onResult, onError, onEnd } = options;

    console.log('🎤 准备开始语音识别...', { continuous, append });

    this.textAccumulator.setMode(continuous, append);

    if (continuous !== this.recognition.continuous) {
      this.recognitionConfig.updateConfig(this.recognition, { continuous });
    }

    const permission = await this.permissionManager.checkMicrophonePermission(this.platformInfo);
    if (permission.state === 'denied') {
      throw new Error('麦克风权限被拒绝');
    }

    if (permission.state === 'prompt') {
      const granted = await this.permissionManager.requestMicrophonePermission();
      if (!granted) {
        throw new Error('用户拒绝了麦克风权限');
      }
    }

    this.setupEventHandlers({
      onResult,
      onError,
      onEnd,
      onRetry: () => this.retry(),
      onContinue: () => this.continueListening()
    });

    const delays = this.recognitionConfig.getDelayConfig(this.platformDetector);
    
    if (delays.start > 0) {
      console.log(`⏱️ ${this.platformInfo.getBrowserName()} 需要延迟 ${delays.start}ms 启动`);
      await new Promise(resolve => setTimeout(resolve, delays.start));
    }

    try {
      this.recognition.start();
      this.isListening = true;
      console.log('🎙️ 语音识别启动命令已发送');
    } catch (error) {
      this.isListening = false;
      console.error('❌ 启动语音识别失败:', error);
      throw error;
    }
  }

  stopListening() {
    if (!this.isListening) {
      console.warn('⚠️ 语音识别未在运行');
      return;
    }

    console.log('🛑 停止语音识别...');
    
    try {
      this.recognition.stop();
      this.isListening = false;
      this.textAccumulator.setMode(false, false);
    } catch (error) {
      console.error('❌ 停止语音识别时出错:', error);
    }
  }

  abortListening() {
    if (!this.isListening) {
      return;
    }

    console.log('🚫 中止语音识别...');
    
    try {
      this.recognition.abort();
      this.isListening = false;
      this.textAccumulator.clear();
      this.textAccumulator.setMode(false, false);
    } catch (error) {
      console.error('❌ 中止语音识别时出错:', error);
    }
  }

  setupEventHandlers(callbacks) {
    this.eventHandler.setupEventHandlers(this.recognition, {
      ...callbacks,
      onStart: () => {
        console.log('✅ 语音识别已成功启动');
        if (callbacks.onStart) callbacks.onStart();
      },
      onEnd: (data) => {
        this.isListening = false;
        if (callbacks.onEnd) callbacks.onEnd(data);
      }
    });
  }

  async retry() {
    console.log('🔄 重试语音识别...');
    
    const delays = this.recognitionConfig.getDelayConfig(this.platformDetector);
    await new Promise(resolve => setTimeout(resolve, delays.retry));
    
    if (!this.isListening && this.textAccumulator.getMode().continuous) {
      this.continueListening();
    }
  }

  continueListening() {
    if (this.textAccumulator.getMode().continuous) {
      console.log('🔄 继续语音识别...');
      
      try {
        this.recognition.start();
        this.isListening = true;
      } catch (error) {
        console.error('❌ 继续语音识别失败:', error);
        setTimeout(() => this.continueListening(), 1000);
      }
    }
  }

  setLanguage(language) {
    return this.languageManager.setLanguage(this.recognition, language);
  }

  getCurrentLanguage() {
    return this.languageManager.getCurrentLanguage(this.recognition);
  }

  getSupportedLanguages() {
    return this.languageManager.getSupportedLanguages();
  }

  setInterimResultCallback(callback) {
    this.textAccumulator.setInterimResultCallback(callback);
  }

  getAccumulatedText() {
    return this.textAccumulator.getText();
  }

  clearAccumulatedText() {
    this.textAccumulator.clear();
  }

  async checkMicrophonePermission() {
    return this.permissionManager.checkMicrophonePermission(this.platformInfo);
  }

  async requestMicrophonePermission() {
    return this.permissionManager.requestMicrophonePermission();
  }

  async performDiagnostics() {
    return this.diagnosticService.performDiagnostics(this);
  }

  getStatus() {
    return this.diagnosticService.getStatus(this);
  }

  getMicrophoneGuidance() {
    return this.permissionManager.getPermissionGuidance(this.platformInfo);
  }

  isAvailable() {
    return this.isSupported && !this.isListening;
  }
}

export default new SpeechService();