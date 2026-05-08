# 后端函数索引

本文按文件说明后端和 `shared/` 中主要函数、类方法、导出方法的作用。路由文件里的匿名 handler 以“端点”形式说明。

## `backend/app.js`

| 函数/对象 | 作用 |
| --- | --- |
| `connectDB()` | 启动时连接 MongoDB，来自 `backend/db.js`。 |
| `app` | Express 应用实例，挂载 CORS、JSON body、限流、API 路由、静态前端和错误处理中间件。 |
| `app.get(/^(?!\/api).*$/)` | 非 API 路由回退到 `frontend/dist/index.html`，支持 Vue history 模式。 |

## `backend/db.js`

| 函数 | 作用 |
| --- | --- |
| `connectDB()` | 使用 Mongoose 连接数据库，配置连接池、超时、重试写入、autoIndex，并注册连接事件和 SIGINT 优雅关闭。 |

## Topic 模块

| 文件 | 函数 | 作用 |
| --- | --- | --- |
| `topicController.js` | `getAllTopics(req,res)` | 返回所有主题，按创建时间倒序。 |
| `topicController.js` | `createTopic` | Express middleware 数组；先校验/清洗 `title`、`outline`、`keyQuestions`，再创建主题。 |
| `topicController.js` | `getTopicById(req,res)` | 校验 Mongo ObjectId，按 ID 查询主题，不存在时抛 `NotFoundError`。 |
| `topicController.js` | `updateTopic(req,res)` | 校验 ID 和可选字段，更新主题并返回新文档。 |
| `topicController.js` | `deleteTopic(req,res)` | 删除主题，并通过 service 级联删除相关访谈和总结。 |
| `topicService.js` | `getAllTopics()` | 查询所有 `Topic`。 |
| `topicService.js` | `createTopic(topicData)` | 创建并保存主题文档。 |
| `topicService.js` | `getTopicById(id)` | 按 ID 查询主题。 |
| `topicService.js` | `updateTopic(id, topicData)` | 使用 `findByIdAndUpdate` 更新主题并启用 schema 校验。 |
| `topicService.js` | `deleteTopic(id)` | 先查相关 `Interview`，删除对应 `Summary` 和 `Interview`，最后删除 `Topic`。 |
| `Topic.js` | `TopicSchema.pre('save')` | 保存前自动更新 `updatedAt`。 |

## Interview 模块

| 文件 | 函数 | 作用 |
| --- | --- | --- |
| `interviewController.js` | `startInterview(req,res)` | 接收 `topicId/styleKey/mode/voiceId/allowCamera`，创建访谈。 |
| `interviewController.js` | `getInterviewStatus(req,res)` | 按访谈 ID 返回含 `topicId` populate 的访谈状态。 |
| `interviewController.js` | `submitResponse(req,res)` | 校验回答非空和长度，调用 AI 做质量校验，然后提交回答给业务服务。 |
| `interviewController.js` | `getNextQuestion(req,res)` | 推进到下一个主题问题或返回自动结束指令。 |
| `interviewController.js` | `endInterview(req,res)` | 结束访谈并触发总结生成。 |
| `interviewController.js` | `getInterviewsByTopic(req,res)` | 查询某主题下已完成且有总结的访谈。 |
| `interviewController.js` | `confirmLastQuestion(req,res)` | 直接确认进入最后一个问题。 |
| `interviewService.js` | `startInterview(topicId, userSelectedStyleKey, mode, voiceId, allowCamera)` | 校验主题，选择访谈风格，并行生成背景问题和评分指标，创建 `Interview`。 |
| `interviewService.js` | `getInterviewById(id)` | 查询访谈并 populate `topicId`。 |
| `interviewService.js` | `submitResponse(interviewId, response, emotionalState)` | 保存用户回答，并行判断偏题和评分，根据分数决定引导、追问或允许进入下一题。 |
| `interviewService.js` | `getNextQuestion(interviewId)` | 推进问题索引，生成带上下文的过渡语，写入对话历史。 |
| `interviewService.js` | `confirmLastQuestion(interviewId)` | 把当前访谈跳到最后一个关键问题并生成过渡语。 |
| `interviewService.js` | `endInterview(interviewId)` | 标记完成，补齐未回答记录，调用优化 AI 总结和客观评分，创建 `Summary`。 |
| `interviewService.js` | `getCurrentQuestion(interview)` | 读取当前 `currentQuestionIndex` 对应的关键问题。 |
| `interviewService.js` | `detectQuestionType(question)` | 根据中文关键词粗分 `yesno/preference/analytical/regular`，影响追问阈值。 |
| `interviewService.js` | `getCurrentQuestionContext(interview)` | 从 `dialogHistory` 中截取当前主问题相关上下文，供 AI 评价/追问使用。 |
| `interviewService.js` | `getInterviewsByTopic(topicId)` | 查询已完成访谈，并过滤出实际存在 `Summary` 的记录。 |
| `Interview.js` | `InterviewSchema.pre('save')` | 保存前自动更新 `updatedAt`。 |

## Summary 模块

| 文件 | 函数 | 作用 |
| --- | --- | --- |
| `summaryController.js` | `createSummary(req,res)` | 接收外部总结数据并创建 `Summary`。当前主流程通常由 `endInterview()` 自动创建。 |
| `summaryController.js` | `getSummary(req,res)` | 按 `interviewId` 获取总结。 |
| `summaryController.js` | `exportSummary(req,res)` | 调用 service 按 `json` 或 `text` 导出总结。 |
| `summaryController.js` | `getAllSummaries(req,res)` | 返回所有总结，按创建时间倒序。 |
| `summaryController.js` | `deleteSummary(req,res)` | 删除某访谈的总结，并清空 `Interview.summary` 引用。 |
| `summaryService.js` | `getSummaryByInterviewId(interviewId)` | 查找总结；兼容老数据，如果缺 `dialogHistory` 则从访谈补。 |
| `summaryService.js` | `createSummary(summaryData)` | 保存总结文档。 |
| `summaryService.js` | `exportSummary(interviewId, format)` | 组合 `Interview`、`Topic`、`Summary`，输出 JSON 对象或文本内容。 |
| `summaryService.js` | `getAllSummaries()` | 查询所有总结，并 populate 访谈和主题标题。 |
| `summaryService.js` | `deleteSummary(interviewId)` | 删除总结并清理访谈里的 summary 引用。 |

## AI 与 Prompt 模块

| 文件 | 函数/方法 | 作用 |
| --- | --- | --- |
| `modelService.js` | `cleanJsonResponse(response)` | 去除 markdown code fence，从 AI 文本中提取 JSON 字符串。 |
| `modelService.js` | `getSamplingParams(taskType)` | 按任务类型读取 temperature、top_p、max_tokens 等采样参数。 |
| `modelService.js` | `callAI(messages, samplingParams)` | 检查 AI 开关和 API key，调用 `aiClient.chatCompletion()`，不可用时返回 `null`。 |
| `modelService.js` | `checkUnanswerable(currentQuestion, userResponse)` | 判断用户是否无法回答当前问题。 |
| `modelService.js` | `generateBackgroundQuestion(outline, styleKey)` | 根据主题大纲和风格生成开场背景问题，并使用 Redis 缓存。 |
| `modelService.js` | `generateTransition(previousTopic, nextTopic, styleKey)` | 生成两个话题之间的简单过渡语。 |
| `modelService.js` | `generateTransitionWithContext(currentIndex,totalQuestions,recentHistory,nextQuestion,styleKey)` | 基于最近对话、进度和下个问题生成自然过渡语。 |
| `modelService.js` | `evaluateResponse(question,response,questionType,context)` | 评分回答深度，返回分数、维度、缺失点和解释。 |
| `modelService.js` | `generateDeeperQuestion(originalQuestion,response,evaluation,context,styleKey,emotionalState)` | 基于评分缺口和情绪状态生成追问。 |
| `modelService.js` | `handleUnanswerableResponse(originalQuestion,topic,styleKey)` | 用户无法回答时换角度引导。 |
| `modelService.js` | `analyzeInterviewOutline(title,outline,keyQuestions)` | 分析主题并生成评分指标，失败时返回默认 10 项指标。 |
| `modelService.js` | `generateSummary(title,outline,dialogHistory,scoringCriteria)` | 使用 AI 生成总结、评分和评分解释。 |
| `modelService.js` | `evaluateObjectiveMetrics(dialogHistory)` | 按固定客观指标生成评分和解释。 |
| `modelService.js` | `checkOffTopicAndGuide(...)` | 判断回答是否偏题，并生成引导语。 |
| `modelService.js` | `validateResponseQuality(response, question)` | AI 检查回答是否敷衍、无意义或不相关。 |
| `modelServiceOptimized.js` | `evaluateSingleCriterion(criterion,dialogHistory,title,outline)` | 单独评价一个评分指标，限制上下文并缓存结果。 |
| `modelServiceOptimized.js` | `generateTakeaways(title,outline,dialogHistory)` | 从完整或抽样对话中提取关键要点，并缓存结果。 |
| `modelServiceOptimized.js` | `generateSummaryOptimized(title,outline,dialogHistory,scoringCriteria)` | 并行生成 takeaways 和每个评分项，返回对象形式评分。 |
| `modelServiceOptimized.js` | `evaluateObjectiveMetricsOptimized(dialogHistory)` | 并行评价固定客观指标。 |
| `services/promptService.js` | `constructor()` | 加载 `prompts.json` 中的 prompt 配置。 |
| `services/promptService.js` | `getPrompt(promptName)` | 获取指定 prompt，不存在时抛错。 |
| `services/promptService.js` | `formatUserPrompt(promptName, variables)` | 将 `{variable}` 模板变量替换成业务值。 |
| `services/promptService.js` | `getSystemPrompt(promptName, styleKey)` | 获取系统提示，并注入访谈风格名称、描述和风格专属系统提示。 |
| `services/promptService.js` | `buildMessages(promptName, variables, styleKey)` | 构造 Chat Completions 的 `messages` 数组，并追加评分/引导原则。 |
| `services/promptService.js` | `getAvailablePrompts()` | 返回可用 prompt 名称。 |
| `services/promptService.js` | `getPromptUsage()` | 返回 prompt 使用说明元数据。 |

## API Client、队列、缓存、TTS

| 文件 | 函数/方法 | 作用 |
| --- | --- | --- |
| `services/apiClient.js` | `APIClient.constructor(baseURL, timeout)` | 创建 Axios 实例。 |
| `services/apiClient.js` | `APIClient.setupInterceptors()` | 添加请求/响应日志和错误拦截。 |
| `services/apiClient.js` | `APIClient.get/post/put/delete/patch()` | 通用 HTTP 方法封装。 |
| `services/apiClient.js` | `AIAPIClient.constructor()` | 使用 AI 配置初始化专用客户端。 |
| `services/apiClient.js` | `AIAPIClient.setupInterceptors()` | 给 AI 请求添加 Bearer token。 |
| `services/apiClient.js` | `AIAPIClient.chatCompletion(messages, options)` | 将 AI 请求加入队列，调用 `/chat/completions` 并兼容多种响应格式。 |
| `services/aiQueueService.js` | `enqueue(requestFn, options)` | 将 AI 请求加入优先级队列，并返回 promise。 |
| `services/aiQueueService.js` | `processQueue()` | 在并发限制内取出队列任务执行。 |
| `services/aiQueueService.js` | `processRequest(request)` | 执行单个任务，处理超时、重试、指标和事件。 |
| `services/aiQueueService.js` | `shouldRetry(error)` | 判断超时、网络错误和 5xx 是否可重试。 |
| `services/aiQueueService.js` | `calculateRetryDelay(attempt)` | 指数退避计算重试等待时间。 |
| `services/aiQueueService.js` | `updateMetrics(responseTime, success)` | 更新成功/失败次数和平均耗时。 |
| `services/aiQueueService.js` | `getMetrics()` | 返回请求数、成功率、活跃数等指标。 |
| `services/aiQueueService.js` | `clearQueue()` | 清空未执行队列并 reject。 |
| `services/aiQueueService.js` | `getStatus()` | 返回队列长度、活跃请求和可用状态。 |
| `services/cacheService.js` | `connect()` | 初始化 Redis 连接；失败时进入无缓存降级模式。 |
| `services/cacheService.js` | `get/set/delete/deleteByPattern/exists/ttl()` | Redis 基础操作封装。 |
| `services/cacheService.js` | `cacheAIResponse()` / `getCachedAIResponse()` | 按 prompt 类型和参数缓存/读取 AI 结果。 |
| `services/cacheService.js` | `generateAICacheKey(promptType, params)` | 只取字符串/数字参数排序后 MD5，生成稳定缓存 key。 |
| `services/cacheService.js` | `setSession()` / `getSession()` | Redis session 数据读写。 |
| `services/cacheService.js` | `acquireLock()` / `releaseLock()` | 简单分布式锁，释放时校验 token。 |
| `services/cacheService.js` | `getStats()` | 返回 Redis 统计信息。 |
| `services/cacheService.js` | `disconnect()` | 关闭 Redis 连接。 |
| `services/ttsService.js` | `getAuthHeaders()` | 生成 TTS GPU 服务鉴权 header。 |
| `services/ttsService.js` | `getInterviewVoice(interviewId, voiceId)` | 为一次访谈固定音色，保证语音一致性。 |
| `services/ttsService.js` | `textToSpeech(text, voiceOrOptions, options)` | 调 GPU TTS 服务生成音频 Buffer，优先使用音色克隆接口。 |
| `services/ttsService.js` | `batchTextToSpeech(texts, voiceId, options)` | 批量生成语音。 |
| `services/ttsService.js` | `checkHealth()` | 检查远程 TTS 服务健康和 GPU/模型状态。 |
| `services/ttsService.js` | `getAvailableVoices()` | 返回后端配置中的音色列表。 |
| `services/ttsService.js` | `getVoiceDetails(voiceId)` | 获取单个音色配置。 |
| `services/ttsService.js` | `clearInterviewVoice(interviewId)` | 删除访谈音色绑定。 |
| `services/ttsService.js` | `clearRemoteCache()` | 请求远程 TTS 服务清缓存。 |
| `services/ttsService.js` | `clearLocalCache()` | 删除本地 `audio-cache` 中的缓存音频。 |
| `services/ttsService.js` | `pregenerate(texts)` | 预生成常用语音并保存到缓存。 |

## 中间件、配置和工具

| 文件 | 函数/方法 | 作用 |
| --- | --- | --- |
| `middleware/rateLimiter.js` | `createRateLimiter(options)` | 创建 express-rate-limit 实例，Redis 可用时使用 Redis store，否则内存 store。 |
| `middleware/rateLimiter.js` | `createUserLimiter(userId)` | 基于用户 ID 创建限流器。 |
| `middleware/rateLimiter.js` | `dynamicLimiter(req,res,next)` | 根据 AI 队列长度和成功率动态降低限流阈值。 |
| `middleware/rateLimiter.js` | `tieredLimiter(req,res,next)` | 处理白名单/黑名单 IP，再应用普通限流。 |
| `middleware/rateLimiter.js` | `CostBasedLimiter.checkLimit(key,cost)` | 按时间窗口统计成本额度，限制昂贵 AI 操作。 |
| `middleware/rateLimiter.js` | `costLimitMiddleware(costFunction)` | Express middleware，按固定或动态 cost 执行成本限流。 |
| `config/configLoader.js` | `loadYamlConfig()` | 读取 `config.yaml`，替换环境变量，并应用 development override。 |
| `config/configLoader.js` | `loadPrompts()` | 读取并解析 `prompts.json`。 |
| `config/configLoader.js` | `replaceEnvVars(obj)` | 递归替换字符串中的 `${VAR}`。 |
| `config/configLoader.js` | `deepMerge(target, source)` | 递归合并对象配置。 |
| `config/configLoader.js` | `isObject(item)` | 判断是否普通对象。 |
| `config/index.js` | `validateConfig()` | 生产环境检查必需配置，当前主要检查 `AI_API_KEY`。 |
| `utils/validation.js` | `validators.required/length/pattern/email/url/mongoId/array/number/enum/date` | 常用字段校验，失败时抛 `ValidationError`。 |
| `utils/validation.js` | `sanitizers.trim/lowercase/uppercase/stripHtml/escapeHtml/normalizeWhitespace/toNumber/toBoolean/toArray` | 常用输入清洗和类型转换。 |
| `utils/validation.js` | `validate(schema)` | Express middleware factory，按 schema 先清洗再校验 `req.body`。 |
| `utils/errorHandler.js` | `asyncHandler(fn)` | 包装 async controller，把异常交给 `next()`。 |
| `utils/errorHandler.js` | `handleMongoError(error)` | 将 Mongo/Mongoose 错误转成统一业务错误。 |
| `utils/errorHandler.js` | `errorHandler(err,req,res,next)` | 全局错误响应中间件。 |
| `utils/errorHandler.js` | `notFoundHandler(req,res,next)` | 非匹配路由转成 `NotFoundError`。 |
| `utils/responseValidation.js` | `isEmptyResponse()` | 判断回答是否为空。 |
| `utils/responseValidation.js` | `isRepetitiveText()` | 判断是否重复字符或重复模式。 |
| `utils/responseValidation.js` | `isTooShort()` | 去掉空白和标点后判断有效长度。 |
| `utils/responseValidation.js` | `isGibberish()` | 用规则判断是否乱码、键盘乱打或无意义短文本。 |
| `utils/responseValidation.js` | `validateResponse(response, context)` | 综合基础规则和可选 AI 校验，返回可展示的校验结果。 |

## `shared/`

| 文件 | 函数/方法 | 作用 |
| --- | --- | --- |
| `shared/apiClientBase.js` | `request(method,url,data,config)` | 基于 fetch 的通用请求方法，支持超时和 JSON body。 |
| `shared/apiClientBase.js` | `parseError(response)` | 解析错误响应体并生成 Error。 |
| `shared/apiClientBase.js` | `handleError(error)` | 将超时、网络和未知错误统一包装。 |
| `shared/apiClientBase.js` | `setHeader()` / `removeHeader()` | 修改默认请求头。 |
| `shared/apiClientBase.js` | `get/post/put/patch/delete()` | HTTP 便捷方法。 |
| `shared/errorTypes.js` | `ApplicationError.toJSON()` | 标准化错误序列化。 |
| `shared/errorTypes.js` | `ValidationError` / `NotFoundError` / `UnauthorizedError` / `ForbiddenError` / `ConflictError` / `RateLimitError` / `ExternalServiceError` / `AIServiceError` / `DatabaseError` | 统一错误类型，封装状态码、错误码和 details。 |

## 路由端点中的匿名函数

| 文件 | 端点 | 作用 |
| --- | --- | --- |
| `routes/status.js` | `GET /health` | 返回数据库、缓存、AI 队列、内存和 uptime 状态。 |
| `routes/status.js` | `GET /metrics` | 返回缓存、数据库、AI 队列和系统详细指标。 |
| `routes/status.js` | `GET /queue` | 返回 AI 队列状态和指标。 |
| `routes/status.js` | `POST /degradation` | 切换 `ENABLE_AI`，用于临时禁用或恢复 AI。 |
| `routes/tts.js` | `POST /generate` | 生成单条语音，返回音频流。 |
| `routes/tts.js` | `POST /generate-batch` | 批量生成最多 10 条语音。 |
| `routes/tts.js` | `GET /voices` | 返回可用音色。 |
| `routes/tts.js` | `GET /voices/:voiceId` | 返回单个音色详情。 |
| `routes/tts.js` | `GET /styles` | 兼容旧接口，将 voice 列表映射为 style 列表。 |
| `routes/tts.js` | `GET /health` | 检查后端代理到 GPU TTS 服务是否健康。 |
| `routes/tts.js` | `DELETE /cache` | 清理本地和远程 TTS 缓存。当前未做管理员鉴权。 |
| `summaries.js` | `GET /:interviewId/debug` | 调试导出链路，检查访谈、总结和导出字段是否存在。 |
| `summaries.js` | `GET /:interviewId/test-export` | 绕过 service 直接构造导出对象，用于排查。 |

