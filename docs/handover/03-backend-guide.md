# 后端交接

## 入口和技术栈

后端入口是 `backend/app.js`，技术栈是 Express 5、Mongoose、Axios、Redis/ioredis。启动时连接 MongoDB，挂载 `/api/topics`、`/api/interviews`、`/api/summaries`、`/api/status`、`/api/tts`，并在生产构建后托管 `frontend/dist/`。

## API 模块

| 路由 | 文件 | 说明 |
| --- | --- | --- |
| `/api/topics` | `backend/topics.js` | 主题 CRUD。 |
| `/api/interviews` | `backend/interviews.js` | 开始访谈、提交回答、下一题、结束访谈、按主题查询。 |
| `/api/summaries` | `backend/summaries.js` | 总结查询、创建、导出、删除。 |
| `/api/status` | `backend/routes/status.js` | 健康检查、队列、指标、AI 降级开关。 |
| `/api/tts` | `backend/routes/tts.js` | TTS 生成、音色、健康检查和缓存清理。 |

## 业务分层

- Controller：`topicController.js`、`interviewController.js`、`summaryController.js` 做参数处理和响应。
- Service：`topicService.js`、`interviewService.js`、`summaryService.js` 承载业务逻辑。
- Model：`Topic.js`、`Interview.js`、`Summary.js` 定义 MongoDB Schema。
- AI：`modelService.js` 是通用 AI 能力，`modelServiceOptimized.js` 优化总结生成。
- Prompt：`backend/prompts.json` 存模板，`services/promptService.js` 注入访谈风格和变量。

## 访谈核心逻辑

`startInterview(topicId, styleKey, mode, voiceId, allowCamera)` 会校验主题，选择访谈风格，并行调用 AI 生成背景问题和评分指标，随后创建 `Interview`。第一条 `dialogHistory` 是 AI 背景问题。

`submitResponse(interviewId, response, emotionalState)` 会保存用户回答，找出当前问题，检测问题类型，然后并行执行：

- `checkOffTopicAndGuide()`：判断偏题并生成引导语。
- `evaluateResponse()`：返回深度评分、缺失点和解释。

评分低于 `config.interview.depthThresholds` 且追问次数未超限时，会调用 `generateDeeperQuestion()`。如果前端传入 `emotionalState`，AI 追问和引导会参考表情分析结果。

`getNextQuestion()` 增加 `currentQuestionIndex`，重置追问计数，调用 `generateTransitionWithContext()` 生成过渡语。问题全部完成时返回 `shouldAutoEnd`。

`endInterview()` 会把未回答问题写入对话历史，标记完成，并并行调用 `generateSummaryOptimized()` 和 `evaluateObjectiveMetricsOptimized()`。最终创建 `Summary` 并把引用写回 `Interview.summary`。

## AI 调用和降级

`services/apiClient.js` 通过 DashScope 兼容的 `/chat/completions` 调用模型。所有请求经过 `aiQueueService`，支持并发限制、队列、超时和重试。`cacheService` 会尝试连接 Redis；失败时缓存功能自动降级。`ENABLE_AI=false` 或 API key 无效时，AI 方法返回默认兜底文案或默认 5 分。

## 限流和监控

`middleware/rateLimiter.js` 提供普通限流、访谈创建限流、AI 操作限流、总结限流和成本限流。`/api/status/*` 可用于排查 MongoDB、Redis、AI 队列和内存状态。

## 修改提示

新增后端能力时，优先按“route -> controller -> service -> model”的现有分层添加。涉及 AI 的功能先在 `prompts.json` 增加模板，再通过 `promptService.buildMessages()` 调用。

