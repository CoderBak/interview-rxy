<template>
  <div class="voice-mode-container">
    <!-- Two Column Layout -->
    <div class="voice-layout">
      <!-- Left Column: Dialog History -->
      <div class="left-column">
        <div class="dialog-header">
          <h3><MessageOutlined /> 对话历史</h3>
          <a-button
            type="text"
            @click="scrollToBottom"
            size="small"
          >
            <template #icon><VerticalAlignBottomOutlined /></template>
            滚动到底部
          </a-button>
        </div>
        
        <div class="dialog-history" ref="dialogContainer">
          <a-timeline>
            <a-timeline-item
              v-for="(item, index) in dialogHistory"
              :key="index"
              :color="item.role === 'interviewer' ? 'blue' : 'green'"
            >
              <template #dot>
                <RobotOutlined v-if="item.role === 'interviewer'" />
                <UserOutlined v-else />
              </template>
              <div class="message">
                <div class="message-header">
                  <a-tag :color="item.role === 'interviewer' ? 'blue' : 'green'">
                    {{ item.role === 'interviewer' ? 'AI 访谈员' : '您' }}
                  </a-tag>
                  <a-typography-text type="secondary" style="font-size: 12px">
                    {{ formatTime(item.timestamp) }}
                  </a-typography-text>
                </div>
                <a-typography-paragraph class="message-content">
                  {{ item.content }}
                </a-typography-paragraph>
              </div>
            </a-timeline-item>

            <!-- AI Thinking/Speaking Indicator in Timeline -->
            <a-timeline-item v-if="isAIThinking || isAISpeaking" color="blue">
              <template #dot>
                <LoadingOutlined spin />
              </template>
              <div class="message interviewer thinking">
                <a-space>
                  <LoadingOutlined spin />
                  <a-typography-text type="secondary">
                    {{ isAISpeaking ? 'AI 正在说话...' : 'AI 正在思考回复...' }}
                  </a-typography-text>
                </a-space>
              </div>
            </a-timeline-item>
          </a-timeline>
        </div>
      </div>

      <!-- Right Column: Voice Controls and Current Status -->
      <div class="right-column">
        <!-- AI Status Card -->
        <div class="status-card">
          <div class="status-card-header">
            <div class="ai-avatar-container">
              <div class="ai-avatar" :class="{ 'thinking': isAIThinking, 'speaking': isAISpeaking, 'listening': isListening }">
                <div class="avatar-inner">
                  <SoundOutlined v-if="isListening || isAISpeaking" />
                  <AudioOutlined v-else />
                </div>
                <div class="avatar-ring"></div>
                <div class="avatar-ring-2"></div>
              </div>
            </div>
            
            <div class="status-info">
              <div class="status-title">
                <span v-if="isListening">正在聆听您说话</span>
                <span v-else-if="isAIThinking">AI 正在思考</span>
                <span v-else-if="isAISpeaking">AI 正在回复</span>
                <span v-else-if="currentQuestion">等待您的回答</span>
                <span v-else>准备就绪</span>
              </div>
              <div class="status-subtitle">
                <span v-if="isListening" class="recording-time">
                  <span class="recording-dot"></span> 录音中
                </span>
                <span v-else-if="isAIThinking">
                  正在分析您的回答...
                </span>
                <span v-else-if="isAISpeaking">
                  请聆听 AI 的问题
                </span>
                <span v-else-if="autoRecord">
                  <CheckCircleOutlined style="color: #52c41a" /> 自动对话模式已开启
                </span>
              </div>
            </div>
          </div>

          <!-- Voice Visualization -->
          <div class="voice-wave-container">
            <canvas ref="visualizer" class="voice-wave"></canvas>
            <div v-if="isListening" class="wave-overlay">
              <div class="wave-bar" v-for="i in 5" :key="i"></div>
            </div>
          </div>
        </div>

        <!-- Current Question Card -->
        <div v-if="currentQuestion" class="question-card">
          <div class="question-card-header">
            <QuestionCircleOutlined />
            <span>当前问题</span>
          </div>
          <div class="question-content">
            {{ currentQuestion }}
          </div>
        </div>

        <!-- Voice Control Center -->
        <div class="control-center">
          <div class="control-button-container">
            <div class="control-button-wrapper">
              <a-button
                :type="isListening ? 'danger' : 'primary'"
                shape="circle"
                :icon="h(isListening ? StopOutlined : AudioOutlined)"
                @click="toggleRecording"
                :disabled="isAIThinking || isAISpeaking"
                :class="{ 'voice-button': true, 'recording': isListening, 'pulse': isListening && autoRecord }"
              />
              <div class="button-hint">
                <span v-if="isListening && autoRecord">说完后会自动停止</span>
                <span v-else-if="isListening">点击停止</span>
                <span v-else-if="autoRecord && !isAIThinking && !isAISpeaking">
                  <LoadingOutlined spin /> 等待开始
                </span>
                <span v-else>点击说话</span>
              </div>
            </div>
          </div>

          <!-- Real-time Transcript -->
          <div v-if="transcript" class="transcript-card">
            <div class="transcript-header">
              <div class="transcript-indicator">
                <span class="indicator-dot" :class="{ 'active': isListening }"></span>
                {{ isListening ? '正在识别' : '识别结果' }}
              </div>
            </div>
            <div class="transcript-content">
              <span class="final-text">{{ finalTranscript }}</span>
              <span class="interim-text">{{ interimTranscript }}</span>
            </div>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="action-section">
          <a-space direction="vertical" style="width: 100%">
            <a-button block @click="switchToTextMode">
              <template #icon><SwapOutlined /></template>
              切换到文字模式
            </a-button>
            <a-popconfirm
              title="确认结束访谈"
              description="您确定要结束本次访谈吗？"
              @confirm="() => $emit('end-interview')"
              okText="确定结束"
              cancelText="继续访谈"
              okType="danger"
            >
              <a-button danger block>
                <template #icon><PoweroffOutlined /></template>
                结束访谈
              </a-button>
            </a-popconfirm>
          </a-space>
        </div>
      </div>
    </div>

    <!-- Audio Player (hidden) -->
    <audio ref="audioPlayer" @ended="onAudioEnded" />
  </div>
</template>

<script>
import { ref, h, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { message, Modal } from 'ant-design-vue';
import {
  AudioOutlined,
  SoundOutlined,
  StopOutlined,
  QuestionCircleOutlined,
  UserOutlined,
  RobotOutlined,
  SwapOutlined,
  PoweroffOutlined,
  PhoneOutlined,
  MessageOutlined,
  VerticalAlignBottomOutlined,
  LoadingOutlined,
  CheckCircleOutlined
} from '@ant-design/icons-vue';

export default {
  name: 'VoiceMode',
  components: {
    AudioOutlined,
    SoundOutlined,
    StopOutlined, // eslint-disable-line vue/no-unused-components
    QuestionCircleOutlined,
    UserOutlined,
    RobotOutlined,
    SwapOutlined,
    PoweroffOutlined,
    PhoneOutlined, // eslint-disable-line vue/no-unused-components
    MessageOutlined,
    VerticalAlignBottomOutlined,
    LoadingOutlined,
    CheckCircleOutlined
  },
  props: {
    currentQuestion: {
      type: String,
      default: null
    },
    dialogHistory: {
      type: Array,
      default: () => []
    },
    isAIThinking: {
      type: Boolean,
      default: false
    },
    interviewId: {
      type: String,
      required: true
    },
    autoRecord: {
      type: Boolean,
      default: true  // 默认开启自动录音（打电话模式）
    },
    isCompleted: {
      type: Boolean,
      default: false
    },
    interviewerStyle: {
      type: String,
      default: 'friendly'
    },
    voiceId: {
      type: String,
      default: null
    }
  },
  emits: ['submit-response', 'switch-mode', 'end-interview'],
  setup(props, { emit }) {
    // 状态
    const isListening = ref(false);
    const isAISpeaking = ref(false);
    const transcript = ref('');
    const finalTranscript = ref('');  // 累积的最终文本
    const interimTranscript = ref(''); // 临时文本
    const recognition = ref(null);
    const audioPlayer = ref(null);
    const visualizer = ref(null);
    const audioContext = ref(null);
    const analyser = ref(null);
    const animationId = ref(null);
    const silenceTimer = ref(null);
    const lastSpeechTime = ref(null);
    const dialogContainer = ref(null);
    
    // 初始化语音识别
    const initSpeechRecognition = () => {
      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        message.error('您的浏览器不支持语音识别功能');
        return false;
      }
      
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognition.value = new SpeechRecognition();
      recognition.value.continuous = true;
      recognition.value.interimResults = true;
      recognition.value.lang = 'zh-CN';
      
      recognition.value.onstart = () => {
        console.log('Speech recognition started');
        finalTranscript.value = '';
        interimTranscript.value = '';
        transcript.value = '';
        initAudioVisualization();
      };
      
      recognition.value.onresult = (event) => {
        let interim = '';
        let newFinal = '';
        
        // 处理所有结果
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            newFinal += result[0].transcript;
          } else {
            interim += result[0].transcript;
          }
        }
        
        // 如果有新的最终结果，累积到 finalTranscript
        if (newFinal) {
          finalTranscript.value += newFinal;
        }
        
        // 更新临时文本
        interimTranscript.value = interim;
        
        // 更新显示的完整文本（最终文本 + 临时文本）
        transcript.value = finalTranscript.value + interimTranscript.value;
        
        // 更新最后说话时间
        if (newFinal || interim) {
          lastSpeechTime.value = Date.now();
        }
        
        // 自动停止录音（在检测到静音后）
        if (props.autoRecord && finalTranscript.value.trim()) {
          // 清除之前的定时器
          if (silenceTimer.value) {
            clearTimeout(silenceTimer.value);
          }
          
          // 设置新的静音检测定时器（1.5秒没说话就自动停止）
          silenceTimer.value = setTimeout(() => {
            if (isListening.value && finalTranscript.value.trim()) {
              console.log('检测到静音，自动停止录音...');
              stopRecording();
            }
          }, 1500); // 缩短到1.5秒，更自然
        }
      };
      
      recognition.value.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        message.error('语音识别出错: ' + event.error);
        isListening.value = false;
      };
      
      recognition.value.onend = () => {
        console.log('Speech recognition ended, final transcript:', finalTranscript.value);
        isListening.value = false;
        stopVisualization();
        
        // 清除静音定时器
        if (silenceTimer.value) {
          clearTimeout(silenceTimer.value);
          silenceTimer.value = null;
        }
        
        // 自动提交并继续对话（打电话模式）
        if (finalTranscript.value.trim() && props.autoRecord && !props.isAIThinking) {
          console.log('Auto-submitting response:', finalTranscript.value);
          
          // 显示用户说的内容一段时间再提交
          transcript.value = finalTranscript.value;
          
          // 延迟提交，让用户看到自己说了什么
          setTimeout(() => {
            if (!isListening.value && !props.isAIThinking) {
              submitResponse();
            }
          }, 500); // 延迟500ms提交
        } else if (!finalTranscript.value.trim() && props.autoRecord) {
          // 如果没有识别到内容，显示提示
          transcript.value = '';
          console.log('No speech detected, waiting for next input');
        }
      };
      
      return true;
    };
    
    // 初始化音频可视化
    const initAudioVisualization = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioContext.value = new (window.AudioContext || window.webkitAudioContext)();
        analyser.value = audioContext.value.createAnalyser();
        const source = audioContext.value.createMediaStreamSource(stream);
        source.connect(analyser.value);
        
        analyser.value.fftSize = 256;
        const bufferLength = analyser.value.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        const canvas = visualizer.value;
        if (!canvas) return;
        
        // Set canvas actual size to match its display size
        canvas.width = canvas.offsetWidth || 400;
        canvas.height = canvas.offsetHeight || 60;
        
        const canvasCtx = canvas.getContext('2d');
        
        const draw = () => {
          animationId.value = requestAnimationFrame(draw);
          
          analyser.value.getByteFrequencyData(dataArray);
          
          canvasCtx.fillStyle = 'rgb(248, 249, 250)';
          canvasCtx.fillRect(0, 0, canvas.width, canvas.height);
          
          const barWidth = (canvas.width / bufferLength) * 2.5;
          let barHeight;
          let x = 0;
          
          for (let i = 0; i < bufferLength; i++) {
            barHeight = dataArray[i] / 2;
            
            canvasCtx.fillStyle = `rgb(24, 144, 255)`;
            canvasCtx.fillRect(x, canvas.height - barHeight / 2, barWidth, barHeight);
            
            x += barWidth + 1;
          }
        };
        
        draw();
      } catch (error) {
        console.error('Failed to initialize audio visualization:', error);
      }
    };
    
    // 停止可视化
    const stopVisualization = () => {
      if (animationId.value) {
        cancelAnimationFrame(animationId.value);
        animationId.value = null;
      }
      
      if (audioContext.value) {
        audioContext.value.close();
        audioContext.value = null;
      }
      
      // 清空画布
      const canvas = visualizer.value;
      if (canvas) {
        const canvasCtx = canvas.getContext('2d');
        canvasCtx.fillStyle = 'rgb(245, 245, 245)';
        canvasCtx.fillRect(0, 0, canvas.width, canvas.height);
      }
    };
    
    // 切换录音
    const toggleRecording = () => {
      if (isListening.value) {
        stopRecording();
      } else {
        startRecording();
      }
    };
    
    // 开始录音
    const startRecording = () => {
      if (!recognition.value) {
        if (!initSpeechRecognition()) {
          return;
        }
      }
      
      isListening.value = true;
      recognition.value.start();
    };
    
    // 停止录音
    const stopRecording = () => {
      console.log('Stopping recording...');
      
      // 清除静音定时器
      if (silenceTimer.value) {
        clearTimeout(silenceTimer.value);
        silenceTimer.value = null;
      }
      
      if (recognition.value) {
        recognition.value.stop();
      }
      isListening.value = false;
    };
    
    // 提交回答
    const submitResponse = async () => {
      const responseText = finalTranscript.value.trim() || transcript.value.trim();
      
      if (!responseText) {
        message.warning('请说出您的回答');
        return;
      }
      
      console.log('Submitting response to parent:', responseText);
      
      // 保存当前文本，等AI响应后再清空
      const submittedText = responseText;
      
      // 提交给父组件
      emit('submit-response', responseText);
      
      // 延迟清空文本，让用户能看到自己说了什么
      setTimeout(() => {
        // 只有在文本没有变化的情况下才清空（防止新的语音输入被清空）
        if (finalTranscript.value === submittedText || transcript.value === submittedText) {
          transcript.value = '';
          finalTranscript.value = '';
          interimTranscript.value = '';
        }
      }, 1000); // 延迟1秒清空
    };
    
    // 播放 AI 语音
    const playAIResponse = async (text) => {
      try {
        isAISpeaking.value = true;
        
        // 调用 TTS API - 使用选定的voiceId
        const response = await fetch('/api/tts/generate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            text: text,
            voiceId: props.voiceId  // 使用用户选择的音色
          })
        });
        
        // 检查响应内容类型
        const contentType = response.headers.get('content-type');
        
        // 如果是音频内容，即使状态码不是200也尝试播放
        if (contentType && contentType.includes('audio')) {
          // 获取音频数据
          const audioBlob = await response.blob();
          
          // 确保blob有内容
          if (audioBlob.size > 0) {
            const audioUrl = URL.createObjectURL(audioBlob);
            
            // 播放音频
            audioPlayer.value.src = audioUrl;
            await audioPlayer.value.play();
            console.log('TTS audio playing successfully');
          } else {
            throw new Error('Empty audio response');
          }
        } else if (!response.ok) {
          // 如果不是音频内容且响应失败，解析错误信息
          const errorData = await response.json();
          throw new Error(errorData.message || 'TTS generation failed');
        } else {
          // 其他情况作为错误处理
          throw new Error('Unexpected response format');
        }
        
      } catch (error) {
        console.error('Failed to play AI response:', error);
        
        // 重置状态
        isAISpeaking.value = false;
        
        // 如果音频已经在播放，说明实际上成功了，不显示错误
        if (audioPlayer.value && !audioPlayer.value.paused) {
          console.log('Audio is still playing, ignoring error');
          isAISpeaking.value = true;
          return;
        }
        
        // 只有真正失败时才显示错误
        message.warning('语音生成遇到问题，请检查网络连接');
      }
    };
    
    // 音频播放结束
    const onAudioEnded = () => {
      isAISpeaking.value = false;
      
      // 清理音频 URL
      if (audioPlayer.value.src.startsWith('blob:')) {
        URL.revokeObjectURL(audioPlayer.value.src);
      }
      
      // 自动开始录音（类似打电话的交互模式）
      if (props.autoRecord && !props.isCompleted && !props.isAIThinking) {
        // 检查最新的AI消息是否是引导性消息（即AI判定用户回答敷衍后的引导）
        const lastMessage = props.dialogHistory[props.dialogHistory.length - 1];
        const isGuidanceMessage = lastMessage && 
          lastMessage.role === 'interviewer' && 
          (lastMessage.content.includes('具体') || 
           lastMessage.content.includes('详细') || 
           lastMessage.content.includes('再说说') || 
           lastMessage.content.includes('继续') ||
           lastMessage.content.includes('能不能') ||
           lastMessage.content.includes('更多') ||
           lastMessage.content.includes('比如') ||
           lastMessage.content.includes('怎么'));
        
        // 如果是引导性消息，更快地开始录音
        const delay = isGuidanceMessage ? 100 : 300;
        
        setTimeout(() => {
          if (!isListening.value && !props.isAIThinking && !props.isCompleted) {
            console.log(isGuidanceMessage ? 'AI引导后自动开始录音...' : 'AI说完了，自动开始录音...');
            startRecording();
          }
        }, delay);
      }
    };
    
    // 切换到文字模式
    const switchToTextMode = () => {
      emit('switch-mode', 'text');
    };
    
    // 确认结束访谈
    const confirmEndInterview = () => {
      Modal.confirm({
        title: '确认结束访谈',
        content: '您确定要结束本次访谈吗？',
        okText: '确认',
        cancelText: '取消',
        onOk: () => {
          emit('end-interview');
        }
      });
    };
    
    // 格式化时间
    const formatTime = (timestamp) => {
      if (!timestamp) return '';
      const date = new Date(timestamp);
      return date.toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit'
      });
    };
    
    // 滚动到对话历史底部
    const scrollToBottom = () => {
      nextTick(() => {
        if (dialogContainer.value) {
          dialogContainer.value.scrollTop = dialogContainer.value.scrollHeight;
        }
      });
    };
    
    // 监听 AI 回复
    // 防止重复播放的标志
    let lastPlayedQuestion = null;
    
    watch(() => props.currentQuestion, async (newQuestion, oldQuestion) => {
      // 避免重复播放相同的问题
      if (newQuestion && newQuestion !== oldQuestion && newQuestion !== lastPlayedQuestion && !props.isAIThinking) {
        lastPlayedQuestion = newQuestion;
        // 使用props传递的访谈风格，确保整个访谈音色一致
        const styleKey = props.interviewerStyle || 'friendly';
        console.log('Playing AI response with style:', styleKey);
        await playAIResponse(newQuestion);
      }
    });
    
    // 监听对话历史变化，自动滚动到底部
    watch(() => props.dialogHistory, () => {
      nextTick(() => {
        scrollToBottom();
      });
    }, { deep: true });
    
    // 组件挂载
    onMounted(() => {
      // 初始化语音识别
      initSpeechRecognition();
      
      // 自动播放第一个问题
      if (props.currentQuestion) {
        // 使用props传递的访谈风格，确保整个访谈音色一致
        const styleKey = props.interviewerStyle || 'friendly';
        console.log('Playing initial question with style:', styleKey);
        playAIResponse(props.currentQuestion);
      }
      
      // 监听重新开始录音的自定义事件
      const voiceModeContainer = document.querySelector('.voice-mode-container');
      if (voiceModeContainer) {
        voiceModeContainer.addEventListener('restart-recording', () => {
          console.log('Received restart-recording event, auto-starting recording...');
          // 只有在没有录音且AI不在说话时才自动开始
          if (!isListening.value && !isAISpeaking.value) {
            startRecording();
          }
        });
      }
    });
    
    // 组件卸载
    onUnmounted(() => {
      if (recognition.value) {
        recognition.value.stop();
        recognition.value = null;
      }
      stopVisualization();
    });
    
    return {
      h,
      isListening,
      isAISpeaking,
      transcript,
      finalTranscript,
      interimTranscript,
      audioPlayer,
      visualizer,
      dialogContainer,
      toggleRecording,
      switchToTextMode,
      confirmEndInterview,
      onAudioEnded,
      formatTime,
      scrollToBottom
    };
  }
};
</script>

<style scoped>
.voice-mode-container {
  width: 100%;
  height: 100%;
  overflow: hidden;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
  display: flex;
  flex-direction: column;
}

/* 双栏布局 */
.voice-layout {
  display: flex;
  height: 100%;
  overflow: hidden;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
  flex: 1;
}

/* 左栏：对话历史 */
.left-column {
  flex: 1;
  background: #fff;
  border-right: 1px solid #f0f0f0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.dialog-header {
  padding: 16px 20px;
  border-bottom: 1px solid #f0f0f0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #fafafa;
}

.dialog-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.dialog-history {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
  padding: 20px;
  scroll-behavior: smooth;
}

/* 自定义滚动条 */
.dialog-history::-webkit-scrollbar {
  width: 6px;
}

.dialog-history::-webkit-scrollbar-track {
  background: #f1f1f1;
}

.dialog-history::-webkit-scrollbar-thumb {
  background: #888;
  border-radius: 3px;
}

.dialog-history::-webkit-scrollbar-thumb:hover {
  background: #555;
}

.message {
  margin-bottom: 16px;
}

.message-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.message-content {
  background: #f5f5f5;
  padding: 12px 16px;
  border-radius: 8px;
  margin: 0;
}

.message.interviewer .message-content {
  background: #e6f7ff;
  border-left: 3px solid #1890ff;
}

.message.thinking {
  opacity: 0.7;
}

/* 右栏：语音控制和状态 */
.right-column {
  width: 450px;
  background: linear-gradient(135deg, #f5f7fa 0%, #f0f3f7 100%);
  display: flex;
  flex-direction: column;
  padding: 24px;
  overflow-y: auto;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
  gap: 20px;
}

/* 状态卡片 */
.status-card {
  background: white;
  border-radius: 16px;
  padding: 20px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
  border: 1px solid rgba(0, 0, 0, 0.06);
}

.status-card-header {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-bottom: 20px;
}

.ai-avatar-container {
  position: relative;
}

.ai-avatar {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  transition: all 0.3s;
}

.avatar-inner {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-ring {
  position: absolute;
  top: -4px;
  left: -4px;
  right: -4px;
  bottom: -4px;
  border-radius: 50%;
  border: 2px solid rgba(102, 126, 234, 0.3);
  animation: rotate 3s linear infinite;
}

.avatar-ring-2 {
  position: absolute;
  top: -8px;
  left: -8px;
  right: -8px;
  bottom: -8px;
  border-radius: 50%;
  border: 1px solid rgba(102, 126, 234, 0.1);
  animation: rotate-reverse 4s linear infinite;
}

@keyframes rotate {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes rotate-reverse {
  from { transform: rotate(360deg); }
  to { transform: rotate(0deg); }
}

.ai-avatar.thinking {
  background: linear-gradient(135deg, #ffa116 0%, #ff6b6b 100%);
  animation: pulse-thinking 1.5s infinite;
}

.ai-avatar.speaking {
  background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
  animation: pulse-speaking 1s infinite;
}

.ai-avatar.listening {
  background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%);
  animation: pulse-listening 1.5s infinite;
}

@keyframes pulse-thinking {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
}

@keyframes pulse-speaking {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.08); }
}

@keyframes pulse-listening {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.1); }
}

.ai-avatar :deep(.anticon) {
  font-size: 28px;
  color: white;
}

.status-info {
  flex: 1;
}

.status-title {
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
  margin-bottom: 4px;
}

.status-subtitle {
  font-size: 14px;
  color: #666;
}

.recording-time {
  display: flex;
  align-items: center;
  gap: 6px;
}

.recording-dot {
  width: 8px;
  height: 8px;
  background: #ff4d4f;
  border-radius: 50%;
  animation: blink 1s infinite;
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}

/* 语音波形容器 */
.voice-wave-container {
  position: relative;
  height: 60px;
  background: #f8f9fa;
  border-radius: 12px;
  overflow: hidden;
}

.voice-wave {
  width: 100%;
  height: 100%;
  display: block;
}

.wave-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.wave-bar {
  width: 3px;
  height: 20px;
  background: #667eea;
  border-radius: 3px;
  animation: wave 1s ease-in-out infinite;
}

.wave-bar:nth-child(1) { animation-delay: 0s; height: 20px; }
.wave-bar:nth-child(2) { animation-delay: 0.1s; height: 30px; }
.wave-bar:nth-child(3) { animation-delay: 0.2s; height: 40px; }
.wave-bar:nth-child(4) { animation-delay: 0.3s; height: 30px; }
.wave-bar:nth-child(5) { animation-delay: 0.4s; height: 20px; }

@keyframes wave {
  0%, 100% { transform: scaleY(1); opacity: 0.8; }
  50% { transform: scaleY(1.5); opacity: 1; }
}

/* 问题卡片 */
.question-card {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 16px;
  padding: 20px;
  color: white;
  box-shadow: 0 8px 24px rgba(102, 126, 234, 0.25);
}

.question-card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 14px;
  opacity: 0.9;
}

.question-content {
  font-size: 16px;
  line-height: 1.6;
  font-weight: 500;
}

/* 控制中心 */
.control-center {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.control-button-container {
  display: flex;
  justify-content: center;
  padding: 20px 0;
}

.control-button-wrapper {
  text-align: center;
}

.voice-button {
  width: 100px !important;
  height: 100px !important;
  font-size: 40px !important;
  box-shadow: 0 8px 24px rgba(24, 144, 255, 0.3);
  transition: all 0.3s;
}

.voice-button:hover:not(:disabled) {
  transform: scale(1.05);
  box-shadow: 0 12px 32px rgba(24, 144, 255, 0.4);
}

.voice-button.recording {
  background: linear-gradient(135deg, #ff6b6b 0%, #ff4d4f 100%) !important;
  border-color: #ff4d4f !important;
  animation: pulse-button 1.5s infinite;
}

.voice-button.pulse {
  animation: pulse-button 1.5s infinite;
}

@keyframes pulse-button {
  0% {
    box-shadow: 0 8px 24px rgba(255, 77, 79, 0.4);
  }
  50% {
    box-shadow: 0 8px 32px rgba(255, 77, 79, 0.6), 0 0 0 20px rgba(255, 77, 79, 0.1);
  }
  100% {
    box-shadow: 0 8px 24px rgba(255, 77, 79, 0.4);
  }
}

.button-hint {
  margin-top: 12px;
  font-size: 14px;
  color: #666;
}

/* 转录卡片 */
.transcript-card {
  background: white;
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  border: 1px solid #f0f0f0;
}

.transcript-header {
  margin-bottom: 12px;
}

.transcript-indicator {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: #666;
}

.indicator-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #999;
  transition: all 0.3s;
}

.indicator-dot.active {
  background: #52c41a;
  animation: blink 1s infinite;
}

.transcript-content {
  font-size: 16px;
  line-height: 1.6;
  min-height: 40px;
}

.final-text {
  color: #1a1a1a;
}

.interim-text {
  color: #999;
  font-style: italic;
  margin-left: 4px;
}

/* 操作按钮部分 */
.action-section {
  margin-top: auto;
  padding: 20px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}

/* 响应式设计 */
@media (max-width: 1024px) {
  .voice-layout {
    flex-direction: column;
  }
  
  .left-column {
    flex: none;
    height: 40%;
    border-right: none;
    border-bottom: 1px solid #f0f0f0;
  }
  
  .right-column {
    width: 100%;
    height: 60%;
  }
}

@media (max-width: 768px) {
  .dialog-header h3 {
    font-size: 14px;
  }
  
  .right-column {
    padding: 16px;
    gap: 16px;
  }
  
  .status-card {
    padding: 16px;
  }
  
  .ai-avatar {
    width: 56px;
    height: 56px;
  }
  
  .ai-avatar :deep(.anticon) {
    font-size: 24px;
  }
  
  .status-title {
    font-size: 16px;
  }
  
  .status-subtitle {
    font-size: 13px;
  }
  
  .question-card {
    padding: 16px;
  }
  
  .question-content {
    font-size: 15px;
  }
  
  .voice-button {
    width: 80px !important;
    height: 80px !important;
    font-size: 32px !important;
  }
  
  .dialog-history {
    padding: 12px;
  }
  
  .action-section {
    padding: 16px;
  }
}
</style>