<template>
  <div class="tts-test-container">
    <a-page-header
      title="TTS 语音合成测试"
      sub-title="测试文字转语音功能"
      @back="$router.push('/')"
    />
    
    <a-card class="test-card">
      <!-- 服务状态 -->
      <a-alert
        v-if="serviceStatus"
        :message="serviceStatus.message"
        :type="serviceStatus.type"
        show-icon
        closable
        style="margin-bottom: 24px"
      />
      
      <!-- 测试表单 -->
      <a-form
        :model="formState"
        :label-col="{ span: 4 }"
        :wrapper-col="{ span: 20 }"
        @finish="generateSpeech"
      >
        <!-- 文本输入 -->
        <a-form-item label="输入文本" name="text" :rules="[{ required: true, message: '请输入要转换的文本' }]">
          <a-textarea
            v-model:value="formState.text"
            placeholder="请输入要转换为语音的文本..."
            :rows="4"
            :maxlength="500"
            show-count
          />
        </a-form-item>
        
        <!-- 音色选择 -->
        <a-form-item label="语音音色" name="voiceId">
          <a-select 
            v-model:value="formState.voiceId" 
            placeholder="选择语音音色"
            style="width: 100%"
            @change="onVoiceChange"
          >
            <a-select-option v-for="voice in availableVoices" :key="voice.id" :value="voice.id">
              <div>
                <span>{{ voice.name }}</span>
                <span v-if="voice.isDefault" style="margin-left: 8px; color: #1890ff;">
                  <StarOutlined /> 默认
                </span>
              </div>
              <div style="font-size: 12px; color: #666;">{{ voice.description }}</div>
            </a-select-option>
          </a-select>
        </a-form-item>
        
        <!-- 高级参数 (Higgs-Audio) -->
        <a-collapse style="margin-bottom: 24px">
          <a-collapse-panel key="1" header="高级参数 (Higgs-Audio V2 3B)">
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item label="Temperature" help="控制生成的随机性">
                  <a-slider
                    v-model:value="formState.temperature"
                    :min="0"
                    :max="1"
                    :step="0.05"
                    :marks="{ 0: '0', 0.5: '0.5', 0.8: '0.8', 1: '1' }"
                  />
                  <div class="param-value">当前值: {{ formState.temperature }}</div>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="Top K" help="Top-K 采样参数">
                  <a-slider
                    v-model:value="formState.top_k"
                    :min="1"
                    :max="50"
                    :step="1"
                    :marks="{ 1: '1', 10: '10', 25: '25', 50: '50' }"
                  />
                  <div class="param-value">当前值: {{ formState.top_k }}</div>
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item label="Top P" help="核采样参数">
                  <a-slider
                    v-model:value="formState.top_p"
                    :min="0"
                    :max="1"
                    :step="0.05"
                    :marks="{ 0: '0', 0.5: '0.5', 1: '1' }"
                  />
                  <div class="param-value">当前值: {{ formState.top_p }}</div>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="Max Tokens" help="最大生成令牌数">
                  <a-slider
                    v-model:value="formState.max_new_tokens"
                    :min="256"
                    :max="2048"
                    :step="128"
                    :marks="{ 256: '256', 1024: '1024', 2048: '2048' }"
                  />
                  <div class="param-value">当前值: {{ formState.max_new_tokens }}</div>
                </a-form-item>
              </a-col>
            </a-row>
            <a-divider>模型信息</a-divider>
            <a-descriptions bordered size="small">
              <a-descriptions-item label="模型名称" :span="3">Higgs-Audio-V2-3B</a-descriptions-item>
              <a-descriptions-item label="基础模型" :span="3">3.6B LLM + 2.2B Audio Adapter</a-descriptions-item>
              <a-descriptions-item label="采样率" :span="3">24kHz 高质量音频</a-descriptions-item>
              <a-descriptions-item label="推荐参数" :span="3">
                Temperature: 0.7, Top K: 50, Top P: 0.95, Max Tokens: 1024
              </a-descriptions-item>
            </a-descriptions>
          </a-collapse-panel>
        </a-collapse>
        
        <!-- 操作按钮 -->
        <a-form-item :wrapper-col="{ offset: 4, span: 20 }">
          <a-space>
            <a-button
              type="primary"
              html-type="submit"
              :loading="generating"
              :disabled="!formState.text"
            >
              <template #icon><SoundOutlined /></template>
              生成语音
            </a-button>
            <a-button @click="resetForm">
              <template #icon><ReloadOutlined /></template>
              重置
            </a-button>
            <a-button @click="checkHealth" :loading="checkingHealth">
              <template #icon><HeartOutlined /></template>
              检查服务状态
            </a-button>
          </a-space>
        </a-form-item>
      </a-form>
      
      <!-- 音频播放器 -->
      <div v-if="audioUrl" class="audio-player-section">
        <a-divider>生成结果</a-divider>
        <div class="audio-player">
          <a-card size="small">
            <div class="audio-info">
              <a-tag color="green">Higgs-Audio V2</a-tag>
              <a-tag color="blue">{{ getVoiceName(formState.voiceId) }}</a-tag>
              <a-tag>24kHz 高质量音频</a-tag>
            </div>
            <audio 
              ref="audioPlayer" 
              :src="audioUrl" 
              controls 
              autoplay
              style="width: 100%; margin: 16px 0;"
            ></audio>
            <a-space style="margin-top: 8px">
              <a-button @click="playAudio" type="primary">
                <template #icon><PlayCircleOutlined /></template>
                播放
              </a-button>
              <a-button @click="pauseAudio">
                <template #icon><PauseOutlined /></template>
                暂停
              </a-button>
              <a-button @click="downloadAudio" type="primary" ghost>
                <template #icon><DownloadOutlined /></template>
                下载音频
              </a-button>
              <a-button @click="clearAudio" danger ghost>
                <template #icon><DeleteOutlined /></template>
                清除
              </a-button>
            </a-space>
          </a-card>
        </div>
      </div>
      
      <!-- 历史记录 -->
      <div v-if="history.length > 0" class="history-section">
        <a-divider>历史记录</a-divider>
        <a-list
          :data-source="history"
          :pagination="{ pageSize: 5 }"
        >
          <template #renderItem="{ item }">
            <a-list-item>
              <a-list-item-meta
                :title="item.text"
                :description="`音色: ${getVoiceName(item.voiceId)} | 时间: ${formatTime(item.timestamp)}`"
              >
                <template #avatar>
                  <a-avatar :style="{ backgroundColor: getVoiceColor(item.voiceId) }">
                    {{ getVoiceIcon(item.voiceId) }}
                  </a-avatar>
                </template>
              </a-list-item-meta>
              <template #actions>
                <a-button size="small" @click="playHistoryItem(item)">
                  <PlayCircleOutlined /> 播放
                </a-button>
              </template>
            </a-list-item>
          </template>
        </a-list>
      </div>
    </a-card>
  </div>
</template>

<script>
import { ref, reactive, onMounted } from 'vue';
import { message } from 'ant-design-vue';
import {
  SoundOutlined,
  ReloadOutlined,
  HeartOutlined,
  DownloadOutlined,
  DeleteOutlined,
  PlayCircleOutlined,
  PauseOutlined,
  StarOutlined
} from '@ant-design/icons-vue';

export default {
  name: 'TTSTest',
  components: {
    SoundOutlined,
    ReloadOutlined,
    HeartOutlined,
    DownloadOutlined,
    DeleteOutlined,
    PlayCircleOutlined,
    PauseOutlined,
    StarOutlined
  },
  setup() {
    // 响应式数据
    const formState = reactive({
      text: '您好，欢迎使用AI访谈系统。这是一个文字转语音的测试。',
      voiceId: 'zh_man_sichuan',
      // Higgs-Audio 参数
      temperature: 0.7,
      top_p: 0.95,
      top_k: 50,
      max_new_tokens: 1024
    });
    
    const generating = ref(false);
    const checkingHealth = ref(false);
    const audioUrl = ref('');
    const audioPlayer = ref(null);
    const serviceStatus = ref(null);
    const history = ref([]);
    const availableVoices = ref([]);
    
    // 音色配置（完整16种）
    const voiceColorMap = {
      belinda: '#ff4d4f',
      bigbang_amy: '#e91e63',
      bigbang_sheldon: '#9c27b0',
      broom_salesman: '#673ab7',
      chadwick: '#00bcd4',
      en_man: '#52c41a',
      en_woman: '#faad14',
      fiftyshades_anna: '#ff6b6b',
      mabaoguo: '#ffa500',
      mabel: '#722ed1',
      shrek_donkey: '#4caf50',
      shrek_donkey_es: '#8bc34a',
      shrek_fiona: '#ff69b4',
      shrek_shrek: '#2e7d32',
      vex: '#9c27b0',
      zh_man_sichuan: '#1890ff'
    };
    
    const voiceIconMap = {
      belinda: '🎶',
      bigbang_amy: '🧬',
      bigbang_sheldon: '🚀',
      broom_salesman: '🧹',
      chadwick: '🎭',
      en_man: '🎸',
      en_woman: '🎹',
      fiftyshades_anna: '🌹',
      mabaoguo: '🥋',
      mabel: '🌟',
      shrek_donkey: '🫏',
      shrek_donkey_es: '🇪🇸',
      shrek_fiona: '👸',
      shrek_shrek: '👹',
      vex: '🎨',
      zh_man_sichuan: '🎵'
    };
    
    // 获取音色名称
    const getVoiceName = (voiceId) => {
      const voice = availableVoices.value.find(v => v.id === voiceId);
      return voice?.name || voiceId;
    };
    const getVoiceIcon = (voiceId) => voiceIconMap[voiceId] || '🔊';
    const getVoiceColor = (voiceId) => voiceColorMap[voiceId] || '#1890ff';
    
    // 格式化时间
    const formatTime = (timestamp) => {
      return new Date(timestamp).toLocaleString('zh-CN');
    };
    
    // 生成语音
    const generateSpeech = async () => {
      if (!formState.text.trim()) {
        message.warning('请输入要转换的文本');
        return;
      }
      
      generating.value = true;
      serviceStatus.value = null;
      
      try {
        const response = await fetch('/api/tts/generate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            text: formState.text,
            voiceId: formState.voiceId,
            options: {
              temperature: formState.temperature,
              top_p: formState.top_p,
              top_k: formState.top_k,
              max_new_tokens: formState.max_new_tokens
            }
          })
        });
        
        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.message || '生成失败');
        }
        
        // 获取音频数据
        const audioBlob = await response.blob();
        const url = URL.createObjectURL(audioBlob);
        
        // 清理旧的URL
        if (audioUrl.value) {
          URL.revokeObjectURL(audioUrl.value);
        }
        
        audioUrl.value = url;
        
        // 添加到历史记录
        history.value.unshift({
          text: formState.text,
          voiceId: formState.voiceId,
          timestamp: new Date(),
          audioUrl: url
        });
        
        // 限制历史记录数量
        if (history.value.length > 10) {
          const removed = history.value.pop();
          URL.revokeObjectURL(removed.audioUrl);
        }
        
        message.success('语音生成成功！');
        
        // 自动播放
        setTimeout(() => {
          audioPlayer.value?.play();
        }, 100);
        
      } catch (error) {
        console.error('TTS generation error:', error);
        message.error('语音生成失败: ' + error.message);
        serviceStatus.value = {
          type: 'error',
          message: 'TTS服务错误: ' + error.message
        };
      } finally {
        generating.value = false;
      }
    };
    
    // 检查服务健康状态
    const checkHealth = async () => {
      checkingHealth.value = true;
      serviceStatus.value = null;
      
      try {
        const response = await fetch('/api/tts/health');
        const data = await response.json();
        
        if (data.success && data.data.healthy) {
          const modelInfo = data.data.model_info;
          const gpuInfo = data.data.gpu_info;
          let statusMessage = 'TTS服务运行正常';
          
          if (modelInfo) {
            statusMessage += ` | 模型: ${modelInfo.name || 'Higgs-Audio'}`;
          }
          if (gpuInfo) {
            statusMessage += ` | GPU: ${gpuInfo.device_name || 'Available'}`;
          }
          
          serviceStatus.value = {
            type: 'success',
            message: statusMessage
          };
          message.success('Higgs-Audio TTS服务运行正常');
        } else {
          serviceStatus.value = {
            type: 'warning',
            message: 'TTS服务状态异常: ' + (data.data?.error || '未知错误')
          };
        }
      } catch (error) {
        console.error('Health check error:', error);
        serviceStatus.value = {
          type: 'error',
          message: 'TTS服务不可用，请检查服务器配置'
        };
        message.error('无法连接到TTS服务');
      } finally {
        checkingHealth.value = false;
      }
    };
    
    // 播放音频
    const playAudio = () => {
      if (audioPlayer.value) {
        audioPlayer.value.play();
      }
    };
    
    // 暂停音频
    const pauseAudio = () => {
      if (audioPlayer.value) {
        audioPlayer.value.pause();
      }
    };
    
    // 下载音频
    const downloadAudio = () => {
      if (!audioUrl.value) return;
      
      const a = document.createElement('a');
      a.href = audioUrl.value;
      a.download = `higgs_audio_${formState.voiceId}_${Date.now()}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      
      message.success('Higgs-Audio 音频下载成功');
    };
    
    // 清除音频
    const clearAudio = () => {
      if (audioUrl.value) {
        URL.revokeObjectURL(audioUrl.value);
        audioUrl.value = '';
      }
    };
    
    // 播放历史记录
    const playHistoryItem = (item) => {
      audioUrl.value = item.audioUrl;
      setTimeout(() => {
        audioPlayer.value?.play();
      }, 100);
    };
    
    // 重置表单
    const resetForm = () => {
      formState.text = '';
      formState.voiceId = availableVoices.value.find(v => v.isDefault)?.id || 'zh_man_sichuan';
      // 重置 Higgs-Audio 参数到默认值
      formState.temperature = 0.7;
      formState.top_p = 0.95;
      formState.top_k = 50;
      formState.max_new_tokens = 1024;
      clearAudio();
    };
    
    // 加载可用音色
    const loadAvailableVoices = async () => {
      try {
        const response = await fetch('/api/tts/voices');
        const data = await response.json();
        
        if (data.success) {
          availableVoices.value = data.data;
          // 设置默认音色
          const defaultVoice = data.data.find(v => v.isDefault);
          if (defaultVoice) {
            formState.voiceId = defaultVoice.id;
          }
        }
      } catch (error) {
        console.error('Failed to load voices:', error);
        // 使用默认音色列表（完整16种）
        availableVoices.value = [
          { id: 'belinda', name: 'Belinda', description: 'Belinda voice' },
          { id: 'bigbang_amy', name: 'Amy (Big Bang)', description: 'Amy from The Big Bang Theory' },
          { id: 'bigbang_sheldon', name: 'Sheldon (Big Bang)', description: 'Sheldon from The Big Bang Theory' },
          { id: 'broom_salesman', name: 'Broom Salesman', description: 'Broom salesman voice' },
          { id: 'chadwick', name: 'Chadwick', description: 'Chadwick voice' },
          { id: 'en_man', name: 'English Man', description: 'English male voice' },
          { id: 'en_woman', name: 'English Woman', description: 'English female voice' },
          { id: 'fiftyshades_anna', name: 'Anna (Fifty Shades)', description: 'Anna from Fifty Shades' },
          { id: 'mabaoguo', name: 'Ma Baoguo', description: 'Ma Baoguo voice' },
          { id: 'mabel', name: 'Mabel', description: 'Mabel voice' },
          { id: 'shrek_donkey', name: 'Donkey (Shrek)', description: 'Donkey from Shrek' },
          { id: 'shrek_donkey_es', name: 'Donkey Spanish (Shrek)', description: 'Donkey from Shrek (Spanish)' },
          { id: 'shrek_fiona', name: 'Fiona (Shrek)', description: 'Fiona from Shrek' },
          { id: 'shrek_shrek', name: 'Shrek', description: 'Shrek voice' },
          { id: 'vex', name: 'Vex', description: 'Vex voice' },
          { id: 'zh_man_sichuan', name: 'Sichuan Man', description: 'Sichuan dialect male voice', isDefault: true }
        ];
      }
    };
    
    // 音色切换事件
    const onVoiceChange = (voiceId) => {
      console.log('Voice changed to:', voiceId);
    };
    
    // 组件挂载时检查服务状态和加载音色
    onMounted(() => {
      checkHealth();
      loadAvailableVoices();
    });
    
    return {
      formState,
      generating,
      checkingHealth,
      audioUrl,
      audioPlayer,
      serviceStatus,
      history,
      availableVoices,
      generateSpeech,
      checkHealth,
      playAudio,
      pauseAudio,
      downloadAudio,
      clearAudio,
      playHistoryItem,
      resetForm,
      loadAvailableVoices,
      onVoiceChange,
      getVoiceName,
      getVoiceIcon,
      getVoiceColor,
      formatTime
    };
  }
};
</script>

<style scoped>
.tts-test-container {
  max-width: 1000px;
  margin: 0 auto;
}

.test-card {
  margin-top: 24px;
}

.param-value {
  margin-top: 8px;
  font-size: 12px;
  color: #666;
  text-align: center;
}

.audio-info {
  margin-bottom: 16px;
  text-align: center;
}

.audio-info .ant-tag {
  margin-right: 8px;
}

.audio-player-section {
  margin-top: 32px;
  text-align: center;
}

.audio-player {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.audio-player audio {
  width: 100%;
  max-width: 500px;
}

.history-section {
  margin-top: 32px;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .tts-test-container {
    padding: 16px;
  }
  
  :deep(.ant-form-item-label) {
    text-align: left;
  }
}
</style>