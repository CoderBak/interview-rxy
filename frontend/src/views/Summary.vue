<template>
  <div class="summary-container">
    <!-- Loading State -->
    <a-card v-if="loading" :bordered="false">
      <a-skeleton active :paragraph="{ rows: 8 }" />
    </a-card>

    <!-- Error State -->
    <a-alert v-else-if="error" :message="error" type="error" showIcon />

    <!-- Summary Content -->
    <template v-else-if="summary">
      <!-- Summary Header Card -->
      <a-card class="summary-header-card" :bordered="false">
        <a-page-header
          :title="`访谈总结 #${summary.summaryNumber}`"
          :sub-title="summary.topicTitle"
          @back="backToHome"
        >
          <template #extra>
            <a-space>
              <a-button type="primary" @click="exportSummary('json')">
                <template #icon><DownloadOutlined /></template>
                导出 JSON
              </a-button>
              <a-button @click="exportSummary('text')">
                <template #icon><FileTextOutlined /></template>
                导出文本
              </a-button>
              <a-button @click="showObjectiveMetrics">
                <template #icon><BarChartOutlined /></template>
                客观指标
              </a-button>
            </a-space>
          </template>
          <a-descriptions size="small" :column="{ xs: 1, sm: 2, md: 3 }">
            <a-descriptions-item label="生成时间">
              {{ new Date(summary.createdAt).toLocaleString() }}
            </a-descriptions-item>
            <a-descriptions-item label="访谈 ID">
              {{ summary.interviewId }}
            </a-descriptions-item>
            <a-descriptions-item label="总分">
              <a-tag color="blue">{{ totalScore }}/100</a-tag>
            </a-descriptions-item>
          </a-descriptions>
        </a-page-header>
      </a-card>

      <!-- Main Takeaways Card -->
      <a-card class="takeaways-card" :bordered="false">
        <template #title>
          <TrophyOutlined /> 主要亮点
        </template>
        <a-typography-paragraph>
          {{ summary.takeaways }}
        </a-typography-paragraph>
      </a-card>

      <!-- Ratings Card -->
      <a-card class="ratings-card" :bordered="false">
        <template #title>
          <StarOutlined /> 详细评分与解释
        </template>
        
        <a-list
          :data-source="ratingsData"
          :grid="{ gutter: 16, xs: 1, sm: 1, md: 2, lg: 2, xl: 2 }"
        >
          <template #renderItem="{ item }">
            <a-list-item>
              <a-card size="small" hoverable>
                <a-row justify="space-between" align="middle">
                  <a-col :span="20">
                    <a-typography-title :level="5" style="margin: 0">
                      指标 {{ item.index }}
                    </a-typography-title>
                  </a-col>
                  <a-col :span="4" style="text-align: right">
                    <a-tag :color="getScoreColor(item.score)">
                      {{ item.score }}/10
                    </a-tag>
                  </a-col>
                </a-row>
                <a-progress
                  :percent="item.score * 10"
                  :stroke-color="getScoreColor(item.score)"
                  :show-info="false"
                  style="margin: 12px 0"
                />
                <a-typography-paragraph type="secondary" style="margin: 0">
                  {{ item.explanation }}
                </a-typography-paragraph>
              </a-card>
            </a-list-item>
          </template>
        </a-list>

        <!-- Overall Statistics -->
        <a-divider />
        <a-row :gutter="16">
          <a-col :span="8">
            <a-statistic
              title="平均分"
              :value="averageScore"
              :precision="1"
              suffix="/ 10"
            >
              <template #prefix>
                <CalculatorOutlined />
              </template>
            </a-statistic>
          </a-col>
          <a-col :span="8">
            <a-statistic
              title="最高分"
              :value="highestScore"
              suffix="/ 10"
              :value-style="{ color: '#52c41a' }"
            >
              <template #prefix>
                <RiseOutlined />
              </template>
            </a-statistic>
          </a-col>
          <a-col :span="8">
            <a-statistic
              title="最低分"
              :value="lowestScore"
              suffix="/ 10"
              :value-style="{ color: '#ff4d4f' }"
            >
              <template #prefix>
                <FallOutlined />
              </template>
            </a-statistic>
          </a-col>
        </a-row>
      </a-card>

      <!-- Objective Metrics Modal -->
      <a-modal
        v-model:visible="objectiveMetricsVisible"
        title="客观评估指标"
        width="80%"
        :footer="null"
      >
        <a-table
          :columns="objectiveColumns"
          :data-source="objectiveMetricsData"
          :pagination="false"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'score'">
              <a-rate
                :value="record.score / 2"
                disabled
                allow-half
              />
              <span style="margin-left: 8px">{{ record.score }}/10</span>
            </template>
          </template>
        </a-table>
      </a-modal>

      <!-- Export Result Modal -->
      <a-modal
        v-model:visible="exportVisible"
        :title="`导出为 ${exportFormat?.toUpperCase()}`"
        width="70%"
        @ok="copyExport"
        okText="复制到剪贴板"
      >
        <a-card v-if="exportedSummary">
          <template v-if="exportFormat === 'json'">
            <pre class="export-pre">{{ JSON.stringify(exportedSummary, null, 2) }}</pre>
          </template>
          <template v-else>
            <a-typography-paragraph>
              <pre class="export-pre">{{ exportedSummary.content }}</pre>
            </a-typography-paragraph>
          </template>
        </a-card>
      </a-modal>
    </template>

    <!-- No Summary Yet -->
    <a-card v-else :bordered="false">
      <a-result
        status="warning"
        title="总结未就绪"
        sub-title="总结正在生成中，请稍候..."
      >
        <template #extra>
          <a-space>
            <a-button type="primary" @click="refreshSummary" :loading="loading">
              <template #icon><ReloadOutlined /></template>
              刷新
            </a-button>
            <a-button @click="backToHome">
              <template #icon><HomeOutlined /></template>
              返回首页
            </a-button>
          </a-space>
        </template>
      </a-result>
    </a-card>
  </div>
</template>

<script>
import { ref, computed, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { message } from 'ant-design-vue';
import {
  DownloadOutlined,
  FileTextOutlined,
  BarChartOutlined,
  TrophyOutlined,
  StarOutlined,
  CalculatorOutlined,
  RiseOutlined,
  FallOutlined,
  ReloadOutlined,
  HomeOutlined
} from '@ant-design/icons-vue';
import { summariesAPI } from '../services/api';

export default {
  name: 'SummaryView',
  components: {
    DownloadOutlined,
    FileTextOutlined,
    BarChartOutlined,
    TrophyOutlined,
    StarOutlined,
    CalculatorOutlined,
    RiseOutlined,
    FallOutlined,
    ReloadOutlined,
    HomeOutlined
  },
  setup() {
    const router = useRouter();
    const route = useRoute();
    
    // State
    const summary = ref(null);
    const loading = ref(false);
    const error = ref(null);
    const exportedSummary = ref(null);
    const exportFormat = ref(null);
    const exportVisible = ref(false);
    const objectiveMetricsVisible = ref(false);
    
    // Computed
    const ratingsData = computed(() => {
      if (!summary.value?.points || !summary.value?.explanations) return [];
      
      return summary.value.points.map((score, index) => ({
        key: `${index + 1}`,
        index: index + 1,
        score: score,
        explanation: summary.value.explanations[index] || ''
      }));
    });
    
    const objectiveMetricsData = computed(() => {
      if (!summary.value?.objectiveScores || !summary.value?.objectiveExplanations) return [];
      
      // Convert object data from backend to array format for table
      const metrics = Object.keys(summary.value.objectiveScores);
      return metrics.map((metric, index) => ({
        key: `${index + 1}`,
        metric: metric,
        score: summary.value.objectiveScores[metric],
        description: summary.value.objectiveExplanations[metric] || '暂无说明'
      }));
    });
    
    const objectiveColumns = [
      {
        title: '编号',
        dataIndex: 'key',
        key: 'key',
        width: '10%'
      },
      {
        title: '指标',
        dataIndex: 'metric',
        key: 'metric',
        width: '25%'
      },
      {
        title: '分数',
        dataIndex: 'score',
        key: 'score',
        width: '25%'
      },
      {
        title: '描述',
        dataIndex: 'description',
        key: 'description',
        width: '40%'
      }
    ];
    
    const totalScore = computed(() => {
      if (!ratingsData.value.length) return 0;
      return ratingsData.value.reduce((sum, item) => sum + item.score, 0);
    });
    
    const averageScore = computed(() => {
      if (!ratingsData.value.length) return 0;
      return totalScore.value / ratingsData.value.length;
    });
    
    const highestScore = computed(() => {
      if (!ratingsData.value.length) return 0;
      return Math.max(...ratingsData.value.map(item => item.score));
    });
    
    const lowestScore = computed(() => {
      if (!ratingsData.value.length) return 0;
      return Math.min(...ratingsData.value.map(item => item.score));
    });
    
    // Methods
    const getScoreColor = (score) => {
      if (score >= 9) return '#52c41a';
      if (score >= 7) return '#1890ff';
      if (score >= 5) return '#faad14';
      return '#ff4d4f';
    };
    
    const fetchSummary = async () => {
      loading.value = true;
      error.value = null;
      
      try {
        const interviewId = route.params.interviewId;
        const response = await summariesAPI.getSummary(interviewId);
        
        if (response.success) {
          summary.value = response.data;
        } else {
          error.value = response.message || '加载总结失败';
        }
      } catch (err) {
        error.value = '加载总结失败';
        console.error('Error fetching summary:', err);
      } finally {
        loading.value = false;
      }
    };
    
    const exportSummary = async (format) => {
      try {
        const response = await summariesAPI.exportSummary(summary.value.interviewId, format);
        
        if (response.success) {
          exportedSummary.value = response.data;
          exportFormat.value = format;
          exportVisible.value = true;
        } else {
          message.error('导出失败: ' + response.message);
        }
      } catch (err) {
        message.error('导出失败');
        console.error('Error exporting summary:', err);
      }
    };
    
    const copyExport = () => {
      const content = exportFormat.value === 'json' 
        ? JSON.stringify(exportedSummary.value, null, 2)
        : exportedSummary.value.content;
      
      navigator.clipboard.writeText(content).then(() => {
        message.success('已复制到剪贴板！');
        exportVisible.value = false;
      }).catch(() => {
        message.error('复制到剪贴板失败');
      });
    };
    
    const showObjectiveMetrics = () => {
      objectiveMetricsVisible.value = true;
    };
    
    const refreshSummary = () => {
      fetchSummary();
    };
    
    const backToHome = () => {
      router.push({ name: 'home' });
    };
    
    // Lifecycle
    onMounted(() => {
      fetchSummary();
    });
    
    return {
      summary,
      loading,
      error,
      exportedSummary,
      exportFormat,
      exportVisible,
      objectiveMetricsVisible,
      ratingsData,
      objectiveMetricsData,
      objectiveColumns,
      totalScore,
      averageScore,
      highestScore,
      lowestScore,
      getScoreColor,
      exportSummary,
      copyExport,
      showObjectiveMetrics,
      refreshSummary,
      backToHome
    };
  }
};
</script>

<style scoped>
.summary-container {
  max-width: 1200px;
  margin: 0 auto;
}

.summary-header-card {
  margin-bottom: 24px;
}

.takeaways-card {
  margin-bottom: 24px;
}

.ratings-card {
  margin-bottom: 24px;
}

.export-pre {
  background: #f5f5f5;
  padding: 16px;
  border-radius: 4px;
  overflow-x: auto;
  max-height: 500px;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.5;
}

/* Score tag colors */
.ant-tag {
  font-weight: 600;
}

/* Responsive design */
@media (max-width: 768px) {
  .summary-container {
    padding: 0 16px;
  }
  
  .export-pre {
    font-size: 11px;
  }
}
</style>