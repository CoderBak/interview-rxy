<template>
  <div class="interview-container">
    <!-- Loading State for initial load only -->
    <a-card v-if="!interview && loading && !error" :bordered="false" class="loading-card">
      <a-skeleton active :paragraph="{ rows: 5 }" />
    </a-card>
    
    <!-- Error State -->
    <a-alert v-else-if="error && !interview" :message="error" type="error" showIcon class="error-alert" />
    
    <!-- Voice Mode Component -->
    <VoiceMode
      v-if="interviewMode === 'voice' && interview"
      :current-question="currentQuestion"
      :dialog-history="dialogHistory"
      :is-ai-thinking="isAIThinking"
      :interview-id="interview._id"
      :is-completed="isCompleted"
      :auto-record="true"
      :interviewer-style="interview.interviewerStyle || 'friendly'"
      :voice-id="interview.voiceId || 'en_man'"
      @submit-response="handleVoiceResponse"
      @switch-mode="switchMode"
      @end-interview="endInterview"
    />
    
    <!-- Text Mode Interface -->
    <div v-if="interviewMode === 'text' && interview" class="text-mode-container">
      <!-- Error State in text mode -->
      <a-alert v-if="error" :message="error" type="error" showIcon class="error-alert" />

      <!-- Interview Content - Two Column Layout -->
      <div v-else class="interview-layout">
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
                v-for="(message, index) in dialogHistory"
                :key="index"
                :color="message.role === 'interviewer' ? 'blue' : 'green'"
              >
                <template #dot>
                  <UserOutlined v-if="message.role === 'interviewer'" />
                  <TeamOutlined v-else />
                </template>
                
                <div :class="['message', message.role]">
                  <div class="message-header">
                    <a-tag :color="message.role === 'interviewer' ? 'blue' : 'green'">
                      {{ message.role === 'interviewer' ? 'AI 访谈员' : '您' }}
                    </a-tag>
                    <a-typography-text type="secondary" style="font-size: 12px">
                      {{ formatTime(message.timestamp) }}
                    </a-typography-text>
                  </div>
                  <a-typography-paragraph class="message-content">
                    {{ message.content }}
                  </a-typography-paragraph>
                </div>
              </a-timeline-item>

              <!-- AI Thinking Indicator in Timeline -->
              <a-timeline-item v-if="isAIThinking" color="blue">
                <template #dot>
                  <LoadingOutlined spin />
                </template>
                <div class="message interviewer thinking">
                  <a-space>
                    <LoadingOutlined spin />
                    <a-typography-text type="secondary">
                      AI 访谈员正在思考回复...
                    </a-typography-text>
                  </a-space>
                </div>
              </a-timeline-item>
            </a-timeline>
          </div>
        </div>

        <!-- Right Column: Topic Info and Response Input -->
        <div class="right-column">
          <!-- Camera Window (3:1 aspect ratio) -->
          <div class="camera-window">
            <video 
              v-if="allowCamera && cameraStream"
              ref="videoElement"
              class="camera-video"
              autoplay
              muted
              playsinline
            ></video>
            <div v-else class="camera-placeholder">
              <div class="placeholder-content">
                <span class="placeholder-icon">📷</span>
                <span class="placeholder-text">摄像头未启用</span>
              </div>
            </div>
            <!-- Facial Expression Analysis Overlay -->
            <div v-if="facialAnalysisResult" class="facial-analysis-overlay">
              <div class="analysis-text">{{ facialAnalysisResult }}</div>
            </div>
          </div>
          
          <!-- Topic Information Section (Compressed) -->
          <div class="topic-section-compact">
            <div class="topic-title-row">
              <BookOutlined style="margin-right: 8px" />
              <span class="topic-title">{{ topicTitle }}</span>
            </div>
            <div class="stats-row-compact">
              <div class="stat-item-compact">
                <span class="stat-label">进度:</span>
                <span class="stat-value">{{ currentQuestionIndex + 1 }}/{{ totalQuestions }}</span>
              </div>
              <div class="stat-divider">|</div>
              <div class="stat-item-compact">
                <span class="stat-label">时长:</span>
                <span class="stat-value">{{ formatDuration(interviewDuration) }}</span>
              </div>
            </div>
          </div>

          <!-- Response Input Section -->
          <div v-if="!isCompleted" class="response-section">
            <!-- AI Thinking Indicator -->
            <a-alert
              v-if="isAIThinking"
              message="AI 访谈员正在思考..."
              type="info"
              showIcon
              banner
              style="margin-bottom: 16px"
            >
              <template #icon>
                <LoadingOutlined spin />
              </template>
            </a-alert>

            <div class="question-header">
              <a-typography-title :level="4" style="margin: 0">
                <QuestionCircleOutlined /> 当前问题
              </a-typography-title>
            </div>

            <a-alert
              :message="currentQuestion"
              type="info"
              style="margin-bottom: 20px"
            />

            <a-form @finish="submitResponse">
              <!-- Input Mode Selection -->
              <a-form-item>
            <div class="input-mode-container">
              <a-radio-group v-model:value="inputMode" button-style="solid">
                <a-radio-button value="text">
                  <EditOutlined /> 键入回答
                </a-radio-button>
                <a-radio-button value="voice" :disabled="!speechSupported">
                  <AudioOutlined /> 语音输入
                </a-radio-button>
              </a-radio-group>
              
              <!-- Simplified Language Selection for Voice -->
              <div v-if="speechSupported && inputMode === 'voice'" class="language-buttons">
                <a-button-group size="small">
                  <a-button 
                    :type="selectedLanguage === 'zh-CN' ? 'primary' : 'default'"
                    @click="changeLanguage('zh-CN')"
                    :disabled="isListening"
                  >
                    中文
                  </a-button>
                  <a-button 
                    :type="selectedLanguage === 'en-US' ? 'primary' : 'default'"
                    @click="changeLanguage('en-US')"
                    :disabled="isListening"
                  >
                    EN
                  </a-button>
                </a-button-group>
              </div>
              
              <a-tag v-if="!speechSupported" color="warning">
                不支持语音输入
              </a-tag>
            </div>
              </a-form-item>

              <!-- Text Input -->
              <a-form-item v-if="inputMode === 'text'">
            <a-textarea
              v-model:value="userResponse"
              placeholder="在此输入您的回答..."
              :auto-size="{ minRows: 4, maxRows: 8 }"
              :disabled="isSubmitting"
              @keydown="handleKeyDown"
            />
            <a-typography-text type="secondary" style="font-size: 12px">
              按 Ctrl+Enter 提交
            </a-typography-text>
              </a-form-item>

              <!-- Voice Input -->
              <a-form-item v-else>
            <div class="voice-input-container">
              <a-button
                :type="isListening ? 'danger' : 'primary'"
                size="large"
                shape="circle"
                @click="toggleVoiceRecording"
                :disabled="isSubmitting"
              >
                <template #icon>
                  <AudioOutlined v-if="!isListening" />
                  <AudioMutedOutlined v-else />
                </template>
              </a-button>
              
              <div class="voice-status">
                <a-typography-text v-if="isListening" type="danger">
                  <SoundOutlined /> 正在录音... 点击停止
                </a-typography-text>
                <a-typography-text v-else type="secondary">
                  点击开始录音
                </a-typography-text>
              </div>

              <!-- Voice Transcript -->
              <a-card v-if="interimTranscript || finalTranscript" class="transcript-card">
                <a-typography-paragraph>
                  <span class="final-transcript">{{ finalTranscript }}</span>
                  <span class="interim-transcript">{{ interimTranscript }}</span>
                </a-typography-paragraph>
                
                <!-- Voice Control Buttons -->
                <a-space v-if="finalTranscript && !isListening" style="margin-top: 10px">
                  <a-button 
                    size="small" 
                    @click="clearVoiceTranscript"
                    :disabled="isSubmitting"
                  >
                    <template #icon><DeleteOutlined /></template>
                    重新输入
                  </a-button>
                  <a-button 
                    size="small"
                    type="primary"
                    @click="continueVoiceRecording"
                    :disabled="isSubmitting"
                  >
                    <template #icon><PlusOutlined /></template>
                    继续输入
                  </a-button>
                </a-space>
              </a-card>
            </div>
              </a-form-item>

              <!-- Action Buttons -->
              <a-form-item>
            <a-space>
              <a-button
                type="primary"
                :loading="isSubmitting"
                :disabled="!canSubmit"
                @click="submitResponse"
              >
                <template #icon><SendOutlined /></template>
                提交回答
              </a-button>
              
              <a-button
                v-if="currentQuestion && !isCompleted"
                :type="canProceedToNext ? 'primary' : 'default'"
                @click="handleNextQuestionClick"
                :class="{ 'pulse-animation': canProceedToNext }"
              >
                <template #icon><ArrowRightOutlined /></template>
                {{ canProceedToNext ? '进入下一题 (AI建议)' : '进入下一题' }}
              </a-button>
              
              <a-popconfirm
                title="提前结束访谈会影响评分"
                :description="`您还有${totalQuestions - currentQuestionIndex - 1}个问题未回答。提前结束会导致未回答的问题在评分时被记录为'用户选择跳过'，可能会降低总体评分。确定要结束访谈吗？`"
                @confirm="endInterview"
                okText="确定结束"
                cancelText="继续访谈"
                okType="danger"
              >
                <a-button danger>
                  <template #icon><StopOutlined /></template>
                  结束访谈
                </a-button>
              </a-popconfirm>
            </a-space>
              </a-form-item>
            </a-form>
          </div>

          <!-- Interview Completed Section -->
          <div v-else class="completed-section">
            <a-result
              status="success"
              title="访谈已完成！"
              sub-title="感谢您参加此次访谈。"
            >
              <template #extra>
                <a-button type="primary" @click="viewSummary">
                  <template #icon><FileTextOutlined /></template>
                  查看总结
                </a-button>
                <a-button @click="backToHome">
                  <template #icon><HomeOutlined /></template>
                  返回主题
                </a-button>
              </template>
            </a-result>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue';
import { useStore } from 'vuex';
import { useRouter, useRoute, onBeforeRouteLeave } from 'vue-router';
import { message, Modal } from 'ant-design-vue';
import {
  BookOutlined,
  MessageOutlined,
  VerticalAlignBottomOutlined,
  UserOutlined,
  TeamOutlined,
  LoadingOutlined,
  QuestionCircleOutlined,
  EditOutlined,
  AudioOutlined,
  AudioMutedOutlined,
  SoundOutlined,
  SendOutlined,
  StopOutlined,
  FileTextOutlined,
  HomeOutlined,
  ArrowRightOutlined,
  DeleteOutlined,
  PlusOutlined
} from '@ant-design/icons-vue';
import { speechService } from '../services/speechService';
import VoiceMode from '../components/VoiceMode.vue';
import screenshotService from '../services/screenshotService';

export default {
  name: 'InterviewView',
  components: {
    BookOutlined,
    MessageOutlined,
    VerticalAlignBottomOutlined,
    UserOutlined,
    TeamOutlined,
    LoadingOutlined,
    QuestionCircleOutlined,
    EditOutlined,
    AudioOutlined,
    AudioMutedOutlined,
    SoundOutlined,
    SendOutlined,
    StopOutlined,
    FileTextOutlined,
    HomeOutlined,
    ArrowRightOutlined,
    DeleteOutlined,
    PlusOutlined,
    VoiceMode
  },
  setup() {
    const store = useStore();
    const router = useRouter();
    const route = useRoute();
    
    // Refs
    const dialogContainer = ref(null);
    const userResponse = ref('');
    const inputMode = ref('text');
    const isSubmitting = ref(false);
    const selectedLanguage = ref('zh-CN');
    const durationTimer = ref(null);
    const interviewDuration = ref(0);
    const interviewStartTime = ref(null);
    const canProceedToNext = ref(false);
    const interviewMode = ref('text'); // 'text' or 'voice'
    
    // Camera related state
    const allowCamera = ref(false);
    const cameraStream = ref(null);
    const videoElement = ref(null);
    const facialAnalysisResult = ref(''); // 面部表情分析结果
    
    // Screenshot state
    const isScreenshotActive = ref(false);
    const currentScreenshotSession = ref(null);
    const dialogRoundIndex = ref(0); // 记录对话轮次
    
    // Speech recognition state
    const isListening = ref(false);
    const interimTranscript = ref('');
    const finalTranscript = ref('');
    const speechSupported = ref(false);
    const availableLanguages = ref([
      { code: 'zh-CN', name: '中文' },
      { code: 'en-US', name: 'EN' }
    ]);
    
    // Computed properties
    const interview = computed(() => store.getters['interview/currentInterview']);
    const loading = computed(() => store.getters['interview/isLoading']);
    const error = computed(() => store.getters['interview/error']);
    const isAIThinking = computed(() => store.getters['interview/isAIThinking']);
    
    const topicTitle = computed(() => interview.value?.topicId?.title || '');
    const topicOutline = computed(() => interview.value?.topicId?.outline || '');
    const dialogHistory = computed(() => interview.value?.dialogHistory || []);
    
    // 访谈风格信息
    const interviewerStyle = computed(() => {
      const styleMap = {
        'friendly': { name: '友好的访谈伙伴', icon: '❤️' },
        'professional': { name: '专业的访谈专家', icon: '🎯' },
        'inspiring': { name: '启发型访谈导师', icon: '💡' },
        'casual': { name: '活力访谈主持人', icon: '🎉' }
      };
      const style = interview.value?.interviewerStyle || 'friendly';
      return styleMap[style] || styleMap['friendly'];
    });
    
    // Set interview mode from interview data
    watch(interview, (newInterview) => {
      if (newInterview?.mode) {
        interviewMode.value = newInterview.mode;
        console.log('[VIDEO] Interview mode:', interviewMode.value);
      }
      // Camera permission is now handled in onMounted to ensure it's ready before first question
    });
    const currentQuestion = computed(() => {
      const history = dialogHistory.value;
      if (history.length === 0) return '';
      const lastInterviewerMessage = [...history].reverse().find(m => m.role === 'interviewer');
      return lastInterviewerMessage?.content || '';
    });
    
    const currentQuestionIndex = computed(() => interview.value?.currentQuestionIndex || 0);
    const totalQuestions = computed(() => interview.value?.topicId?.keyQuestions?.length || 3);
    const progressPercentage = computed(() => {
      if (isCompleted.value) return 100;
      return Math.round((currentQuestionIndex.value / totalQuestions.value) * 100);
    });
    
    const isCompleted = computed(() => interview.value?.status === 'completed');
    const canSubmit = computed(() => {
      if (inputMode.value === 'text') {
        return userResponse.value.trim().length > 0 && !isSubmitting.value;
      } else {
        return finalTranscript.value.trim().length > 0 && !isSubmitting.value;
      }
    });
    
    // Initialize
    onMounted(async () => {
      const interviewId = route.params.id;
      if (interviewId) {
        try {
          const result = await store.dispatch('interview/getInterviewStatus', interviewId);
          if (!result) {
            message.error('访谈不存在或已结束');
            router.push('/');
            return;
          }
          
          // Set camera permission from interview data
          if (result.allowCamera !== undefined) {
            allowCamera.value = result.allowCamera;
            console.log('[INIT] Camera permission from interview:', allowCamera.value);
            
            // Initialize camera immediately if allowed
            if (allowCamera.value) {
              console.log('[INIT] Initializing camera on mount...');
              await initializeCamera();
              
              // Check if we need to start screenshot for first question
              const history = dialogHistory.value;
              if (history && history.length > 0) {
                const lastMessage = history[history.length - 1];
                if (lastMessage.role === 'interviewer' && !isScreenshotActive.value) {
                  console.log('[INIT] First question already present, starting screenshot session...');
                  dialogRoundIndex.value = 1; // Set initial round
                  setTimeout(() => {
                    console.log('[INIT] Starting screenshot for first question');
                    startScreenshotSession();
                  }, 1000); // Give time for video element to be fully ready
                }
              }
            }
          }
          
          interviewStartTime.value = Date.now();
          startDurationTimer();
        } catch (error) {
          console.error('Failed to load interview:', error);
          message.error('加载访谈失败');
          router.push('/');
        }
      }
      
      // Check speech support
      speechSupported.value = speechService.isSupported();
      if (speechSupported.value) {
        speechService.setLanguage(selectedLanguage.value);
        speechService.setInterimResultCallback((transcript) => {
          console.log('Received interim transcript:', transcript);
          interimTranscript.value = transcript;
        });
        speechService.setFinalResultCallback((transcript) => {
          console.log('Received final transcript:', transcript);
          console.log('Current accumulated transcript:', finalTranscript.value);
          finalTranscript.value += (finalTranscript.value ? ' ' : '') + transcript;
          interimTranscript.value = '';
          console.log('New accumulated transcript:', finalTranscript.value);
        });
        speechService.setErrorCallback((error) => {
          console.error('Speech recognition error:', error);
          message.error(error);
          isListening.value = false;
        });
        
        // Sync listening state with service
        const originalOnStart = speechService.recognition.onstart;
        speechService.recognition.onstart = function(event) {
          isListening.value = true;
          if (originalOnStart) originalOnStart.call(this, event);
        };
        
        const originalOnEnd = speechService.recognition.onend;
        speechService.recognition.onend = function(event) {
          isListening.value = false;
          if (originalOnEnd) originalOnEnd.call(this, event);
        };
      }
    });
    
    onUnmounted(async () => {
      console.log('[CLEANUP] onUnmounted triggered');
      
      // Clear duration timer
      if (durationTimer.value) {
        clearInterval(durationTimer.value);
      }
      
      // Stop speech service
      if (speechSupported.value) {
        speechService.stop();
      }
      
      // Clean up camera stream
      if (cameraStream.value) {
        console.log('[CLEANUP] Stopping camera in onUnmounted');
        await stopCamera();
      }
      
      // Additional cleanup for screenshot service
      if (screenshotService) {
        console.log('[CLEANUP] Cleaning up screenshot service');
        screenshotService.destroy();
      }
      
      // Clear any video element src
      if (videoElement.value) {
        videoElement.value.srcObject = null;
      }
    });
    
    // Ensure camera is stopped when leaving the page
    onBeforeRouteLeave(async () => {
      console.log('[ROUTE] Before route leave triggered, cleaning up resources');
      
      // Stop any active screenshot session
      if (isScreenshotActive.value) {
        console.log('[ROUTE] Stopping active screenshot session');
        try {
          await stopScreenshotSession();
        } catch (error) {
          console.error('[ROUTE] Error stopping screenshot session:', error);
        }
      }
      
      // Stop camera if active
      if (cameraStream.value) {
        console.log('[ROUTE] Stopping camera stream');
        try {
          await stopCamera();
        } catch (error) {
          console.error('[ROUTE] Error stopping camera:', error);
        }
      }
      
      // Cleanup screenshot service
      if (screenshotService) {
        console.log('[ROUTE] Destroying screenshot service');
        screenshotService.destroy();
      }
      
      // Clear video element
      if (videoElement.value) {
        console.log('[ROUTE] Clearing video element');
        videoElement.value.srcObject = null;
      }
      
      console.log('[ROUTE] Cleanup completed, allowing route navigation');
      return true;
    });
    
    // Methods
    const startDurationTimer = () => {
      durationTimer.value = setInterval(() => {
        if (interviewStartTime.value) {
          interviewDuration.value = Math.floor((Date.now() - interviewStartTime.value) / 1000);
        }
      }, 1000);
    };
    
    const formatDuration = (seconds) => {
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return `${mins}:${secs.toString().padStart(2, '0')}`;
    };
    
    const formatTime = (timestamp) => {
      const date = new Date(timestamp);
      return date.toLocaleTimeString();
    };
    
    const scrollToBottom = () => {
      nextTick(() => {
        if (dialogContainer.value) {
          dialogContainer.value.scrollTop = dialogContainer.value.scrollHeight;
        }
      });
    };
    
    const handleNextQuestionClick = async () => {
      // 如果AI判断可以直接进入下一题，直接执行
      if (canProceedToNext.value) {
        proceedToNextQuestion();
      } else {
        // 否则需要用户确认
        Modal.confirm({
          title: '确认进入下一题',
          content: 'AI建议继续深入当前问题，您确定要跳过并进入下一题吗？',
          okText: '确定进入下一题',
          cancelText: '继续当前问题',
          onOk: () => {
            proceedToNextQuestion();
          }
        });
      }
    };
    
    const proceedToNextQuestion = async () => {
      // Stop any active screenshot session before moving to next question
      if (isScreenshotActive.value && allowCamera.value) {
        console.log('[SCREENSHOT] Stopping session before next question');
        await stopScreenshotSession();
      }
      
      // Clear facial analysis result when moving to next question
      facialAnalysisResult.value = '';
      
      canProceedToNext.value = false;
      const nextResult = await store.dispatch('interview/getNextQuestion');
      if (!nextResult) {
        message.error('获取下一个问题失败');
      } else if (nextResult.shouldAutoEnd) {
        // Auto end after last question
        message.success('所有问题已完成，即将显示总结...');
        setTimeout(() => {
          endInterview();
        }, 3000);
      }
      
      // Scroll to bottom after new message
      nextTick(() => {
        scrollToBottom();
      });
    };
    
    const submitResponse = async () => {
      console.log('submitResponse called'); // Debug log
      const response = inputMode.value === 'text' ? userResponse.value : finalTranscript.value;
      
      if (!response.trim()) {
        message.warning('请提供回答');
        return;
      }
      
      // Stop screenshot session when submitting response (user might answer quickly)
      if (isScreenshotActive.value && allowCamera.value) {
        console.log('[SCREENSHOT] Stopping session on user response submission');
        await stopScreenshotSession();
      }
      
      isSubmitting.value = true;
      
      try {
        const result = await store.dispatch('interview/submitResponse', {
          response: response.trim(),
          emotionalState: facialAnalysisResult.value || null
        });
        
        if (result) {
          // Clear input
          userResponse.value = '';
          finalTranscript.value = '';
          interimTranscript.value = '';
          
          // Stop recording if active
          if (isListening.value) {
            toggleVoiceRecording();
          }
          
          // Check if we should move to next question
          if (result.shouldMoveToNext && !result.nextQuestion) {
            // Notify user and automatically proceed to next question
            message.success('AI评估认为当前问题已充分回答，正在进入下一题...', 3);
            // Wait a moment for user to see the message, then automatically proceed
            setTimeout(() => {
              proceedToNextQuestion();
            }, 2000); // 2 second delay
          } else {
            canProceedToNext.value = false;
          }
          
          // Scroll to bottom after new message
          nextTick(() => {
            scrollToBottom();
          });
        } else {
          message.error('提交回答失败');
        }
      } catch (error) {
        console.error('Submit response error:', error);
        if (error.validationError) {
          // Show validation error with suggestion
          message.error({
            content: `${error.message}${error.suggestion ? `\n${error.suggestion}` : ''}`,
            duration: 5
          });
        } else {
          message.error('提交回答失败，请稍后重试');
        }
      } finally {
        isSubmitting.value = false;
      }
    };
    
    const toggleVoiceRecording = async () => {
      if (isListening.value) {
        speechService.stop();
        isListening.value = false;
      } else {
        // Clear any previous transcripts when starting new recording
        interimTranscript.value = '';
        finalTranscript.value = '';
        await speechService.start();
        // isListening will be set by the onstart event
      }
    };
    
    const changeLanguage = (lang) => {
      selectedLanguage.value = lang;
      speechService.setLanguage(lang);
    };
    
    const clearVoiceTranscript = () => {
      // 清空所有语音识别的文本
      finalTranscript.value = '';
      interimTranscript.value = '';
      message.info('已清空语音输入，请重新录音');
    };
    
    const continueVoiceRecording = async () => {
      // 继续录音，不清空现有文本
      interimTranscript.value = '';
      // 不清空 finalTranscript，保留已有内容
      await speechService.start();
      // isListening 状态会由 onstart 事件设置
      message.info('继续录音中...');
    };
    
    const handleKeyDown = (event) => {
      // Check if Ctrl+Enter or Cmd+Enter (for Mac) is pressed
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        submitResponse();
      }
    };
    
    const endInterview = async () => {
      try {
        // Stop camera and video recording before ending interview
        if (cameraStream.value) {
          console.log('[VIDEO] Stopping camera before ending interview');
          await stopCamera();
        }
        
        // Clear facial analysis result
        facialAnalysisResult.value = '';
        
        const result = await store.dispatch('interview/endInterview', interview.value._id);
        if (result) {
          if (result.aiTimeout) {
            message.warning('访谈已结束，但AI总结生成超时，您可以稍后查看完整总结');
          } else {
            message.success('访谈结束成功');
          }
          router.push({
            name: 'summary',
            params: { interviewId: interview.value._id }
          });
        }
      } catch (error) {
        console.error('结束访谈失败:', error);
        message.error('结束访谈失败，请稍后重试');
      }
    };
    
    const viewSummary = () => {
      router.push({
        name: 'summary',
        params: { interviewId: interview.value._id }
      });
    };
    
    const backToHome = () => {
      router.push({ name: 'home' });
    };
    
    // Handle voice mode response
    const handleVoiceResponse = async (response) => {
      userResponse.value = response;
      await submitResponse();
      
      // 如果在语音模式下，AI判定回答无效，自动重新开始录音
      // 通过检查最新的对话历史来判断是否有AI的引导消息
      if (interviewMode.value === 'voice') {
        nextTick(() => {
          const lastMessage = dialogHistory.value[dialogHistory.value.length - 1];
          if (lastMessage && lastMessage.role === 'interviewer') {
            // 检查是否包含引导语句的特征词
            const guidanceKeywords = ['不过', '继续', '能不能', '具体', '详细', '再说说', '更多', '其他'];
            const isGuidance = guidanceKeywords.some(keyword => 
              lastMessage.content.includes(keyword)
            );
            
            if (isGuidance) {
              // 延迟一下，让用户听完AI的引导后再开始录音
              setTimeout(() => {
                // 触发VoiceMode组件重新开始录音
                const voiceModeRef = document.querySelector('.voice-mode-container');
                if (voiceModeRef) {
                  // 发送自定义事件，让VoiceMode组件重新开始录音
                  const event = new CustomEvent('restart-recording');
                  voiceModeRef.dispatchEvent(event);
                }
              }, 3000); // 给AI语音播放一些时间
            }
          }
        });
      }
    };
    
    // Switch between voice and text mode
    const switchMode = (mode) => {
      interviewMode.value = mode;
      message.info(`已切换到${mode === 'voice' ? '语音' : '文字'}模式`);
    };
    
    // Initialize camera
    const initializeCamera = async () => {
      try {
        const constraints = {
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user'
          },
          audio: false
        };
        
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        cameraStream.value = stream;
        
        // Initialize screenshot service with the video element
        if (allowCamera.value) {
          console.log('[SCREENSHOT] Waiting for video element to be ready...');
          await nextTick();
          if (videoElement.value) {
            screenshotService.initialize(videoElement.value);
            console.log('[SCREENSHOT] Screenshot service initialized successfully');
          }
        } else {
          console.log('[SCREENSHOT] Skipping screenshot service init - camera not allowed');
        }
        
        // Set video element source
        nextTick(() => {
          if (videoElement.value) {
            videoElement.value.srcObject = stream;
          }
        });
      } catch (error) {
        console.error('Failed to initialize camera:', error);
        allowCamera.value = false;
        message.warning('无法访问摄像头，将使用占位图');
      }
    };
    
    // Stop camera
    const stopCamera = async () => {
      console.log('[CAMERA] Stopping camera...');
      
      // Stop any ongoing screenshot session
      if (isScreenshotActive.value) {
        console.log('[CAMERA] Stopping screenshot session first');
        await stopScreenshotSession();
      }
      
      // Cleanup screenshot service
      if (screenshotService) {
        console.log('[CAMERA] Cleaning up screenshot service');
        screenshotService.cleanup();
      }
      
      // Stop camera stream tracks
      if (cameraStream.value) {
        console.log('[CAMERA] Stopping camera stream tracks');
        const tracks = cameraStream.value.getTracks();
        console.log(`[CAMERA] Found ${tracks.length} tracks to stop`);
        
        tracks.forEach((track, index) => {
          console.log(`[CAMERA] Stopping track ${index}: ${track.kind} - ${track.label}`);
          track.stop();
          // Also remove track from stream
          cameraStream.value.removeTrack(track);
        });
        
        cameraStream.value = null;
      }
      
      // Clear video element srcObject
      if (videoElement.value) {
        console.log('[CAMERA] Clearing video element srcObject');
        videoElement.value.srcObject = null;
      }
      
      console.log('[CAMERA] Camera stopped successfully');
    };
    
    // Start screenshot session when a new question is asked
    const startScreenshotSession = async () => {
      console.log('[SCREENSHOT] startScreenshotSession called');
      console.log('[SCREENSHOT] - allowCamera:', allowCamera.value);
      console.log('[SCREENSHOT] - videoElement:', !!videoElement.value);
      console.log('[SCREENSHOT] - isScreenshotActive:', isScreenshotActive.value);
      
      // Clear previous facial analysis result when starting new screenshot session
      if (facialAnalysisResult.value) {
        facialAnalysisResult.value = '';
        console.log('[SCREENSHOT] Cleared previous facial analysis result at screenshot start');
      }
      
      if (!allowCamera.value) {
        console.log('[SCREENSHOT] Session skipped: camera not allowed');
        return;
      }
      if (!videoElement.value) {
        console.log('[SCREENSHOT] Session skipped: no video element');
        return;
      }
      
      // Stop any existing session before starting a new one
      if (isScreenshotActive.value) {
        console.log('[SCREENSHOT] Stopping existing session before starting new one');
        await stopScreenshotSession();
      }
      
      // Initialize screenshot service if needed
      if (!screenshotService.videoElement) {
        console.log('[SCREENSHOT] Initializing screenshot service with video element');
        screenshotService.initialize(videoElement.value);
        console.log('[SCREENSHOT] Screenshot service initialized');
      }
      
      try {
        const interviewId = interview.value._id;
        // 使用对话轮次而不是预定义问题索引
        const roundIndex = dialogRoundIndex.value;
        
        console.log('[SCREENSHOT] Starting session for interview:', interviewId, 'round:', roundIndex);
        const sessionId = await screenshotService.startScreenshotSession(interviewId, roundIndex);
        currentScreenshotSession.value = sessionId;
        isScreenshotActive.value = true;
        console.log('[SCREENSHOT] Session started successfully with ID:', sessionId);
        
        // Auto-stop session after all screenshots are taken (5.5 seconds)
        setTimeout(async () => {
          if (isScreenshotActive.value && currentScreenshotSession.value === sessionId) {
            console.log('[SCREENSHOT] Auto-stopping session after 5.5s (all screenshots complete)');
            await stopScreenshotSession();
          }
        }, 5500); // 5.5 seconds to ensure all screenshots at 0.5, 1.5, 2.5, 3.5, 4.5 are done
      } catch (error) {
        console.error('[SCREENSHOT] Failed to start session:', error);
        message.warning('截图服务启动失败，但访谈将继续');
      }
    };
    
    // Stop screenshot session
    const stopScreenshotSession = async () => {
      console.log('[SCREENSHOT] stopScreenshotSession called');
      console.log('[SCREENSHOT] - isScreenshotActive:', isScreenshotActive.value);
      console.log('[SCREENSHOT] - currentScreenshotSession:', currentScreenshotSession.value);
      
      if (!isScreenshotActive.value || !currentScreenshotSession.value) {
        console.log('[SCREENSHOT] Stop skipped: not active or no session');
        return;
      }
      
      try {
        console.log('[SCREENSHOT] Stopping session:', currentScreenshotSession.value);
        const sessionId = currentScreenshotSession.value;
        const result = await screenshotService.stopSession();
        console.log('[SCREENSHOT] Session stopped successfully, metadata saved:', result);
        console.log('[SCREENSHOT] Screenshots taken:', result?.screenshot_count || 'unknown');
        
        // 如果截图数量大于0，调用面部表情分析
        if (result?.screenshot_count > 0) {
          console.log('[SCREENSHOT] Analyzing facial expressions for session:', sessionId);
          try {
            const analysisResult = await analyzeFacialExpressions(sessionId);
            if (analysisResult && analysisResult.analysis) {
              console.log('[SCREENSHOT] Facial expression analysis result:', analysisResult.analysis);
              // 显示分析结果作为提示
              showFacialExpressionAnalysis(analysisResult.analysis);
            }
          } catch (error) {
            console.error('[SCREENSHOT] Failed to analyze facial expressions:', error);
            // 分析失败不应该影响访谈流程
          }
        }
        
        isScreenshotActive.value = false;
        currentScreenshotSession.value = null;
      } catch (error) {
        console.error('[SCREENSHOT] Failed to stop session:', error);
        // Reset state even if there's an error
        isScreenshotActive.value = false;
        currentScreenshotSession.value = null;
      }
    };
    
    // 调用面部表情分析API
    const analyzeFacialExpressions = async (sessionId) => {
      const baseUrl = process.env.VUE_APP_VIDEO_SERVER_URL || '/video-api';
      const response = await fetch(`${baseUrl}/screenshot/analyze/${sessionId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        throw new Error(`Analysis failed: ${response.status}`);
      }
      
      return await response.json();
    };
    
    // 显示面部表情分析结果
    const showFacialExpressionAnalysis = (analysis) => {
      // 在摄像头画框区域显示分析结果
      facialAnalysisResult.value = analysis;
      console.log('[SCREENSHOT] Facial expression analysis displayed in camera window');
      // 分析结果会在进入下一题时清除
    };
    
    // Watch store's dialogHistory with manual length tracking - v2
    const storeDialogHistory = computed(() => store.state.interview.dialogHistory);
    const lastDialogLength = ref(0);
    const hasInitialized = ref(false);
    
    watch(storeDialogHistory, (newHistory) => {
      nextTick(() => {
        scrollToBottom();
      });
      
      const currentLength = newHistory?.length || 0;
      console.log('[SCREENSHOT] Dialog history update - current:', currentLength, 'tracked:', lastDialogLength.value, 'initialized:', hasInitialized.value);
      
      // Initialize on first run
      if (!hasInitialized.value) {
        console.log('[SCREENSHOT] Initializing dialog tracking with length:', currentLength);
        lastDialogLength.value = currentLength;
        hasInitialized.value = true;
        
        // Note: First question screenshot is handled in onMounted after camera initialization
        if (newHistory && currentLength > 0) {
          const lastMessage = newHistory[newHistory.length - 1];
          if (lastMessage.role === 'interviewer') {
            console.log('[SCREENSHOT] First AI question detected in watch, will be handled after camera init');
          }
        }
        return;
      }
      
      // Check if a new message was added
      if (newHistory && currentLength > lastDialogLength.value) {
        const lastMessage = newHistory[newHistory.length - 1];
        console.log('[SCREENSHOT] New message detected:', lastMessage.role, 'content:', lastMessage.content?.substring(0, 50) + '...');
        
        // If the last message is from the interviewer
        if (lastMessage.role === 'interviewer') {
          // Increment dialog round for each AI question
          dialogRoundIndex.value++;
          console.log('[SCREENSHOT] New AI question detected, dialog round:', dialogRoundIndex.value);
          
          // Start screenshot session if camera is allowed and not already active
          if (allowCamera.value && !isScreenshotActive.value) {
            console.log('[SCREENSHOT] Will start screenshot session in 500ms...');
            // Start screenshot session for this question (with a small delay)
            setTimeout(() => {
              console.log('[SCREENSHOT] Timeout triggered, calling startScreenshotSession');
              startScreenshotSession();
            }, 500);
          } else {
            console.log('[SCREENSHOT] Session not started - allowCamera:', allowCamera.value, 'isActive:', isScreenshotActive.value);
          }
        }
        
        // Update tracked length after processing
        lastDialogLength.value = currentLength;
      } else {
        // Also update if length decreased (shouldn't happen normally)
        if (currentLength !== lastDialogLength.value) {
          console.log('[SCREENSHOT] Dialog length changed without new message, updating tracked length');
          lastDialogLength.value = currentLength;
        }
      }
    }, { deep: true, immediate: true });
    
    return {
      dialogContainer,
      userResponse,
      inputMode,
      isSubmitting,
      selectedLanguage,
      interviewDuration,
      isListening,
      interimTranscript,
      finalTranscript,
      speechSupported,
      availableLanguages,
      interview,
      loading,
      error,
      isAIThinking,
      topicTitle,
      topicOutline,
      dialogHistory,
      currentQuestion,
      currentQuestionIndex,
      totalQuestions,
      interviewerStyle,
      progressPercentage,
      isCompleted,
      canSubmit,
      formatDuration,
      formatTime,
      scrollToBottom,
      submitResponse,
      handleNextQuestionClick,
      proceedToNextQuestion,
      toggleVoiceRecording,
      changeLanguage,
      clearVoiceTranscript,
      continueVoiceRecording,
      handleKeyDown,
      endInterview,
      viewSummary,
      backToHome,
      canProceedToNext,
      interviewMode,
      handleVoiceResponse,
      switchMode,
      allowCamera,
      cameraStream,
      videoElement,
      facialAnalysisResult,
      isScreenshotActive,
      currentScreenshotSession,
      dialogRoundIndex
    };
  }
};
</script>

<style scoped>
.interview-container {
  width: 100%;
  height: 100%;
  overflow: hidden;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
  display: flex;
  flex-direction: column;
}

.text-mode-container {
  height: 100%;
  overflow: hidden;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
  display: flex;
  flex-direction: column;
}

.topic-card {
  margin-bottom: 24px;
}

.dialog-card {
  margin-bottom: 24px;
  min-height: 400px;
}

.dialog-history {
  overflow-y: auto;
  padding: 16px 0;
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

.message.user .message-content {
  background: #f6ffed;
  border-left: 3px solid #52c41a;
}

.thinking {
  opacity: 0.7;
}

.response-card {
  margin-bottom: 24px;
}

.voice-input-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 24px;
  background: #fafafa;
  border-radius: 8px;
}

.voice-status {
  text-align: center;
}

.transcript-card {
  width: 100%;
  margin-top: 16px;
  background: #f5f5f5;
  border: 1px solid #e8e8e8;
}

.transcript-card .ant-card-body {
  position: relative;
}

.final-transcript {
  color: #000;
  font-size: 16px;
  line-height: 1.6;
}

.interim-transcript {
  color: #999;
  font-style: italic;
  margin-left: 4px;
}

/* Voice control buttons styling */
.transcript-card .ant-space {
  border-top: 1px solid #e8e8e8;
  padding-top: 10px;
}

/* Smooth scrolling */
.dialog-history {
  scroll-behavior: smooth;
}

/* Two-column layout styles */
.interview-layout {
  display: flex;
  height: 100%;
  overflow: hidden;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
  flex: 1;
}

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

/* Custom scrollbar */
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

.right-column {
  width: 450px;
  background: #fafafa;
  display: flex;
  flex-direction: column;
  padding: 20px;
  overflow-y: auto;
  overflow-x: hidden; /* Prevent horizontal scrollbar */
}

/* Camera window - 3:1 aspect ratio */
.camera-window {
  width: 100%;
  padding-bottom: 33.33%; /* 3:1 aspect ratio (height = width/3) */
  position: relative;
  background: #000;
  border-radius: 6px;
  margin-bottom: 12px;
  overflow: hidden;
}

.camera-video {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.camera-placeholder {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #ffffff;
  border: 1px solid #f0f0f0;
}

.placeholder-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.placeholder-icon {
  font-size: 32px;
  opacity: 0.5;
}

.placeholder-text {
  font-size: 13px;
  color: #999;
  font-weight: 500;
}

/* Facial analysis overlay */
.facial-analysis-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.7); /* 70% transparency black background */
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
  pointer-events: none; /* 允许点击穿透 */
}

.analysis-text {
  color: white;
  font-size: 12px;
  line-height: 1.4;
  text-align: center;
  max-width: 90%;
  white-space: pre-wrap;
  word-wrap: break-word;
  text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8); /* 添加阴影以提高可读性 */
}

/* Compact topic section - minimized height */
.topic-section-compact {
  background: white;
  padding: 10px 15px;
  border-radius: 6px;
  margin-bottom: 12px;
  border: 1px solid #f0f0f0;
}

.topic-title-row {
  display: flex;
  align-items: center;
  margin-bottom: 6px;
}

.topic-title {
  font-size: 14px;
  font-weight: 600;
  color: #333;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stats-row-compact {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
}

.stat-item-compact {
  display: flex;
  align-items: center;
  gap: 4px;
}

.stat-divider {
  color: #d9d9d9;
  font-size: 12px;
}

.stat-label {
  color: #999;
  font-size: 12px;
}

.stat-value {
  font-weight: 600;
  color: #333;
  font-size: 13px;
}

.response-section {
  background: white;
  padding: 20px;
  border-radius: 8px;
  border: 1px solid #f0f0f0;
}

.question-header {
  margin-bottom: 12px;
}

.completed-section {
  background: white;
  padding: 20px;
  border-radius: 8px;
  border: 1px solid #f0f0f0;
}

/* Input mode and language selection */
.input-mode-container {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.language-buttons {
  display: inline-flex;
}

/* Loading and error states */
.loading-card {
  margin: 100px auto;
  width: 400px;
}

.error-alert {
  margin: 100px auto;
  width: 600px;
}

/* Responsive Design for Mobile */
@media (max-width: 1024px) {
  .interview-layout {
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
  
  .stats-row-compact {
    gap: 8px;
    font-size: 12px;
  }
  
  .topic-section-compact {
    padding: 8px 12px;
  }
}

@media (max-width: 768px) {
  .topic-title {
    font-size: 13px;
  }
  
  .stats-row-compact {
    font-size: 11px;
  }
  
  .stat-value {
    font-size: 12px;
  }
  
  .dialog-header h3 {
    font-size: 14px;
  }
  
  .topic-section-compact {
    padding: 6px 10px;
    margin-bottom: 8px;
  }
  
  .response-section,
  .dialog-history {
    padding: 12px;
  }
}

/* Pulse animation for next question button */
.pulse-animation {
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(24, 144, 255, 0.7);
  }
  70% {
    box-shadow: 0 0 0 10px rgba(24, 144, 255, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(24, 144, 255, 0);
  }
}

/* Responsive design */
@media (max-width: 768px) {
  .interview-container {
    /* Remove padding that might affect layout */
  }
  
  .dialog-history {
    max-height: 400px;
  }
}
</style>