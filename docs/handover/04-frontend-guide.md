# 前端交接

## 技术栈和入口

前端在 `frontend/`，使用 Vue 3、Vue Router、Vuex、Ant Design Vue、Axios。入口是 `frontend/src/main.js`，根组件是 `App.vue`，路由定义在 `frontend/src/router/index.js`。

## 页面结构

| 页面 | 路由 | 文件 | 说明 |
| --- | --- | --- | --- |
| 首页 | `/` | `views/Home.vue` | 展示主题、创建入口、开始访谈、查看总结、批量下载/删除总结。 |
| 创建/编辑主题 | `/create-topic` | `views/CreateTopic.vue` | 编辑 `title`、`outline`、`keyQuestions`。 |
| 访谈页 | `/interview/:id` | `views/Interview.vue` | 文字模式、语音输入、摄像头、截图和访谈推进。 |
| 总结页 | `/summary/:interviewId` | `views/Summary.vue` | 展示评分、客观指标、导出 JSON/文本。 |
| TTS 测试 | `/tts-test` | `views/TTSTest.vue` | 调试 TTS 服务。 |

## 状态管理

`frontend/src/store/index.js` 分为三个 Vuex module：

- `topics`：获取、创建、更新、删除主题。
- `interview`：开始访谈、加载状态、提交回答、下一题、确认最后一题、结束访谈。
- `summaries`：获取、导出和列出总结。

API 封装在 `frontend/src/services/api.js`，底层 Axios 封装在 `frontend/src/services/apiClient.js`。开发环境 API 地址来自 `frontend/.env.development` 和 `frontend/src/config/index.js`。

## 首页启动访谈流程

`Home.vue` 里 `startInterview()` 会依次弹出：

1. 选择模式：`text` 或 `voice`。
2. 语音模式下选择音色：当前 UI 只暴露 `en_man`、`en_woman`。
3. 选择访谈风格：`friendly`、`professional`、`inspiring`、`casual`。
4. 选择是否允许摄像头。
5. 调用 `interview/startInterview`，成功后跳转到 `/interview/:id`。

## 访谈页

`Interview.vue` 根据 `interview.mode` 渲染文字模式或 `components/VoiceMode.vue`。文字模式支持键盘输入、浏览器语音识别、进入下一题、提前结束。语音模式使用 Web Speech API 识别用户回答，并调用 `/api/tts/generate` 播放 AI 问题，播放结束后自动开始录音。

摄像头逻辑在 `Interview.vue` 和 `services/screenshotService.js`。每当 AI 提出新问题，前端在 0.5、1.5、2.5、3.5、4.5 秒截取视频帧上传到 `VUE_APP_VIDEO_SERVER_URL`，停止会话后请求 `/screenshot/analyze/:sessionId`，分析结果显示在摄像头区域，并作为 `emotionalState` 随下一次回答提交给后端。

## 总结页

`Summary.vue` 调用 `summariesAPI.getSummary()` 展示 `takeaways`、主观评分数组和客观评分 Map。导出通过 `POST /api/summaries/:interviewId/export`，格式支持 `json` 和 `text`。

## 前端注意点

- `services/videoRecording.js` 已实现视频录制客户端，但当前访谈页主要使用截图服务，视频录制没有完整接入主流程。
- `services/speech/` 下有一套模块化语音识别实现，但当前 `Interview.vue` 使用的是 `services/speechService.js`。
- `api.js` 暴露了 `batchDeleteSummaries`、`batchExportSummaries`，后端当前没有对应批量路由；首页批量操作实际是循环调用单条删除/下载。
- `CreateTopic.vue` 的标题校验提示写成“2 到 5 个字符”，但规则是 `max: 50`，后续可顺手修正。

