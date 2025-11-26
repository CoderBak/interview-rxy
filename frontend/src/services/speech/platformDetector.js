export class PlatformDetector {
  constructor() {
    this.platformInfo = this.detectPlatform();
  }

  detectPlatform() {
    const userAgent = navigator.userAgent.toLowerCase();
    const platform = navigator.platform.toLowerCase();

    const info = {
      isMac: platform.includes('mac') || userAgent.includes('macintosh'),
      isWindows: platform.includes('win') || userAgent.includes('windows'),
      isEdge: userAgent.includes('edge') || userAgent.includes('edg/'),
      isChrome: userAgent.includes('chrome') && !userAgent.includes('edge'),
      isSafari: userAgent.includes('safari') && !userAgent.includes('chrome'),
      isFirefox: userAgent.includes('firefox'),
      userAgent: navigator.userAgent,
      platform: navigator.platform
    };

    console.log('🔍 平台检测结果:', info);
    return info;
  }

  getPlatformInfo() {
    return this.platformInfo;
  }

  isMacOSEdge() {
    return this.platformInfo.isMac && this.platformInfo.isEdge;
  }

  isSecureContext() {
    return window.isSecureContext;
  }

  getContextInfo() {
    return {
      isSecureContext: window.isSecureContext,
      protocol: window.location.protocol,
      hostname: window.location.hostname,
      origin: window.location.origin
    };
  }

  getBrowserName() {
    if (this.platformInfo.isEdge) return 'Edge';
    if (this.platformInfo.isChrome) return 'Chrome';
    if (this.platformInfo.isSafari) return 'Safari';
    if (this.platformInfo.isFirefox) return 'Firefox';
    return 'Unknown';
  }

  getOSName() {
    if (this.platformInfo.isMac) return 'macOS';
    if (this.platformInfo.isWindows) return 'Windows';
    return 'Other';
  }
}