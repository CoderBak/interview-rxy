# 前端函数索引

本文按前端文件说明主要函数、类方法、Vuex action、页面方法的作用。

## API 与状态管理

### `frontend/src/services/apiClient.js`

| 函数/方法 | 作用 |
| --- | --- |
| Axios request interceptor | 从 `localStorage.authToken` 加 Authorization；开发环境打印请求。 |
| Axios response interceptor | 开发环境打印响应；统一处理 401/403/404/429/500 日志。 |
| `ApiClient.get/post/put/delete/patch()` | 调用 Axios 并返回 `response.data`，失败时进入 `handleError()`。 |
| `ApiClient.handleError(error)` | 如果后端返回 `error.message` 则包装成 Error，否则原样抛出。 |

### `frontend/src/services/api.js`

| 类/方法 | 作用 |
| --- | --- |
| `BaseService.handleRequest(request, options)` | 统一执行 API 请求，失败时交给前端错误处理器并重新抛出。 |
| `TopicsService.getAllTopics()` | `GET /topics`。 |
| `TopicsService.getTopic(id)` | `GET /topics/:id`。 |
| `TopicsService.createTopic(topicData)` | `POST /topics`。 |
| `TopicsService.updateTopic(id, topicData)` | `PUT /topics/:id`。 |
| `TopicsService.deleteTopic(id)` | `DELETE /topics/:id`。 |
| `InterviewsService.startInterview(topicId,styleKey,mode,voiceId,allowCamera)` | `POST /interviews` 创建访谈。 |
| `InterviewsService.getInterviewStatus(id)` | `GET /interviews/:id`。 |
| `InterviewsService.submitResponse(id,response,emotionalState)` | `POST /interviews/:id/response`。 |
| `InterviewsService.getNextQuestion(id)` | `POST /interviews/:id/next`。 |
| `InterviewsService.endInterview(id)` | `POST /interviews/:id/end`。 |
| `InterviewsService.getInterviewsByTopic(topicId)` | `GET /interviews/topic/:topicId`。 |
| `InterviewsService.confirmLastQuestion(id)` | `POST /interviews/:id/confirm-last`。 |
| `SummariesService.getSummary(interviewId)` | `GET /summaries/:interviewId`。 |
| `SummariesService.exportSummary(interviewId,format)` | `POST /summaries/:interviewId/export`。 |
| `SummariesService.getAllSummaries()` | `GET /summaries`。 |
| `SummariesService.deleteSummary(interviewId)` | `DELETE /summaries/:interviewId`。 |
| `SummariesService.batchDeleteSummaries()` / `batchExportSummaries()` | 前端包装已写，但后端目前没有对应批量路由。 |

### `frontend/src/store/index.js`

| Module | Action/Mutation/Getter | 作用 |
| --- | --- | --- |
| `topics` | `fetchTopics` | 拉取主题列表并写入 `topics`。 |
| `topics` | `fetchTopic` | 拉取单个主题并写入 `currentTopic`。 |
| `topics` | `createTopic` | 创建主题并插入列表头部。 |
| `topics` | `updateTopic` | 更新主题并替换列表中的旧项。 |
| `topics` | `deleteTopic` | 删除主题并从本地列表移除。 |
| `interview` | `startInterview` | 创建访谈，写入当前访谈和对话历史。 |
| `interview` | `getInterviewStatus` | 加载访谈状态，设置当前问题为最后一条 AI 消息。 |
| `interview` | `submitResponse` | 提交回答；成功后把用户回答和可能的追问写入本地对话。 |
| `interview` | `getNextQuestion` | 获取下一题，处理自动结束、最后一题确认和普通推进。 |
| `interview` | `confirmLastQuestion` | 请求后端进入最后一题。 |
| `interview` | `endInterview` | 结束访谈并更新本地完成状态。 |
| `summaries` | `getSummary` | 拉取当前总结。 |
| `summaries` | `exportSummary` | 导出总结并保存到 `exportedSummary`。 |
| `summaries` | `fetchAllSummaries` | 拉取全部总结。 |

## 页面组件

### `views/Home.vue`

| 函数 | 作用 |
| --- | --- |
| `navigateToCreate()` | 跳转创建主题页。 |
| `navigateToTTSTest()` | 跳转 TTS 测试页。 |
| `startInterview(topicId)` | 保存待启动主题 ID，并打开模式选择弹窗。 |
| `confirmModeAndProceed()` | 校验模式选择；语音模式进入音色选择，文字模式进入风格选择。 |
| `confirmVoiceAndProceed()` | 校验音色选择后进入风格选择。 |
| `confirmStyleAndStart()` | 校验访谈风格后打开摄像头权限弹窗。 |
| `handleCameraPermission(allow)` | 保存摄像头选择并真正启动访谈。 |
| `actuallyStartInterview()` | 展示准备进度，调用 Vuex `interview/startInterview`，成功后跳转访谈页。 |
| `viewTopicSummaries(topicId)` | 查询某主题已完成访谈并打开总结列表弹窗。 |
| `editTopic(topic)` | 通过 query `edit` 进入主题编辑模式。 |
| `confirmDelete(topic)` | 打开删除主题确认弹窗。 |
| `deleteTopic()` | 调 Vuex 删除主题。 |
| `formatDate(dateString)` | 格式化主题创建日期。 |
| `handleSelectionChange(selectedRowKeys)` | 更新总结列表表格勾选状态。 |
| `handleSelectAll(e)` | 全选/取消全选总结列表。 |
| `cancelViewSummary()` | 关闭总结列表并重置选择状态。 |
| `viewSummary(interviewId)` | 跳转总结页。 |
| `downloadSummary(interviewId)` | 调导出接口，生成 JSON blob 并触发浏览器下载。 |
| `deleteSummary(interviewId)` | 删除单个总结并更新表格。 |
| `batchDownload()` | 循环下载已选访谈总结。 |
| `batchDelete()` | 循环删除已选访谈总结。 |

### `views/CreateTopic.vue`

| 函数 | 作用 |
| --- | --- |
| `isEditing` | computed，根据路由参数或 query 判断创建/编辑模式。 |
| `addQuestion()` | 新增关键问题输入框，最多 10 个。 |
| `removeQuestion(index)` | 删除某个关键问题，至少保留 1 个。 |
| `submitForm()` | 校验表单，过滤空问题，调用创建或更新 action。 |
| `cancel()` | 返回首页。 |

### `views/Interview.vue`

| 函数/computed | 作用 |
| --- | --- |
| `interviewerStyle` | 将风格 key 映射为中文名和图标。 |
| `currentQuestion` | 从对话历史中倒序找最后一条 AI 消息作为当前问题。 |
| `progressPercentage` | 根据当前问题索引计算进度百分比。 |
| `canSubmit` | 判断文字/语音模式下是否有可提交内容。 |
| `startDurationTimer()` | 每秒更新访谈用时。 |
| `formatDuration(seconds)` | 秒数转 `m:ss`。 |
| `formatTime(timestamp)` | 格式化对话消息时间。 |
| `scrollToBottom()` | 滚动对话历史到底部。 |
| `handleNextQuestionClick()` | 如果 AI 建议推进则直接进入下一题，否则弹窗确认。 |
| `proceedToNextQuestion()` | 停止截图、清空表情结果、调用下一题 action，并处理自动结束。 |
| `submitResponse()` | 读取文字或语音回答，停止截图，提交回答和表情分析结果。 |
| `toggleVoiceRecording()` | 开始或停止文字模式中的语音输入。 |
| `changeLanguage(lang)` | 切换语音识别语言。 |
| `clearVoiceTranscript()` | 清空语音识别文本。 |
| `continueVoiceRecording()` | 保留已有文本继续录音。 |
| `handleKeyDown(event)` | 支持 Ctrl/Cmd+Enter 提交。 |
| `endInterview()` | 停摄像头，结束访谈，跳转总结页。 |
| `viewSummary()` | 跳转当前访谈总结页。 |
| `backToHome()` | 返回首页。 |
| `handleVoiceResponse(response)` | 语音模式组件回传回答后提交；必要时触发重新录音。 |
| `switchMode(mode)` | 在语音和文字模式间切换。 |
| `initializeCamera()` | 请求摄像头权限，初始化视频元素和截图服务。 |
| `stopCamera()` | 停止截图、清理截图服务、停止所有视频 track。 |
| `startScreenshotSession()` | 为当前 AI 问题启动截图会话并安排自动停止。 |
| `stopScreenshotSession()` | 停止截图会话，若有截图则请求表情分析。 |
| `analyzeFacialExpressions(sessionId)` | 调视频服务 `/screenshot/analyze/:sessionId`。 |
| `showFacialExpressionAnalysis(analysis)` | 在摄像头区域显示分析结果。 |
| `watch(storeDialogHistory)` | 监听新 AI 消息，自动启动截图会话。 |

### `components/VoiceMode.vue`

| 函数 | 作用 |
| --- | --- |
| `initSpeechRecognition()` | 初始化 Web Speech API，配置连续识别、临时结果、自动静音停止。 |
| `initAudioVisualization()` | 获取麦克风流并用 Canvas 绘制音频频谱。 |
| `stopVisualization()` | 取消动画、关闭 AudioContext、清空画布。 |
| `toggleRecording()` | 根据当前状态开始或停止录音。 |
| `startRecording()` | 启动语音识别。 |
| `stopRecording()` | 停止语音识别并清理静音计时器。 |
| `submitResponse()` | 将识别文本 emit 给父组件。 |
| `playAIResponse(text)` | 调 `/api/tts/generate` 生成音频并播放。 |
| `onAudioEnded()` | 音频播放结束后释放 blob URL，并在自动模式下开始录音。 |
| `switchToTextMode()` | emit `switch-mode` 切到文字模式。 |
| `confirmEndInterview()` | 弹窗确认结束访谈。模板当前主要使用 popconfirm 直接 emit。 |
| `formatTime(timestamp)` | 格式化对话时间。 |
| `scrollToBottom()` | 滚动对话历史到底部。 |
| `watch(currentQuestion)` | 新 AI 问题出现时自动播放 TTS，避免重复播放。 |

### `views/Summary.vue`

| 函数/computed | 作用 |
| --- | --- |
| `ratingsData` | 将 `summary.points` 和 `summary.explanations` 合成列表。 |
| `objectiveMetricsData` | 将 `objectiveScores` 和 `objectiveExplanations` Map 转为表格数据。 |
| `totalScore` / `averageScore` / `highestScore` / `lowestScore` | 计算评分统计。 |
| `getScoreColor(score)` | 根据分数返回展示颜色。 |
| `fetchSummary()` | 拉取总结。 |
| `exportSummary(format)` | 请求导出，并打开导出结果弹窗。 |
| `copyExport()` | 将 JSON 或文本导出内容复制到剪贴板。 |
| `showObjectiveMetrics()` | 打开客观指标弹窗。 |
| `refreshSummary()` | 重新拉取总结。 |
| `backToHome()` | 返回首页。 |

### `views/TTSTest.vue`

| 函数 | 作用 |
| --- | --- |
| `getVoiceName(voiceId)` | 根据音色 ID 返回名称。 |
| `getVoiceIcon(voiceId)` | 根据音色 ID 返回图标字符。 |
| `getVoiceColor(voiceId)` | 根据音色 ID 返回历史记录头像颜色。 |
| `formatTime(timestamp)` | 格式化历史记录时间。 |
| `generateSpeech()` | 调 `/api/tts/generate` 生成语音，创建 blob URL，写入历史并自动播放。 |
| `checkHealth()` | 调 `/api/tts/health` 检查 TTS 服务状态。 |
| `playAudio()` / `pauseAudio()` | 控制当前 audio 元素。 |
| `downloadAudio()` | 下载当前音频 blob。 |
| `clearAudio()` | 释放当前 blob URL 并清空播放器。 |
| `playHistoryItem(item)` | 播放历史记录中的音频。 |
| `resetForm()` | 清空文本、重置默认音色和 Higgs 参数。 |
| `loadAvailableVoices()` | 调 `/api/tts/voices`，失败时使用内置 16 个音色 fallback。 |
| `onVoiceChange(voiceId)` | 当前只打印音色变化日志。 |

## 前端媒体服务

### `services/speechService.js`

| 方法 | 作用 |
| --- | --- |
| `isSupported()` | 判断浏览器是否支持 Web Speech API。 |
| `initializeRecognition()` | 创建 `SpeechRecognition` 并绑定 result/error/start/end。 |
| `setLanguage(language)` | 设置识别语言。 |
| `setInterimResultCallback()` / `setFinalResultCallback()` / `setErrorCallback()` | 注册识别回调。 |
| `start()` | 先请求麦克风权限，再启动识别。 |
| `stop()` | 停止识别。 |

### `services/screenshotService.js`

| 方法 | 作用 |
| --- | --- |
| `initialize(videoElement)` | 保存 video 元素并创建离屏 canvas。 |
| `startScreenshotSession(interviewId, questionIndex)` | 通知视频服务开始截图会话，并安排定时截图。 |
| `scheduleScreenshots()` | 在 0.5、1.5、2.5、3.5、4.5 秒设置截图定时器。 |
| `captureAndSend(timing)` | 从 video 绘制到 canvas，转 JPEG blob 并上传。 |
| `stopSession()` | 清理定时器，通知服务端停止并返回元数据。 |
| `captureNow(label)` | 手动立即截一张图。 |
| `getSessionScreenshots(interviewId)` | 获取某访谈所有截图列表。 |
| `clearTimers()` | 清除截图定时器。 |
| `cleanup()` | 清理 session 状态和计数。 |
| `destroy()` | 清理并释放 video/canvas 引用。 |

### `services/videoRecording.js`

| 方法 | 作用 |
| --- | --- |
| `initialize(stream)` | 保存摄像头 MediaStream。 |
| `startRecording(interviewId, questionIndex)` | 通知服务端创建录制会话，创建 MediaRecorder，并按秒上传 chunk。 |
| `stopRecording()` | 停止 MediaRecorder，上传剩余 chunk，通知服务端停止。 |
| `startChunkUpload()` / `stopChunkUpload()` | 管理周期性 chunk 上传定时器。 |
| `uploadChunks()` | 合并当前 chunk 成 blob 并上传。 |
| `uploadRemainingChunks()` | 上传未发送 chunk。 |
| `startStreamRecording(interviewId, questionIndex)` | 创建会话后通过 WebSocket 低延迟推流。 |
| `startStreamingRecorder()` / `stopStreamingRecorder()` | WebSocket 流式录制的 MediaRecorder 控制。 |
| `getStatus()` | 查询当前录制会话状态。 |
| `getInterviewVideos(interviewId)` | 获取某访谈视频列表。 |
| `cleanup()` | 停录、关闭 WebSocket、清空状态。 |
| `destroy()` | cleanup 后停止 stream tracks。 |

## 模块化语音服务 `frontend/src/services/speech/`

这套模块当前未被主访谈页直接使用，但功能较完整。

| 文件 | 方法 | 作用 |
| --- | --- | --- |
| `index.js` | `initializeSpeechRecognition()` | 组合平台、语言、权限、配置、事件处理模块，创建识别器。 |
| `index.js` | `startListening(options)` | 检查权限、配置连续/追加模式、绑定回调并启动识别。 |
| `index.js` | `stopListening()` / `abortListening()` | 停止或中止识别。 |
| `index.js` | `setupEventHandlers(callbacks)` | 将业务回调交给 `RecognitionEventHandler`。 |
| `index.js` | `retry()` / `continueListening()` | 识别失败或连续模式下自动重启。 |
| `index.js` | `setLanguage()` / `getCurrentLanguage()` / `getSupportedLanguages()` | 语言管理代理方法。 |
| `index.js` | `getAccumulatedText()` / `clearAccumulatedText()` | 文本累积代理方法。 |
| `index.js` | `checkMicrophonePermission()` / `requestMicrophonePermission()` | 权限代理方法。 |
| `index.js` | `performDiagnostics()` / `getStatus()` / `getMicrophoneGuidance()` / `isAvailable()` | 诊断和可用性方法。 |
| `platformDetector.js` | `detectPlatform()` | 识别 OS、浏览器和 userAgent。 |
| `platformDetector.js` | `getPlatformInfo()` / `isMacOSEdge()` / `isSecureContext()` / `getContextInfo()` / `getBrowserName()` / `getOSName()` | 平台信息查询方法。 |
| `permissionManager.js` | `checkMicrophonePermission()` / `requestMicrophonePermission()` | 查询或请求麦克风权限。 |
| `permissionManager.js` | `getPermissionGuidance()` / `handlePermissionError()` | 生成用户可读权限修复建议。 |
| `permissionManager.js` | `getPermissionStatus()` / `isPermissionGranted()` / `waitForPermission()` | 权限状态查询和等待。 |
| `languageManager.js` | `setupLanguage()` / `getPreferredLanguage()` / `tryFallbackLanguage()` | 根据浏览器和平台设置语言并回退。 |
| `languageManager.js` | `setLanguage()` / `getCurrentLanguage()` / `getSupportedLanguages()` / `validateLanguage()` / `getLanguageDisplayName()` | 语言切换和展示。 |
| `textAccumulator.js` | `setMode()` / `addText()` / `getText()` / `clear()` | 管理识别文本累积。 |
| `textAccumulator.js` | `addToHistory()` / `getHistory()` / `clearHistory()` / `getLastEntry()` | 保存识别历史。 |
| `textAccumulator.js` | `getMode()` / `setInterimResultCallback()` / `triggerInterimResult()` | 模式和临时识别回调。 |
| `recognitionConfig.js` | `isSupported()` / `createRecognition()` / `configureRecognition()` | 创建并配置识别器。 |
| `recognitionConfig.js` | `getDefaultConfig()` / `applyPlatformOptimizations()` / `updateConfig()` / `getRecognitionInfo()` / `getDelayConfig()` | 平台优化、配置查询和启动延迟。 |
| `errorHandler.js` | `handleRecognitionError()` / `getErrorInfo()` | 标准化语音识别错误。 |
| `errorHandler.js` | `shouldRetry()` / `getRetryDelay()` / `getRetryStrategy()` | 错误重试策略。 |
| `errorHandler.js` | `resetErrorCount()` / `getErrorCounts()` / `formatErrorForUser()` | 错误计数和用户提示。 |
| `recognitionEventHandler.js` | `setupEventHandlers()` | 绑定 SpeechRecognition 全部事件。 |
| `recognitionEventHandler.js` | `handleStart()` / `handleResult()` / `handleError()` / `handleEnd()` | 处理识别生命周期和结果。 |
| `recognitionEventHandler.js` | `handleSpeechStart()` / `handleSpeechEnd()` / `handleAudioStart()` / `handleAudioEnd()` / `handleNoMatch()` | 处理浏览器音频/语音事件。 |
| `recognitionEventHandler.js` | `isActive()` / `clearCallbacks()` | 查询处理状态和清理回调。 |
| `diagnosticService.js` | `performDiagnostics()` | 汇总平台、浏览器、API、权限和识别器诊断。 |
| `diagnosticService.js` | `getPlatformDiagnostics()` / `getBrowserDiagnostics()` / `getSpeechAPIDiagnostics()` / `getPermissionDiagnostics()` / `getRecognitionDiagnostics()` | 各类诊断详情。 |
| `diagnosticService.js` | `generateRecommendations()` / `diagnoseMacOSEdge()` / `getStatus()` / `generateReport()` | 生成修复建议、专项诊断、状态和报告。 |

## 前端错误处理

| 文件 | 方法 | 作用 |
| --- | --- | --- |
| `utils/errorHandler.js` | `handle()` / `parseError()` / `getStatusMessage()` | Element Plus 版本错误处理；当前项目主要使用 Ant Design Vue，可能是历史遗留。 |
| `utils/errorHandler.js` | `shouldShowNotification()` / `showMessage()` / `showNotification()` / `getErrorTitle()` / `trackError()` | 控制错误展示方式并统计重复错误。 |
| `utils/errorHandler.js` | `handleValidationError()` / `handleAuthError()` / `handleAIServiceError()` | 特定错误类型处理。 |
| `utils/antdErrorHandler.js` | 同名方法 | Ant Design Vue 版本错误处理，逻辑与 `errorHandler.js` 类似，展示组件不同。 |

