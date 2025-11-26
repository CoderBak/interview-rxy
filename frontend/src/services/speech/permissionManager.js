export class PermissionManager {
  constructor() {
    this.permissionStatus = null;
  }

  async checkMicrophonePermission(platformInfo) {
    console.log('🎤 检查麦克风权限...');

    if (!navigator.permissions) {
      console.warn('⚠️ 浏览器不支持 Permissions API，跳过权限检查');
      return { state: 'prompt' };
    }

    try {
      const permission = await navigator.permissions.query({ name: 'microphone' });
      this.permissionStatus = permission.state;
      
      console.log('🎤 麦克风权限状态:', permission.state);
      
      permission.addEventListener('change', () => {
        console.log('🎤 麦克风权限状态变更:', permission.state);
        this.permissionStatus = permission.state;
      });

      return permission;
    } catch (error) {
      console.error('❌ 检查麦克风权限失败:', error);
      
      if (platformInfo.isMac && platformInfo.isEdge) {
        console.log('🍎 macOS Edge: 权限API可能不完全支持，尝试直接请求');
      }
      
      return { state: 'prompt' };
    }
  }

  async requestMicrophonePermission() {
    console.log('🎤 请求麦克风权限...');
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      stream.getTracks().forEach(track => track.stop());
      
      console.log('✅ 麦克风权限已授予');
      this.permissionStatus = 'granted';
      return true;
    } catch (error) {
      console.error('❌ 获取麦克风权限失败:', error);
      this.permissionStatus = 'denied';
      
      return false;
    }
  }

  getPermissionGuidance(platformInfo) {
    const guidance = {
      general: [
        '请确保已授予麦克风访问权限',
        '检查浏览器地址栏是否有麦克风图标',
        '确保没有其他应用占用麦克风'
      ]
    };

    if (platformInfo.isMac) {
      guidance.mac = [
        '打开系统偏好设置 > 安全性与隐私 > 隐私 > 麦克风',
        `确保 ${platformInfo.isEdge ? 'Microsoft Edge' : '您的浏览器'} 已被勾选`,
        '如果修改了权限，请重启浏览器'
      ];
    }

    if (platformInfo.isWindows) {
      guidance.windows = [
        '打开设置 > 隐私 > 麦克风',
        '确保"允许应用访问麦克风"已开启',
        `确保 ${platformInfo.isEdge ? 'Microsoft Edge' : '您的浏览器'} 在允许列表中`
      ];
    }

    if (platformInfo.isEdge) {
      guidance.edge = [
        '在地址栏点击锁形图标或信息图标',
        '找到"麦克风"设置并选择"允许"',
        '刷新页面后重试'
      ];
    }

    return guidance;
  }

  handlePermissionError(error, platformInfo) {
    const errorMessages = {
      NotAllowedError: '用户拒绝了麦克风访问权限',
      NotFoundError: '未找到麦克风设备',
      NotReadableError: '麦克风被其他应用占用',
      OverconstrainedError: '麦克风配置要求无法满足',
      SecurityError: '安全限制阻止了麦克风访问'
    };

    const message = errorMessages[error.name] || '未知的权限错误';
    const guidance = this.getPermissionGuidance(platformInfo);

    return {
      error: error.name,
      message,
      guidance,
      recoverable: error.name !== 'NotFoundError'
    };
  }

  getPermissionStatus() {
    return this.permissionStatus;
  }

  isPermissionGranted() {
    return this.permissionStatus === 'granted';
  }

  async waitForPermission(timeout = 10000) {
    const startTime = Date.now();
    
    while (Date.now() - startTime < timeout) {
      if (this.isPermissionGranted()) {
        return true;
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    return false;
  }
}