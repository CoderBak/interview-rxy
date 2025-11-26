import config from '../../config';

export class RecognitionConfig {
  constructor() {
    this.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  }

  isSupported() {
    return !!this.SpeechRecognition;
  }

  createRecognition(platformInfo) {
    if (!this.isSupported()) {
      throw new Error('Speech recognition not supported');
    }

    try {
      const recognition = new this.SpeechRecognition();
      this.configureRecognition(recognition, platformInfo);
      return recognition;
    } catch (error) {
      console.error('❌ 创建语音识别实例失败:', error);
      throw error;
    }
  }

  configureRecognition(recognition, platformInfo, options = {}) {
    const defaultConfig = this.getDefaultConfig(platformInfo);
    const finalConfig = { ...defaultConfig, ...options };

    recognition.continuous = finalConfig.continuous;
    recognition.interimResults = finalConfig.interimResults;
    recognition.maxAlternatives = finalConfig.maxAlternatives;

    this.applyPlatformOptimizations(recognition, platformInfo);

    console.log('✅ 语音识别配置完成', {
      平台: `${platformInfo.getOSName()} ${platformInfo.getBrowserName()}`,
      配置: finalConfig
    });
  }

  getDefaultConfig(platformInfo) {
    if (platformInfo.isMacOSEdge()) {
      return {
        continuous: false,
        interimResults: false,
        maxAlternatives: 1
      };
    }

    return {
      continuous: false,
      interimResults: true,
      maxAlternatives: 1
    };
  }

  applyPlatformOptimizations(recognition, platformInfo) {
    if (platformInfo.isMacOSEdge()) {
      console.log('🍎 应用 macOS Edge 优化配置');
      
      recognition.grammars = undefined;
      
      if (recognition.serviceURI) {
        recognition.serviceURI = '';
      }
    }
  }

  updateConfig(recognition, updates) {
    Object.keys(updates).forEach(key => {
      if (key in recognition) {
        recognition[key] = updates[key];
      }
    });
  }

  getRecognitionInfo(recognition) {
    if (!recognition) return null;

    return {
      continuous: recognition.continuous,
      interimResults: recognition.interimResults,
      maxAlternatives: recognition.maxAlternatives,
      lang: recognition.lang,
      grammars: recognition.grammars,
      serviceURI: recognition.serviceURI
    };
  }

  getDelayConfig(platformInfo) {
    const delays = config.speech.delays;

    if (platformInfo.isMacOSEdge()) {
      return {
        start: delays.macOSEdgeStart,
        retry: delays.retryBase.macOSEdge,
        permission: delays.permissionCheck
      };
    }

    return {
      start: 0,
      retry: delays.retryBase.default,
      permission: delays.permissionCheck
    };
  }
}