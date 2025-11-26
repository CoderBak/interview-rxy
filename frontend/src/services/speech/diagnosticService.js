export class DiagnosticService {
  constructor() {
    this.diagnosticResults = {};
  }

  async performDiagnostics(speechService) {
    console.log('🔍 开始语音识别诊断...');
    
    const results = {
      timestamp: new Date().toISOString(),
      platform: this.getPlatformDiagnostics(speechService.platformInfo),
      browser: this.getBrowserDiagnostics(),
      speechAPI: await this.getSpeechAPIDiagnostics(),
      permissions: await this.getPermissionDiagnostics(speechService.permissionManager),
      recognition: this.getRecognitionDiagnostics(speechService.recognition),
      recommendations: []
    };

    results.recommendations = this.generateRecommendations(results);
    this.diagnosticResults = results;

    console.log('📊 诊断结果:', results);
    return results;
  }

  getPlatformDiagnostics(platformInfo) {
    return {
      os: platformInfo.getOSName(),
      browser: platformInfo.getBrowserName(),
      userAgent: platformInfo.userAgent,
      platform: platformInfo.platform,
      isMacOSEdge: platformInfo.isMacOSEdge(),
      isSecureContext: platformInfo.isSecureContext(),
      contextInfo: platformInfo.getContextInfo()
    };
  }

  getBrowserDiagnostics() {
    return {
      language: navigator.language,
      languages: navigator.languages,
      onLine: navigator.onLine,
      cookieEnabled: navigator.cookieEnabled,
      doNotTrack: navigator.doNotTrack,
      hardwareConcurrency: navigator.hardwareConcurrency,
      maxTouchPoints: navigator.maxTouchPoints
    };
  }

  async getSpeechAPIDiagnostics() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    return {
      supported: !!SpeechRecognition,
      prefixed: !window.SpeechRecognition && !!window.webkitSpeechRecognition,
      grammarList: !!(window.SpeechGrammarList || window.webkitSpeechGrammarList),
      speechSynthesis: !!window.speechSynthesis,
      mediaDevices: !!navigator.mediaDevices,
      getUserMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    };
  }

  async getPermissionDiagnostics(permissionManager) {
    const diagnostics = {
      permissionsAPI: !!navigator.permissions,
      currentStatus: permissionManager.getPermissionStatus()
    };

    if (navigator.permissions) {
      try {
        const permission = await navigator.permissions.query({ name: 'microphone' });
        diagnostics.queryResult = permission.state;
      } catch (error) {
        diagnostics.queryError = error.message;
      }
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      diagnostics.audioInputDevices = devices
        .filter(device => device.kind === 'audioinput')
        .map(device => ({
          deviceId: device.deviceId ? '***' : 'none',
          label: device.label || 'Unnamed device',
          groupId: device.groupId ? '***' : 'none'
        }));
    } catch (error) {
      diagnostics.enumerateError = error.message;
    }

    return diagnostics;
  }

  getRecognitionDiagnostics(recognition) {
    if (!recognition) {
      return { initialized: false };
    }

    return {
      initialized: true,
      continuous: recognition.continuous,
      interimResults: recognition.interimResults,
      maxAlternatives: recognition.maxAlternatives,
      lang: recognition.lang,
      grammars: !!recognition.grammars,
      serviceURI: recognition.serviceURI || 'default'
    };
  }

  generateRecommendations(results) {
    const recommendations = [];

    if (!results.platform.isSecureContext) {
      recommendations.push({
        severity: 'high',
        message: '请使用HTTPS或localhost访问以启用语音识别',
        action: '切换到安全上下文'
      });
    }

    if (results.platform.isMacOSEdge) {
      recommendations.push({
        severity: 'medium',
        message: 'macOS Edge可能需要特殊配置',
        action: '确保已授予麦克风权限并重启浏览器'
      });
    }

    if (!results.permissions.currentStatus || results.permissions.currentStatus === 'denied') {
      recommendations.push({
        severity: 'high',
        message: '麦克风权限未授予',
        action: '在浏览器设置中允许麦克风访问'
      });
    }

    if (!results.permissions.audioInputDevices || results.permissions.audioInputDevices.length === 0) {
      recommendations.push({
        severity: 'high',
        message: '未检测到音频输入设备',
        action: '请连接麦克风设备'
      });
    }

    return recommendations;
  }

  async diagnoseMacOSEdge() {
    console.log('🍎 开始 macOS Edge 专项诊断...');
    
    const diagnostics = {
      timestamp: new Date().toISOString(),
      tests: []
    };

    const tests = [
      {
        name: '语音识别API可用性',
        test: () => !!(window.SpeechRecognition || window.webkitSpeechRecognition)
      },
      {
        name: '安全上下文',
        test: () => window.isSecureContext
      },
      {
        name: '媒体设备API',
        test: () => !!navigator.mediaDevices
      },
      {
        name: '麦克风权限API',
        test: async () => {
          try {
            await navigator.permissions.query({ name: 'microphone' });
            return true;
          } catch {
            return false;
          }
        }
      }
    ];

    for (const testCase of tests) {
      try {
        const result = await testCase.test();
        diagnostics.tests.push({
          name: testCase.name,
          passed: result,
          error: null
        });
      } catch (error) {
        diagnostics.tests.push({
          name: testCase.name,
          passed: false,
          error: error.message
        });
      }
    }

    return diagnostics;
  }

  getStatus(speechService) {
    return {
      isSupported: speechService.isSupported,
      isListening: speechService.isListening,
      platform: speechService.platformDetector.getBrowserName() + ' on ' + speechService.platformDetector.getOSName(),
      language: speechService.languageManager.getCurrentLanguage(speechService.recognition),
      mode: speechService.textAccumulator.getMode(),
      lastDiagnostic: this.diagnosticResults.timestamp || null
    };
  }

  generateReport() {
    if (!this.diagnosticResults.timestamp) {
      return 'No diagnostic data available. Run diagnostics first.';
    }

    const report = [
      '=== 语音识别诊断报告 ===',
      `时间: ${this.diagnosticResults.timestamp}`,
      '',
      '### 平台信息',
      `操作系统: ${this.diagnosticResults.platform.os}`,
      `浏览器: ${this.diagnosticResults.platform.browser}`,
      `安全上下文: ${this.diagnosticResults.platform.isSecureContext ? '是' : '否'}`,
      '',
      '### API支持',
      `语音识别: ${this.diagnosticResults.speechAPI.supported ? '支持' : '不支持'}`,
      `媒体设备: ${this.diagnosticResults.speechAPI.mediaDevices ? '支持' : '不支持'}`,
      '',
      '### 权限状态',
      `当前状态: ${this.diagnosticResults.permissions.currentStatus || '未知'}`,
      `音频设备数: ${this.diagnosticResults.permissions.audioInputDevices?.length || 0}`,
      '',
      '### 建议'
    ];

    this.diagnosticResults.recommendations.forEach((rec, index) => {
      report.push(`${index + 1}. [${rec.severity.toUpperCase()}] ${rec.message}`);
      report.push(`   操作: ${rec.action}`);
    });

    return report.join('\\n');
  }
}