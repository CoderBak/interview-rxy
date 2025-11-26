<template>
  <div class="home">
    <div class="page-header">
      <a-row justify="space-between" align="middle">
        <a-col>
          <a-typography-title :level="2">
            <FolderOpenOutlined /> 访谈主题
          </a-typography-title>
          <a-typography-text type="secondary">
            选择一个主题开始访谈或创建新主题
          </a-typography-text>
        </a-col>
        <a-col>
          <a-space>
            <a-button type="primary" size="large" @click="navigateToCreate">
              <template #icon><PlusOutlined /></template>
              创建新主题
            </a-button>
            <a-button size="large" @click="navigateToTTSTest">
              <template #icon><AudioOutlined /></template>
              TTS测试
            </a-button>
          </a-space>
        </a-col>
      </a-row>
    </div>

    <a-divider />

    <!-- Loading State -->
    <div v-if="loading" class="loading-container">
      <a-spin size="large" tip="加载主题中...">
        <div style="padding: 50px"></div>
      </a-spin>
    </div>

    <!-- Error State -->
    <a-alert v-else-if="error" :message="error" type="error" showIcon />

    <!-- Empty State -->
    <a-empty v-else-if="topics.length === 0" description="暂无访谈主题">
      <template #extra>
        <a-button type="primary" @click="navigateToCreate">创建您的第一个主题</a-button>
      </template>
    </a-empty>

    <!-- Topics Grid -->
    <a-row v-else :gutter="[16, 16]">
      <a-col v-for="topic in topics" :key="topic._id" :xs="24" :sm="12" :md="8" :lg="6">
        <a-card hoverable class="topic-card">
          <template #title>
            <a-typography-title :level="4" class="topic-title">
              {{ topic.title }}
            </a-typography-title>
          </template>
          <template #extra>
            <a-dropdown>
              <a-button type="text" size="small">
                <template #icon><MoreOutlined /></template>
              </a-button>
              <template #overlay>
                <a-menu>
                  <a-menu-item key="edit" @click="editTopic(topic)">
                    <EditOutlined /> 编辑
                  </a-menu-item>
                  <a-menu-item key="delete" danger @click="confirmDelete(topic)">
                    <DeleteOutlined /> 删除
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </template>

          <div class="topic-content">
            <a-typography-paragraph :ellipsis="{ rows: 3 }" class="topic-outline">
              {{ topic.outline }}
            </a-typography-paragraph>

            <a-space direction="vertical" style="width: 100%">
              <a-row justify="space-between">
                <a-col>
                  <a-tag color="blue">
                    <QuestionCircleOutlined /> {{ topic.keyQuestions.length }} 个问题
                  </a-tag>
                </a-col>
                <a-col>
                  <a-typography-text type="secondary" style="font-size: 12px">
                    <CalendarOutlined /> {{ formatDate(topic.createdAt) }}
                  </a-typography-text>
                </a-col>
              </a-row>
            </a-space>

            <a-divider style="margin: 12px 0" />

            <a-space style="width: 100%">
              <a-button type="primary" block @click="startInterview(topic._id)">
                <template #icon><PlayCircleOutlined /></template>
                开始访谈
              </a-button>
              <a-button block @click="viewTopicSummaries(topic._id)">
                <template #icon><FileTextOutlined /></template>
                查看总结
              </a-button>
            </a-space>
          </div>
        </a-card>
      </a-col>
    </a-row>

    <!-- Interview Preparation Modal -->
    <a-modal
      v-model:visible="preparingDialogVisible"
      :closable="false"
      :keyboard="false"
      :maskClosable="false"
      :footer="null"
      width="500px"
      centered
    >
      <div class="preparing-content">
        <a-space direction="vertical" align="center" style="width: 100%">
          <LoadingOutlined style="font-size: 48px; color: #1890ff" />
          <a-typography-title :level="3">准备您的访谈</a-typography-title>
          <a-typography-text type="secondary">{{ preparingText }}</a-typography-text>
          <a-progress
            :percent="preparingProgress"
            :status="preparingProgress === 100 ? 'success' : 'active'"
            style="width: 350px"
          />
        </a-space>
      </div>
    </a-modal>

    <!-- Interview Mode Selection Modal -->
    <a-modal
      v-model:visible="modeSelectionDialogVisible"
      title="选择对话模式"
      width="800px"
      :footer="null"
      centered
    >
      <div class="mode-selection-container">
        <a-typography-paragraph style="margin-bottom: 24px; text-align: center">
          请选择您喜欢的对话模式，不同模式将带来不同的访谈体验
        </a-typography-paragraph>
        
        <a-row :gutter="[16, 16]">
          <a-col :span="12" v-for="mode in interviewModes" :key="mode.key">
            <a-card
              :class="['mode-card', { 'mode-card-selected': selectedMode === mode.key }]"
              @click="selectedMode = mode.key"
              hoverable
            >
              <div class="mode-content">
                <div class="mode-header">
                  <span class="mode-icon">{{ mode.icon }}</span>
                  <a-typography-title :level="4" style="margin: 0">
                    {{ mode.name }}
                  </a-typography-title>
                </div>
                
                <a-typography-paragraph type="secondary" style="margin: 16px 0">
                  {{ mode.description }}
                </a-typography-paragraph>
                
                <a-space direction="vertical" size="small" style="width: 100%">
                  <div v-for="feature in mode.features" :key="feature" class="mode-feature">
                    <CheckCircleOutlined style="color: #52c41a; margin-right: 8px" />
                    <span>{{ feature }}</span>
                  </div>
                </a-space>
              </div>
            </a-card>
          </a-col>
        </a-row>
        
        <div style="text-align: center; margin-top: 24px">
          <a-space>
            <a-button @click="modeSelectionDialogVisible = false">
              取消
            </a-button>
            <a-button 
              type="primary" 
              @click="confirmModeAndProceed"
              :disabled="!selectedMode"
            >
              <template #icon><ArrowRightOutlined /></template>
              下一步：选择访谈风格
            </a-button>
          </a-space>
        </div>
      </div>
    </a-modal>

    <!-- Voice Selection Modal (for voice mode) -->
    <a-modal
      v-model:visible="voiceSelectionDialogVisible"
      title="选择访谈音色"
      width="600px"
      :footer="null"
      centered
    >
      <div class="voice-selection-container">
        <a-typography-paragraph style="margin-bottom: 24px; text-align: center">
          请选择 AI 访谈员的声音
        </a-typography-paragraph>
        
        <a-row :gutter="[16, 16]">
          <a-col :span="12" v-for="voice in availableVoices" :key="voice.key">
            <a-card
              :class="['voice-card', { 'voice-card-selected': selectedVoice === voice.key }]"
              @click="selectedVoice = voice.key"
              hoverable
            >
              <div class="voice-content">
                <div class="voice-header">
                  <span class="voice-icon">{{ voice.icon }}</span>
                  <a-typography-title :level="4" style="margin: 0">
                    {{ voice.name }}
                  </a-typography-title>
                </div>
                
                <a-typography-paragraph type="secondary" style="margin: 16px 0">
                  {{ voice.description }}
                </a-typography-paragraph>
                
                <div v-if="selectedVoice === voice.key" class="selection-indicator">
                  <CheckCircleOutlined style="color: #52c41a; font-size: 24px" />
                </div>
              </div>
            </a-card>
          </a-col>
        </a-row>
        
        <div style="text-align: center; margin-top: 24px">
          <a-space>
            <a-button @click="voiceSelectionDialogVisible = false; modeSelectionDialogVisible = true">
              返回
            </a-button>
            <a-button 
              type="primary" 
              @click="confirmVoiceAndProceed"
              :disabled="!selectedVoice"
            >
              <template #icon><ArrowRightOutlined /></template>
              下一步：选择访谈风格
            </a-button>
          </a-space>
        </div>
      </div>
    </a-modal>

    <!-- Interview Style Selection Modal -->
    <a-modal
      v-model:visible="styleSelectionDialogVisible"
      title="选择访谈风格"
      width="800px"
      :footer="null"
      centered
    >
      <div class="style-selection-container">
        <a-typography-paragraph style="margin-bottom: 24px; text-align: center">
          请选择一种适合您的访谈风格，AI 访谈员将以相应的风格与您交流
        </a-typography-paragraph>
        
        <a-row :gutter="[16, 16]">
          <a-col :span="12" v-for="style in interviewStyles" :key="style.key">
            <a-card
              :class="['style-card', { 'style-card-selected': selectedStyle === style.key }]"
              @click="selectedStyle = style.key"
              hoverable
            >
              <div class="style-content">
                <div class="style-header">
                  <span class="style-icon">{{ style.icon }}</span>
                  <a-typography-title :level="4" style="margin: 0">
                    {{ style.name }}
                  </a-typography-title>
                </div>
                
                <a-typography-paragraph type="secondary" style="margin: 16px 0">
                  {{ style.description }}
                </a-typography-paragraph>
                
                <a-space wrap>
                  <a-tag v-for="trait in style.traits" :key="trait" color="blue">
                    {{ trait }}
                  </a-tag>
                </a-space>
              </div>
            </a-card>
          </a-col>
        </a-row>
        
        <div style="text-align: center; margin-top: 24px">
          <a-space>
            <a-button @click="styleSelectionDialogVisible = false">
              取消
            </a-button>
            <a-button 
              type="primary" 
              @click="confirmStyleAndStart"
              :disabled="!selectedStyle"
            >
              <template #icon><PlayCircleOutlined /></template>
              确认并开始访谈
            </a-button>
          </a-space>
        </div>
      </div>
    </a-modal>

    <!-- Camera Permission Modal -->
    <a-modal
      v-model:visible="cameraPermissionDialogVisible"
      title="摄像头权限请求"
      width="500px"
      :footer="null"
      centered
    >
      <div class="camera-permission-container">
        <div style="text-align: center; margin-bottom: 24px">
          <span style="font-size: 48px">📹</span>
        </div>
        
        <a-typography-paragraph style="text-align: center; font-size: 16px; margin-bottom: 12px">
          是否允许开启摄像头？
        </a-typography-paragraph>
        
        <a-alert
          message="隐私说明"
          description="摄像头仅用于面部表情识别，帮助AI更好地理解您的情绪状态。视频数据不会被录制或存储。"
          type="info"
          showIcon
          style="margin-bottom: 24px"
        />
        
        <div style="text-align: center">
          <a-space>
            <a-button 
              @click="handleCameraPermission(false)"
              size="large"
            >
              不允许
            </a-button>
            <a-button 
              type="primary" 
              @click="handleCameraPermission(true)"
              size="large"
            >
              <template #icon><CheckCircleOutlined /></template>
              允许使用摄像头
            </a-button>
          </a-space>
        </div>
      </div>
    </a-modal>

    <!-- Delete Confirmation Modal -->
    <a-modal
      v-model:visible="deleteDialogVisible"
      title="确认删除"
      @ok="deleteTopic"
      @cancel="deleteDialogVisible = false"
      okText="删除"
      okType="danger"
    >
      <p>您确定要删除主题 "{{ topicToDelete?.title }}" 吗？</p>
      <p>此操作不可撤销。</p>
    </a-modal>

    <!-- Interview Selection Modal -->
    <a-modal
      v-model:visible="showInterviewSelectionDialog"
      title="访谈记录"
      width="80%"
      @cancel="cancelViewSummary"
      :footer="null"
    >
      <div class="interview-selection">
        <a-row justify="space-between" align="middle" style="margin-bottom: 16px">
          <a-col>
            <a-typography-text>
              该主题有 {{ selectedTopicInterviews.length }} 个已完成的访谈
            </a-typography-text>
          </a-col>
          <a-col>
            <a-space>
              <a-checkbox
                v-model:checked="selectAll"
                :indeterminate="isIndeterminate"
                @change="handleSelectAll"
              >
                全选
              </a-checkbox>
              <a-button
                type="primary"
                size="small"
                @click="batchDownload"
                :disabled="selectedInterviewIds.length === 0"
              >
                <template #icon><DownloadOutlined /></template>
                批量下载 ({{ selectedInterviewIds.length }})
              </a-button>
              <a-button
                danger
                size="small"
                @click="batchDelete"
                :disabled="selectedInterviewIds.length === 0"
              >
                <template #icon><DeleteOutlined /></template>
                批量删除 ({{ selectedInterviewIds.length }})
              </a-button>
            </a-space>
          </a-col>
        </a-row>

        <a-table
          :columns="interviewColumns"
          :data-source="selectedTopicInterviews"
          :row-selection="{
            selectedRowKeys: selectedInterviewIds,
            onChange: handleSelectionChange
          }"
          :row-key="record => record._id"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'createdAt'">
              {{ new Date(record.createdAt).toLocaleString() }}
            </template>
            <template v-else-if="column.key === 'dialogHistory'">
              <a-tag color="blue">{{ record.dialogHistory?.length || 0 }} 轮</a-tag>
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag color="green">已完成</a-tag>
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-space>
                <a-button type="primary" size="small" @click="viewSummary(record._id)">
                  <template #icon><EyeOutlined /></template>
                  查看
                </a-button>
                <a-button size="small" @click="downloadSummary(record._id)">
                  <template #icon><DownloadOutlined /></template>
                  下载
                </a-button>
                <a-button danger size="small" @click="deleteSummary(record._id)">
                  <template #icon><DeleteOutlined /></template>
                  删除
                </a-button>
              </a-space>
            </template>
          </template>
        </a-table>
      </div>
    </a-modal>
  </div>
</template>

<script>
import { computed, onMounted, ref } from 'vue';
import { useStore } from 'vuex';
import { useRouter } from 'vue-router';
import { message, Modal } from 'ant-design-vue';
import {
  FolderOpenOutlined,
  PlusOutlined,
  MoreOutlined,
  EditOutlined,
  DeleteOutlined,
  PlayCircleOutlined,
  FileTextOutlined,
  QuestionCircleOutlined,
  CalendarOutlined,
  LoadingOutlined,
  DownloadOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  ArrowRightOutlined,
  AudioOutlined
} from '@ant-design/icons-vue';
import { summariesAPI, interviewsAPI } from '../services/api';

export default {
  name: 'HomeView',
  components: {
    FolderOpenOutlined,
    PlusOutlined,
    MoreOutlined,
    EditOutlined,
    DeleteOutlined,
    PlayCircleOutlined,
    FileTextOutlined,
    QuestionCircleOutlined,
    CalendarOutlined,
    LoadingOutlined,
    DownloadOutlined,
    EyeOutlined,
    CheckCircleOutlined,
    ArrowRightOutlined,
    AudioOutlined
  },
  setup() {
    const store = useStore();
    const router = useRouter();
    const deleteDialogVisible = ref(false);
    const topicToDelete = ref(null);
    
    // Interview selection dialog state
    const showInterviewSelectionDialog = ref(false);
    const selectedTopicInterviews = ref([]);
    const currentTopicForSummary = ref(null);
    const selectedInterviewIds = ref([]);
    const selectAll = ref(false);
    const isIndeterminate = ref(false);
    
    // Interview preparation state
    const preparingDialogVisible = ref(false);
    const preparingProgress = ref(0);
    const preparingText = ref('Initializing interview...');
    
    // Interview mode selection state
    const modeSelectionDialogVisible = ref(false);
    const selectedMode = ref(null);
    
    // Interview style selection state
    const styleSelectionDialogVisible = ref(false);
    const selectedStyle = ref(null);
    const pendingTopicId = ref(null);
    
    // Voice selection state (for voice mode)
    const voiceSelectionDialogVisible = ref(false);
    const selectedVoice = ref(null);
    
    // Camera permission state
    const cameraPermissionDialogVisible = ref(false);
    const allowCamera = ref(null);
    const availableVoices = ref([
      {
        key: 'en_man',
        name: '男声',
        icon: '🎤',
        description: '专业清晰的男性声音'
      },
      {
        key: 'en_woman',
        name: '女声',
        icon: '🎵',
        description: '温柔优雅的女性声音'
      }
    ]);
    
    // Interview modes
    const interviewModes = ref([
      {
        key: 'text',
        name: '文字对话模式',
        icon: '📝',
        description: '传统的文字输入与回复方式',
        features: ['支持复制粘贴', '可以编辑修改', '适合深度思考', '保存完整记录']
      },
      {
        key: 'voice',
        name: '语音对话模式',
        icon: '🎙️',
        description: '全程使用语音进行自然对话',
        features: ['自然流畅', '解放双手', 'AI语音回复', '沉浸式体验']
      }
    ]);
    
    const interviewStyles = ref([
      {
        key: 'friendly',
        name: '友好的访谈伙伴',
        icon: '❤️',
        description: '温暖亲切，像朋友聊天一样轻松自在',
        traits: ['轻松愉快', '充满鼓励', '平易近人', '善于倾听']
      },
      {
        key: 'professional',
        name: '专业的访谈专家',
        icon: '🎯',
        description: '正式专业，注重深度和准确性',
        traits: ['逻辑严谨', '深入挖掘', '专业术语', '结构清晰']
      },
      {
        key: 'inspiring',
        name: '启发型访谈导师',
        icon: '💡',
        description: '循循善诱，激发思考和创造力',
        traits: ['启发思考', '引导探索', '鼓励创新', '拓展视野']
      },
      {
        key: 'casual',
        name: '活力访谈主持人',
        icon: '🎉',
        description: '活泼有趣，充满活力和幽默感',
        traits: ['幽默风趣', '充满活力', '互动性强', '气氛活跃']
      }
    ]);
    
    // Get data from store
    const topics = computed(() => store.getters['topics/allTopics'] || []);
    const loading = computed(() => store.getters['topics/isLoading']);
    const error = computed(() => store.getters['topics/error']);
    
    // Table columns for interviews
    const interviewColumns = [
      {
        title: '访谈时间',
        dataIndex: 'createdAt',
        key: 'createdAt',
        width: '25%'
      },
      {
        title: '对话轮次',
        dataIndex: 'dialogHistory',
        key: 'dialogHistory',
        width: '15%'
      },
      {
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        width: '15%'
      },
      {
        title: '操作',
        key: 'actions',
        width: '45%'
      }
    ];
    
    // Fetch topics on mount
    onMounted(async () => {
      await store.dispatch('topics/fetchTopics');
    });
    
    // Navigate to create page
    const navigateToCreate = () => {
      router.push({ name: 'createTopic' });
    };
    
    // Navigate to TTS test page
    const navigateToTTSTest = () => {
      router.push({ name: 'ttsTest' });
    };
    
    // Start interview - first show mode selection
    const startInterview = async (topicId) => {
      pendingTopicId.value = topicId;
      selectedMode.value = null;
      selectedStyle.value = null;
      selectedVoice.value = null;
      modeSelectionDialogVisible.value = true;
    };
    
    // Confirm mode and proceed to next step
    const confirmModeAndProceed = () => {
      if (!selectedMode.value) {
        message.warning('请选择一种对话模式');
        return;
      }
      
      modeSelectionDialogVisible.value = false;
      
      // If voice mode is selected, show voice selection first
      if (selectedMode.value === 'voice') {
        voiceSelectionDialogVisible.value = true;
      } else {
        // For text mode, go directly to style selection
        styleSelectionDialogVisible.value = true;
      }
    };
    
    // Confirm voice and proceed to style selection
    const confirmVoiceAndProceed = () => {
      if (!selectedVoice.value) {
        message.warning('请选择一种音色');
        return;
      }
      
      voiceSelectionDialogVisible.value = false;
      styleSelectionDialogVisible.value = true;
    };
    
    // Confirm style and proceed to camera permission
    const confirmStyleAndStart = async () => {
      if (!selectedStyle.value) {
        message.warning('请选择一种访谈风格');
        return;
      }
      
      styleSelectionDialogVisible.value = false;
      // Show camera permission dialog
      cameraPermissionDialogVisible.value = true;
    };
    
    // Handle camera permission response
    const handleCameraPermission = async (allow) => {
      allowCamera.value = allow;
      cameraPermissionDialogVisible.value = false;
      
      // Now start the interview with camera preference
      await actuallyStartInterview();
    };
    
    // Actually start the interview
    const actuallyStartInterview = async () => {
      preparingDialogVisible.value = true;
      preparingProgress.value = 0;
      preparingText.value = '初始化 AI 访谈系统...';
      
      let progressInterval = null;
      
      try {
        progressInterval = setInterval(() => {
          if (preparingProgress.value < 80) {
            preparingProgress.value += 8;
            
            const progressTexts = {
              8: '加载主题信息...',
              16: '分析访谈大纲...',
              24: '生成评估指标...',
              32: '创建个性化背景问题...',
              40: '配置 AI 访谈助手...',
              48: '优化对话策略...',
              56: '准备深度分析模块...',
              64: '初始化访谈环境...',
              72: '完成最后准备...',
              80: 'AI 就绪，开始访谈...'
            };
            
            if (progressTexts[preparingProgress.value]) {
              preparingText.value = progressTexts[preparingProgress.value];
            }
          }
        }, 400);
        
        const result = await store.dispatch('interview/startInterview', {
          topicId: pendingTopicId.value,
          styleKey: selectedStyle.value,
          mode: selectedMode.value,
          voiceId: selectedVoice.value,  // Pass selected voice for TTS
          allowCamera: allowCamera.value  // Pass camera permission
        });
        
        if (progressInterval) {
          clearInterval(progressInterval);
        }
        
        if (result) {
          preparingProgress.value = 100;
          preparingText.value = 'AI 已就绪！正在进入访谈...';
          
          setTimeout(() => {
            preparingDialogVisible.value = false;
            router.push({ 
              name: 'interview', 
              params: { id: result._id } 
            });
          }, 1500);
        } else {
          preparingDialogVisible.value = false;
          message.error('AI 初始化失败，请重试');
        }
      } catch (error) {
        if (progressInterval) {
          clearInterval(progressInterval);
        }
        preparingDialogVisible.value = false;
        message.error('Failed to initialize AI, please try again');
      }
    };
    
    // View topic summaries
    const viewTopicSummaries = async (topicId) => {
      try {
        const response = await interviewsAPI.getInterviewsByTopic(topicId);
        const interviews = response.data;

        if (!interviews || interviews.length === 0) {
          message.info('该主题暂无已完成的访谈总结');
          return;
        }
        
        // Always show the interview selection dialog, even for single interview
        showInterviewSelectionDialog.value = true;
        selectedTopicInterviews.value = interviews;
        currentTopicForSummary.value = topicId;
        
      } catch (error) {
        console.error('Failed to get topic interviews:', error);
        message.error('获取访谈列表失败');
      }
    };

    // Edit topic
    const editTopic = (topic) => {
      router.push({ 
        name: 'createTopic',
        query: { edit: topic._id }
      });
    };
    
    // Confirm delete
    const confirmDelete = (topic) => {
      topicToDelete.value = topic;
      deleteDialogVisible.value = true;
    };
    
    // Delete topic
    const deleteTopic = async () => {
      if (!topicToDelete.value) return;
      
      try {
        const success = await store.dispatch('topics/deleteTopic', topicToDelete.value._id);
        if (success) {
          message.success('主题删除成功');
          deleteDialogVisible.value = false;
          topicToDelete.value = null;
        } else {
          message.error('删除主题失败');
        }
      } catch (error) {
        message.error('Failed to delete topic');
      }
    };
    
    // Format date
    const formatDate = (dateString) => {
      const date = new Date(dateString);
      return date.toLocaleDateString();
    };
    
    // Handle table selection
    const handleSelectionChange = (selectedRowKeys) => {
      selectedInterviewIds.value = selectedRowKeys;
      const total = selectedTopicInterviews.value.length;
      const selected = selectedRowKeys.length;
      
      selectAll.value = selected === total;
      isIndeterminate.value = selected > 0 && selected < total;
    };
    
    // Handle select all
    const handleSelectAll = (e) => {
      if (e.target.checked) {
        selectedInterviewIds.value = selectedTopicInterviews.value.map(item => item._id);
      } else {
        selectedInterviewIds.value = [];
      }
      isIndeterminate.value = false;
    };
    
    // Cancel view summary
    const cancelViewSummary = () => {
      showInterviewSelectionDialog.value = false;
      selectedInterviewIds.value = [];
      selectedTopicInterviews.value = [];
      currentTopicForSummary.value = null;
      selectAll.value = false;
      isIndeterminate.value = false;
    };
    
    // View single summary
    const viewSummary = (interviewId) => {
      showInterviewSelectionDialog.value = false;
      router.push({
        name: 'summary',
        params: { interviewId }
      });
    };
    
    // Download single summary
    const downloadSummary = async (interviewId) => {
      try {
        const response = await fetch(`/api/summaries/${interviewId}/export`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ format: 'json' })
        });
        
        const data = await response.json();
        if (data.success) {
          const blob = new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' });
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `interview_summary_${interviewId}.json`;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
          
          message.success('总结下载成功');
        } else {
          message.error('下载失败: ' + data.message);
        }
      } catch (error) {
        console.error('Failed to download summary:', error);
        message.error('下载失败');
      }
    };
    
    // Delete single summary
    const deleteSummary = async (interviewId) => {
      Modal.confirm({
        title: '确认删除',
        content: '您确定要删除这个访谈总结吗？此操作不可撤销。',
        okText: '删除',
        okType: 'danger',
        onOk: async () => {
          try {
            console.log('Deleting summary:', interviewId); // Debug log
            const response = await summariesAPI.deleteSummary(interviewId);
            console.log('Delete response:', response); // Debug log
            
            if (response.success) {
              selectedTopicInterviews.value = selectedTopicInterviews.value.filter(
                interview => interview._id !== interviewId
              );
              
              selectedInterviewIds.value = selectedInterviewIds.value.filter(id => id !== interviewId);
              
              const total = selectedTopicInterviews.value.length;
              const selected = selectedInterviewIds.value.length;
              selectAll.value = selected === total && total > 0;
              isIndeterminate.value = selected > 0 && selected < total;
              
              message.success('总结删除成功');
              
              if (selectedTopicInterviews.value.length === 0) {
                cancelViewSummary();
              }
            } else {
              message.error('删除失败: ' + response.message);
            }
          } catch (error) {
            console.error('Failed to delete summary:', error);
            message.error('删除失败');
          }
        }
      });
    };
    
    // Batch download
    const batchDownload = async () => {
      if (selectedInterviewIds.value.length === 0) {
        message.warning('请选择要下载的访谈');
        return;
      }
      
      try {
        for (const interviewId of selectedInterviewIds.value) {
          await downloadSummary(interviewId);
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      } catch (error) {
        console.error('Batch download failed:', error);
      }
    };
    
    // Batch delete
    const batchDelete = async () => {
      if (selectedInterviewIds.value.length === 0) {
        message.warning('请选择要删除的访谈');
        return;
      }
      
      Modal.confirm({
        title: '确认批量删除',
        content: `您确定要删除选中的 ${selectedInterviewIds.value.length} 个访谈总结吗？此操作不可撤销。`,
        okText: '删除',
        okType: 'danger',
        onOk: async () => {
          let successCount = 0;
          let failCount = 0;
          
          for (const interviewId of selectedInterviewIds.value) {
            try {
              const response = await summariesAPI.deleteSummary(interviewId);
              
              if (response.success) {
                successCount++;
              } else {
                failCount++;
              }
            } catch (error) {
              failCount++;
            }
          }
          
          selectedTopicInterviews.value = selectedTopicInterviews.value.filter(
            interview => !selectedInterviewIds.value.includes(interview._id)
          );
          
          selectedInterviewIds.value = [];
          selectAll.value = false;
          isIndeterminate.value = false;
          
          if (successCount > 0) {
            message.success(`成功删除 ${successCount} 个总结${failCount > 0 ? `，${failCount} 个失败` : ''}`);
          }
          
          if (failCount > 0 && successCount === 0) {
            message.error('批量删除失败');
          }
          
          if (selectedTopicInterviews.value.length === 0) {
            cancelViewSummary();
          }
        }
      });
    };
    
    return {
      topics,
      loading,
      error,
      deleteDialogVisible,
      topicToDelete,
      showInterviewSelectionDialog,
      selectedTopicInterviews,
      currentTopicForSummary,
      selectedInterviewIds,
      selectAll,
      isIndeterminate,
      preparingDialogVisible,
      preparingProgress,
      preparingText,
      modeSelectionDialogVisible,
      selectedMode,
      interviewModes,
      voiceSelectionDialogVisible,
      selectedVoice,
      availableVoices,
      styleSelectionDialogVisible,
      selectedStyle,
      interviewStyles,
      confirmVoiceAndProceed,
      cameraPermissionDialogVisible,
      allowCamera,
      handleCameraPermission,
      interviewColumns,
      navigateToCreate,
      navigateToTTSTest,
      startInterview,
      confirmModeAndProceed,
      confirmStyleAndStart,
      viewTopicSummaries,
      editTopic,
      confirmDelete,
      deleteTopic,
      formatDate,
      handleSelectionChange,
      handleSelectAll,
      cancelViewSummary,
      viewSummary,
      downloadSummary,
      deleteSummary,
      batchDownload,
      batchDelete
    };
  }
};
</script>

<style scoped>
.home {
  max-width: 1400px;
  margin: 0 auto;
}

.page-header {
  background: white;
  padding: 24px;
  border-radius: 8px;
  margin-bottom: 24px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.loading-container {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 400px;
}

.topic-card {
  height: 100%;
  transition: all 0.3s;
}

.topic-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

/* Mode selection modal styles */
.mode-selection-container {
  padding: 20px 0;
}

.mode-card {
  transition: all 0.3s;
  cursor: pointer;
  border: 2px solid transparent;
  height: 100%;
}

.mode-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  border-color: #1890ff;
}

.mode-card-selected {
  border-color: #1890ff;
  background-color: #f0f5ff;
}

/* Voice selection modal styles */
.voice-selection-container {
  padding: 20px 0;
}

.voice-card {
  transition: all 0.3s;
  cursor: pointer;
  border: 2px solid transparent;
  height: 100%;
  min-height: 200px;
}

.voice-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  border-color: #1890ff;
}

.voice-card-selected {
  border-color: #1890ff;
  background-color: #f0f5ff;
}

.voice-content {
  text-align: center;
  position: relative;
  padding: 20px;
}

.voice-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.voice-icon {
  font-size: 48px;
}

.voice-content .selection-indicator {
  position: absolute;
  top: 10px;
  right: 10px;
}

.mode-content {
  text-align: center;
}

.mode-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.mode-icon {
  font-size: 48px;
  line-height: 1;
}

.mode-feature {
  display: flex;
  align-items: center;
  text-align: left;
  font-size: 14px;
}

/* Style selection modal styles */
.style-selection-container {
  padding: 20px 0;
}

.style-card {
  transition: all 0.3s;
  cursor: pointer;
  border: 2px solid transparent;
}

.style-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  border-color: #1890ff;
}

.style-card-selected {
  border-color: #1890ff;
  background-color: #f0f5ff;
}

.style-content {
  text-align: center;
}

.style-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.style-icon {
  font-size: 48px;
  line-height: 1;
}

.topic-title {
  margin: 0 !important;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.topic-content {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.topic-outline {
  flex: 1;
  margin-bottom: 16px !important;
  color: #666;
}

.preparing-content {
  padding: 40px 20px;
}

.interview-selection {
  padding: 16px 0;
}

/* Responsive design */
@media (max-width: 768px) {
  .page-header {
    padding: 16px;
  }
  
  .home {
    padding: 0 16px;
  }
}
</style>