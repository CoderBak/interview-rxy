# 项目总览与架构

## 业务目标

项目提供一个“AI 访谈员”应用：用户创建访谈主题后，AI 以指定风格进行访谈，并在访谈中动态评估回答深度、判断是否偏题、生成追问、推进关键问题，最后输出总结和评分。系统支持文字交互、浏览器语音识别、TTS 语音播放、摄像头截图和表情分析。

## 用户主流程

1. 在首页创建或选择 `Topic`，主题包含 `title`、`outline`、`keyQuestions`。
2. 开始访谈时选择 `mode`、`voiceId`、`interviewerStyle`、`allowCamera`。
3. 后端创建 `Interview`，并行生成背景问题和评分指标。
4. 用户回答后，后端进行基础校验、AI 回答质量校验、偏题判断和深度评分。
5. 如果回答不足或偏题，AI 返回引导或追问；否则进入下一题。
6. 访谈结束时后端补齐未回答问题记录，生成 `Summary` 和客观指标。
7. 前端展示总结，支持 JSON 和文本导出。

## 系统边界

```text
Browser Vue app
  -> /api through Express backend
  -> /video-api or VUE_APP_VIDEO_SERVER_URL for screenshot/video service

Express backend
  -> MongoDB: Topic, Interview, Summary
  -> Redis: AI response cache, optional rate-limit store
  -> DashScope-compatible /chat/completions API
  -> Higgs TTS FastAPI service

GPU Python services
  -> higgs_tts_server.py: text-to-speech
  -> video_server.py: screenshot/video storage and MiniCPM-o expression analysis
```

## 数据对象

| 对象 | 文件 | 关键字段 |
| --- | --- | --- |
| Topic | `backend/Topic.js` | `title`、`outline`、`keyQuestions` |
| Interview | `backend/Interview.js` | `topicId`、`status`、`currentQuestionIndex`、`dialogHistory`、`ratingMetrics`、`mode`、`voiceId` |
| Summary | `backend/Summary.js` | `interviewId`、`topicId`、`takeaways`、`points`、`explanations`、`objectiveScores` |

## 访谈推进逻辑

核心在 `backend/interviewService.js`。`startInterview()` 创建访谈并写入第一个 AI 问题。`submitResponse()` 先保存用户回答，再并行执行偏题检查和回答评分；根据评分阈值、问题类型和追问次数决定是否继续追问。`getNextQuestion()` 推进 `currentQuestionIndex` 并生成过渡语。`endInterview()` 标记完成、补写未问问题、调用优化总结服务生成 `Summary`。

## 配置来源

后端配置主要来自 `backend/config/index.js`，它合并 `backend/.env`、`backend/config.yaml` 和 `shared/config.js`。前端使用 `frontend/src/config/index.js`、`frontend/.env.development` 和 `frontend/.env.production`。继续开发时优先改项目局部配置，避免把密钥写入仓库。

