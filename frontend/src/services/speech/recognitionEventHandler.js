export class RecognitionEventHandler {
  constructor(textAccumulator, errorHandler, platformInfo) {
    this.textAccumulator = textAccumulator;
    this.errorHandler = errorHandler;
    this.platformInfo = platformInfo;
    this.callbacks = {};
    this.isProcessing = false;
  }

  setupEventHandlers(recognition, callbacks) {
    this.callbacks = callbacks;

    recognition.onstart = () => this.handleStart();
    recognition.onresult = (event) => this.handleResult(event);
    recognition.onerror = (event) => this.handleError(event);
    recognition.onend = () => this.handleEnd();
    recognition.onspeechstart = () => this.handleSpeechStart();
    recognition.onspeechend = () => this.handleSpeechEnd();
    recognition.onaudiostart = () => this.handleAudioStart();
    recognition.onaudioend = () => this.handleAudioEnd();
    recognition.onnomatch = () => this.handleNoMatch();
  }

  handleStart() {
    console.log('🎙️ 语音识别已启动');
    this.isProcessing = true;
    
    if (this.callbacks.onStart) {
      this.callbacks.onStart();
    }
  }

  handleResult(event) {
    console.log('📝 收到识别结果:', event);

    let finalTranscript = '';
    let interimTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result[0].transcript;

      if (result.isFinal) {
        finalTranscript += transcript;
      } else {
        interimTranscript += transcript;
      }
    }

    if (finalTranscript) {
      console.log('✅ 最终结果:', finalTranscript);
      
      const accumulatedText = this.textAccumulator.addText(finalTranscript, true);
      
      if (this.callbacks.onResult) {
        this.callbacks.onResult({
          transcript: finalTranscript,
          isFinal: true,
          accumulated: accumulatedText,
          confidence: event.results[event.resultIndex][0].confidence || 1
        });
      }

      this.errorHandler.resetErrorCount();
    } else if (interimTranscript) {
      console.log('🔄 中间结果:', interimTranscript);
      
      // Trigger the text accumulator's interim result callback
      this.textAccumulator.triggerInterimResult(interimTranscript);
      
      if (this.callbacks.onInterimResult) {
        this.callbacks.onInterimResult({
          transcript: interimTranscript,
          isFinal: false
        });
      }
    }
  }

  handleError(event) {
    const errorInfo = this.errorHandler.handleRecognitionError(event, this.platformInfo);
    
    if (this.callbacks.onError) {
      this.callbacks.onError({
        ...errorInfo,
        originalError: event
      });
    }

    if (errorInfo.shouldRetry && this.callbacks.onRetry) {
      setTimeout(() => {
        this.callbacks.onRetry(errorInfo);
      }, errorInfo.retryDelay);
    }
  }

  handleEnd() {
    console.log('🛑 语音识别已结束');
    this.isProcessing = false;

    const mode = this.textAccumulator.getMode();
    
    if (mode.continuous && this.callbacks.onContinue) {
      console.log('🔄 持续模式，准备重新开始...');
      setTimeout(() => {
        this.callbacks.onContinue();
      }, 100);
    } else if (this.callbacks.onEnd) {
      this.callbacks.onEnd({
        accumulated: this.textAccumulator.getText(),
        mode
      });
    }
  }

  handleSpeechStart() {
    console.log('🗣️ 检测到语音开始');
    
    if (this.callbacks.onSpeechStart) {
      this.callbacks.onSpeechStart();
    }
  }

  handleSpeechEnd() {
    console.log('🤐 语音结束');
    
    if (this.callbacks.onSpeechEnd) {
      this.callbacks.onSpeechEnd();
    }
  }

  handleAudioStart() {
    console.log('🔊 音频捕获开始');
    
    if (this.callbacks.onAudioStart) {
      this.callbacks.onAudioStart();
    }
  }

  handleAudioEnd() {
    console.log('🔇 音频捕获结束');
    
    if (this.callbacks.onAudioEnd) {
      this.callbacks.onAudioEnd();
    }
  }

  handleNoMatch() {
    console.log('❓ 无法识别语音');
    
    if (this.callbacks.onNoMatch) {
      this.callbacks.onNoMatch();
    }
  }

  isActive() {
    return this.isProcessing;
  }

  clearCallbacks() {
    this.callbacks = {};
  }
}