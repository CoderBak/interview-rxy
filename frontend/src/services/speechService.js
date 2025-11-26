class SpeechService {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.interimResultCallback = null;
    this.finalResultCallback = null;
    this.errorCallback = null;
    this.language = 'zh-CN';
    
    if (this.isSupported()) {
      this.initializeRecognition();
    }
  }
  
  isSupported() {
    return 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
  }
  
  initializeRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.recognition = new SpeechRecognition();
    
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.maxAlternatives = 1;
    this.recognition.lang = this.language;
    
    this.recognition.onresult = (event) => {
      console.log('Speech recognition result event:', event);
      console.log('Result index:', event.resultIndex, 'Results length:', event.results.length);
      
      let interimTranscript = '';
      let finalTranscript = '';
      
      // 在持续识别模式下，我们需要处理所有结果
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0].transcript;
        
        if (result.isFinal) {
          finalTranscript += transcript;
          console.log(`Final result[${i}]: "${transcript}" (confidence: ${result[0].confidence})`);
        } else {
          interimTranscript += transcript;
          console.log(`Interim result[${i}]: "${transcript}"`);
        }
      }
      
      // 只传递当前的临时结果
      if (this.interimResultCallback) {
        this.interimResultCallback(interimTranscript);
      }
      
      // 只传递本次的最终结果（累积在组件中处理）
      if (finalTranscript && this.finalResultCallback) {
        this.finalResultCallback(finalTranscript);
      }
    };
    
    this.recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error, event);
      this.isListening = false;
      
      // Notify callbacks about the error
      if (event.error === 'not-allowed' && this.errorCallback) {
        this.errorCallback('Microphone permission denied');
      } else if (this.errorCallback) {
        this.errorCallback(`Speech recognition error: ${event.error}`);
      }
    };
    
    this.recognition.onend = () => {
      console.log('Speech recognition ended');
      this.isListening = false;
    };
    
    this.recognition.onstart = () => {
      console.log('Speech recognition started');
      this.isListening = true;
    };
  }
  
  setLanguage(language) {
    this.language = language;
    if (this.recognition) {
      this.recognition.lang = language;
    }
  }
  
  setInterimResultCallback(callback) {
    this.interimResultCallback = callback;
  }
  
  setFinalResultCallback(callback) {
    this.finalResultCallback = callback;
  }
  
  setErrorCallback(callback) {
    this.errorCallback = callback;
  }
  
  async start() {
    if (!this.recognition) {
      console.error('Speech recognition not supported');
      return;
    }
    
    // First check/request microphone permissions
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Stop the stream immediately as we just needed to check permissions
      stream.getTracks().forEach(track => track.stop());
      console.log('Microphone permission granted');
    } catch (error) {
      console.error('Microphone permission denied:', error);
      if (this.errorCallback) {
        this.errorCallback('请先授权使用麦克风');
      }
      return;
    }
    
    try {
      this.recognition.start();
      this.isListening = true;
      console.log('Starting speech recognition...');
    } catch (error) {
      console.error('Failed to start speech recognition:', error);
      if (this.errorCallback) {
        this.errorCallback('启动语音识别失败: ' + error.message);
      }
    }
  }
  
  stop() {
    if (this.recognition && this.isListening) {
      this.recognition.stop();
      this.isListening = false;
    }
  }
}

export const speechService = new SpeechService();