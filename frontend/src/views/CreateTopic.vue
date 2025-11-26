<template>
  <div class="create-topic">
    <a-card :bordered="false">
      <a-page-header
        :title="isEditing ? '编辑访谈主题' : '创建新访谈主题'"
        :sub-title="isEditing ? '更新现有主题详情' : '定义新的访谈主题'"
        @back="cancel"
      />
    </a-card>

    <a-card :bordered="false" style="margin-top: 24px">
      <a-form
        ref="formRef"
        :model="form"
        :rules="rules"
        layout="vertical"
        @finish="submitForm"
      >
        <a-form-item label="主题标题" name="title">
          <a-input
            v-model:value="form.title"
            placeholder="输入访谈主题的描述性标题"
            size="large"
            show-count
            :maxlength="50"
          />
        </a-form-item>

        <a-form-item label="访谈大纲" name="outline">
          <a-textarea
            v-model:value="form.outline"
            placeholder="描述访谈大纲和目标..."
            :auto-size="{ minRows: 4, maxRows: 8 }"
            show-count
            :maxlength="500"
          />
        </a-form-item>

        <a-form-item label="关键问题" name="keyQuestions">
          <a-alert
            message="添加将指导访谈的主要问题"
            type="info"
            show-icon
            style="margin-bottom: 16px"
          />
          
          <a-space direction="vertical" style="width: 100%">
            <div
              v-for="(question, index) in form.keyQuestions"
              :key="`question-${index}`"
              class="question-item"
            >
              <a-input-group compact>
                <a-input
                  v-model:value="form.keyQuestions[index]"
                  :placeholder="`问题 ${index + 1}`"
                  style="width: calc(100% - 50px)"
                  @pressEnter="addQuestion"
                />
                <a-button
                  danger
                  @click="removeQuestion(index)"
                  :disabled="form.keyQuestions.length <= 1"
                >
                  <template #icon><DeleteOutlined /></template>
                </a-button>
              </a-input-group>
            </div>
          </a-space>

          <a-button
            type="dashed"
            block
            @click="addQuestion"
            style="margin-top: 16px"
          >
            <template #icon><PlusOutlined /></template>
            添加更多问题
          </a-button>
        </a-form-item>

        <a-form-item>
          <a-space>
            <a-button
              type="primary"
              html-type="submit"
              :loading="loading"
              size="large"
            >
              <template #icon>
                <SaveOutlined v-if="!isEditing" />
                <EditOutlined v-else />
              </template>
              {{ isEditing ? '更新主题' : '创建主题' }}
            </a-button>
            <a-button size="large" @click="cancel">
              取消
            </a-button>
          </a-space>
        </a-form-item>
      </a-form>
    </a-card>

    <!-- Preview Card -->
    <a-card
      v-if="showPreview"
      :bordered="false"
      style="margin-top: 24px"
      title="主题预览"
    >
      <a-descriptions :column="1">
        <a-descriptions-item label="标题">
          {{ form.title || '还没有标题' }}
        </a-descriptions-item>
        <a-descriptions-item label="大纲">
          {{ form.outline || '还没有大纲' }}
        </a-descriptions-item>
        <a-descriptions-item label="问题">
          <a-list
            size="small"
            :data-source="form.keyQuestions.filter(q => q.trim())"
          >
            <template #renderItem="{ item, index }">
              <a-list-item>
                <a-tag color="blue">Q{{ index + 1 }}</a-tag>
                {{ item }}
              </a-list-item>
            </template>
          </a-list>
        </a-descriptions-item>
      </a-descriptions>
    </a-card>
  </div>
</template>

<script>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useStore } from 'vuex';
import { useRouter, useRoute } from 'vue-router';
import { message } from 'ant-design-vue';
import {
  DeleteOutlined,
  PlusOutlined,
  SaveOutlined,
  EditOutlined
} from '@ant-design/icons-vue';

export default {
  name: 'CreateTopicView',
  components: {
    DeleteOutlined,
    PlusOutlined,
    SaveOutlined,
    EditOutlined
  },
  setup() {
    const store = useStore();
    const router = useRouter();
    const route = useRoute();
    const formRef = ref(null);
    const loading = ref(false);
    const showPreview = ref(false);
    
    // Check if editing mode
    const isEditing = computed(() => !!route.params.id || !!route.query.edit);
    
    // Form data
    const form = reactive({
      title: '',
      outline: '',
      keyQuestions: ['']
    });
    
    // Form validation rules
    const rules = {
      title: [
        { required: true, message: '请输入主题标题', trigger: 'blur' },
        { min: 2, max: 50, message: '标题必须在2到5个字符之间', trigger: 'blur' }
      ],
      outline: [
        { required: true, message: '请输入访谈大纲', trigger: 'blur' },
        { min: 10, message: '大纲至少需要10个字符', trigger: 'blur' }
      ],
      keyQuestions: [
        { 
          required: true,
          validator: async (rule, value) => {
            const validQuestions = value.filter(q => q && q.trim());
            if (validQuestions.length === 0) {
              throw new Error('请至少添加一个问题');
            }
            if (validQuestions.some(q => q.length < 5)) {
              throw new Error('每个问题至少需要5个字符');
            }
          },
          trigger: 'change'
        }
      ]
    };
    
    // Watch form changes to show preview
    watch(() => form, () => {
      showPreview.value = !!(form.title || form.outline || form.keyQuestions.some(q => q));
    }, { deep: true });
    
    // Load topic if editing
    onMounted(async () => {
      const topicId = route.params.id || route.query.edit;
      if (topicId && isEditing.value) {
        try {
          const topic = await store.dispatch('topics/fetchTopic', topicId);
          if (topic) {
            form.title = topic.title;
            form.outline = topic.outline;
            form.keyQuestions = [...topic.keyQuestions];
          }
        } catch (error) {
          message.error('加载主题失败');
          router.push({ name: 'home' });
        }
      }
    });
    
    // Add new question
    const addQuestion = () => {
      if (form.keyQuestions.length >= 10) {
        message.warning('最多允许10个问题');
        return;
      }
      form.keyQuestions.push('');
    };
    
    // Remove question
    const removeQuestion = (index) => {
      if (form.keyQuestions.length > 1) {
        form.keyQuestions.splice(index, 1);
      }
    };
    
    // Submit form
    const submitForm = async () => {
      try {
        await formRef.value.validate();
        
        loading.value = true;
        
        // Filter out empty questions
        const topicData = {
          title: form.title.trim(),
          outline: form.outline.trim(),
          keyQuestions: form.keyQuestions.filter(q => q.trim()).map(q => q.trim())
        };
        
        let success;
        if (isEditing.value) {
          const topicId = route.params.id || route.query.edit;
          success = await store.dispatch('topics/updateTopic', {
            id: topicId,
            ...topicData
          });
        } else {
          success = await store.dispatch('topics/createTopic', topicData);
        }
        
        if (success) {
          message.success(`主题${isEditing.value ? '更新' : '创建'}成功！`);
          router.push({ name: 'home' });
        } else {
          message.error(`${isEditing.value ? '更新' : '创建'}主题失败`);
        }
      } catch (error) {
        if (error.errorFields) {
          message.error('请检查表单并修复错误');
        }
      } finally {
        loading.value = false;
      }
    };
    
    // Cancel and go back
    const cancel = () => {
      router.push({ name: 'home' });
    };
    
    return {
      formRef,
      isEditing,
      form,
      rules,
      loading,
      showPreview,
      addQuestion,
      removeQuestion,
      submitForm,
      cancel
    };
  }
};
</script>

<style scoped>
.create-topic {
  max-width: 800px;
  margin: 0 auto;
}

.question-item {
  margin-bottom: 8px;
}

/* Responsive design */
@media (max-width: 768px) {
  .create-topic {
    padding: 0 16px;
  }
}
</style>