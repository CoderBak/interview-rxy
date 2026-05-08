# AI 与媒体服务

## 文本 AI 服务

后端通过 `backend/services/apiClient.js` 调用兼容 OpenAI Chat Completions 格式的 AI 服务，默认配置在 `backend/config.yaml` 和 `shared/config.js`，模型默认是 `qwen-plus`，API URL 默认是 DashScope 兼容地址。

主要能力在 `backend/modelService.js`：

- 生成背景问题：`generateBackgroundQuestion()`。
- 生成问题过渡：`generateTransitionWithContext()`。
- 评估回答深度：`evaluateResponse()`。
- 判断偏题并生成引导：`checkOffTopicAndGuide()`。
- 生成追问：`generateDeeperQuestion()`。
- 分析访谈大纲生成评分指标：`analyzeInterviewOutline()`。
- 生成总结和客观评分：`generateSummary()`、`evaluateObjectiveMetrics()`。

总结阶段优先使用 `modelServiceOptimized.js`，它会把摘要提取、各评分项、客观指标拆成并行 AI 请求，并使用 Redis 缓存部分结果。

## Prompt 管理

`backend/prompts.json` 是 prompt 模板集中位置，`services/promptService.js` 负责读取模板、替换变量，并注入 `backend/config.yaml` 里定义的访谈风格系统提示。新增 AI 任务时建议先补模板，再在 `modelService.js` 增加方法。

## TTS 链路

前端 `VoiceMode.vue` 调用：

```text
POST /api/tts/generate
```

后端 `routes/tts.js` 将请求交给 `services/ttsService.js`，再转发到 GPU 侧 `higgs_tts_server.py`。TTS 服务支持普通风格生成和基于预定义参考音频的音色克隆：

- `/tts/generate`
- `/tts/generate-with-voice`
- `/tts/batch`
- `/health`

后端配置里列出了 16 个 voice，但当前前端只暴露 `en_man` 和 `en_woman`，`Interview.voiceId` Schema 也只允许这两个值或 `null`。如果要开放更多音色，需要同时修改前端选项、`Interview.js` 枚举和 `backend/config.yaml`。

## 语音识别链路

语音输入依赖浏览器 Web Speech API，不经过后端。文字模式使用 `frontend/src/services/speechService.js`，语音访谈模式在 `VoiceMode.vue` 内部直接创建 `SpeechRecognition`。这意味着不同浏览器表现会不一致，Chrome/Edge 支持最好。

## 摄像头、截图和表情分析

摄像头由浏览器 `getUserMedia()` 获取。截图链路如下：

```text
Interview.vue
  -> screenshotService.startScreenshotSession()
  -> video_server.py /screenshot/start
  -> 5 个时间点上传 /screenshot/upload/:sessionId
  -> /screenshot/stop/:sessionId 写 metadata
  -> /screenshot/analyze/:sessionId 调 MiniCPM-o
  -> analysis 回到前端并传给后端 submitResponse()
```

`video_server.py` 会把截图保存到 `screenshots/<interview_id>/`，并把元数据写入 `session_*.json`。当前 README 中提到“不存储”的隐私表述与实现不完全一致；如果生产环境对隐私敏感，需要改成临时文件、自动删除或明确告知用户。

## 视频录制

`video_server.py` 和 `frontend/src/services/videoRecording.js` 都有视频录制相关接口，支持分块上传、WebSocket 录制、列出和删除视频。但主访谈页面目前没有把视频录制完整接入，只使用截图分析。继续做视频能力时，优先从 `Interview.vue` 接入 `videoRecordingService.initialize()`、`startRecording()` 和 `stopRecording()`。

