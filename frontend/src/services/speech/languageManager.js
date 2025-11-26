export class LanguageManager {
  constructor() {
    this.supportedLanguages = {
      'zh-CN': '中文(简体)',
      'zh-TW': '中文(繁體)',
      'en-US': 'English (US)',
      'en-GB': 'English (UK)',
      'ja-JP': '日本語',
      'ko-KR': '한국어',
      'es-ES': 'Español',
      'fr-FR': 'Français',
      'de-DE': 'Deutsch',
      'ru-RU': 'Русский'
    };

    this.fallbackChain = {
      'zh': ['zh-CN', 'zh-TW', 'en-US'],
      'en': ['en-US', 'en-GB'],
      'default': ['en-US', 'zh-CN']
    };
  }

  setupLanguage(recognition, platformInfo) {
    const browserLang = navigator.language || navigator.userLanguage || 'zh-CN';
    
    console.log('🌐 检测到浏览器语言:', browserLang);
    console.log('🌐 平台信息:', platformInfo);

    if (platformInfo.isMac && platformInfo.isEdge) {
      console.log('🍎 macOS Edge 检测到，使用特殊语言处理策略');
      
      const preferredLang = this.getPreferredLanguage(browserLang, platformInfo);
      
      try {
        recognition.lang = preferredLang;
        console.log(`✅ macOS Edge: 设置语言为 ${preferredLang}`);
      } catch (error) {
        console.warn('设置首选语言失败，尝试备用语言', error);
        this.tryFallbackLanguage(recognition, platformInfo, preferredLang);
      }
    } else {
      try {
        recognition.lang = browserLang;
        console.log(`✅ 设置语言为: ${browserLang}`);
      } catch (error) {
        console.warn('设置浏览器语言失败，使用默认语言', error);
        recognition.lang = 'zh-CN';
      }
    }
  }

  getPreferredLanguage(browserLang, platformInfo) {
    if (browserLang.startsWith('zh')) {
      return platformInfo.isFirefox ? 'zh-CN' : browserLang;
    }
    
    return this.supportedLanguages[browserLang] ? browserLang : 'en-US';
  }

  tryFallbackLanguage(recognition, platformInfo, failedLang) {
    console.log(`🔄 尝试语言回退策略，失败的语言: ${failedLang}`);

    const langPrefix = failedLang.split('-')[0];
    const fallbackList = this.fallbackChain[langPrefix] || this.fallbackChain.default;

    for (const fallbackLang of fallbackList) {
      if (fallbackLang === failedLang) continue;
      
      try {
        recognition.lang = fallbackLang;
        console.log(`✅ 成功设置回退语言: ${fallbackLang}`);
        return true;
      } catch (error) {
        console.warn(`❌ 设置回退语言 ${fallbackLang} 失败:`, error);
      }
    }

    console.error('⚠️ 所有语言设置都失败了，使用浏览器默认值');
    return false;
  }

  setLanguage(recognition, language) {
    if (!this.supportedLanguages[language]) {
      throw new Error(`不支持的语言: ${language}`);
    }

    try {
      recognition.lang = language;
      console.log(`✅ 语言已切换至: ${language}`);
      return true;
    } catch (error) {
      console.error('❌ 设置语言失败:', error);
      throw error;
    }
  }

  getCurrentLanguage(recognition) {
    return recognition?.lang || navigator.language || 'zh-CN';
  }

  getSupportedLanguages() {
    return { ...this.supportedLanguages };
  }

  validateLanguage(language) {
    return !!this.supportedLanguages[language];
  }

  getLanguageDisplayName(langCode) {
    return this.supportedLanguages[langCode] || langCode;
  }
}