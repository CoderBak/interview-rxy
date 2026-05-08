# 继续开发注意事项

## 常见改动入口

- 新增后端接口：在 `backend/routes/` 或顶层路由文件定义路径，新增 controller/service 方法，必要时新增 Mongoose model。
- 修改访谈策略：优先看 `backend/interviewService.js` 的评分阈值、追问次数和 `detectQuestionType()`，配置在 `backend/config.yaml`。
- 修改 AI 输出风格：改 `backend/config.yaml` 的 `interview.interviewerStyles` 或 `backend/prompts.json`。
- 修改总结字段：同步改 `Summary.js`、`summaryService.js`、`interviewService.endInterview()` 和 `frontend/src/views/Summary.vue`。
- 新增前端页面：更新 `frontend/src/router/index.js`，必要时补 Vuex module 或 `services/api.js` 方法。
- 接入新媒体服务：先确认前端 `.env` 地址，再补后端代理或直接调用策略。

## 测试与验证

仓库当前没有自动化测试。提交前至少执行：

```bash
cd frontend && npm run lint
cd frontend && npm run build
cd backend && npm start
```

后端没有 lint/test script，建议用手动流程验证：

1. 创建主题。
2. 开始文字访谈并提交正常回答。
3. 提交过短或无关回答，确认校验和引导。
4. 进入下一题并结束访谈。
5. 查看总结并导出 JSON/文本。
6. 如果改动语音或摄像头，单独验证 TTS、麦克风权限、截图分析和清理。

## 已知风险和技术债

- `start_app.sh` 会自动 `kill -9` 占用后端/前端端口的进程，生产或共享机器上要谨慎使用。
- `backend/config.yaml` 的 CORS 默认是 `'*'`，生产环境应收紧。
- `backend/summaries.js` 保留了 debug/test export 端点，生产环境建议移除或加权限。
- Redis 连接是异步初始化；限流器创建时如果 Redis 尚未连接，会回退到内存 store。
- `Interview.voiceId` 枚举和 TTS voice 配置不完全一致，开放更多音色时要同步。
- 前端存在批量总结 API 包装，但后端没有批量路由。
- `video_server.py` 的模型路径硬编码，迁移部署容易失败。
- 当前截图会落盘保存；如果产品承诺“不存储”，需要实现自动删除或内存处理。

## 发布前检查

- 确认 `backend/.env` 不进入 Git。
- 确认 `AI_API_KEY`、`SESSION_SECRET`、`TTS_API_KEY` 已配置。
- 确认 MongoDB 和可选 Redis 可访问。
- 确认 `frontend/.env.production` 中 API 和 `VUE_APP_VIDEO_SERVER_URL` 与 Nginx 代理一致。
- 确认 `GET /api/status/health`、`GET /api/tts/health`、GPU 服务 `/health` 都正常。
- 修改前端后，生产模式必须重新 `npm run build` 或使用 `./start_app.sh --production`。

## 建议的下一步工程化工作

1. 给后端增加最小 API 测试，至少覆盖 topics、interviews、summaries。
2. 给 AI 服务封装统一 JSON 解析和 schema 校验，减少 prompt 输出格式漂移造成的错误。
3. 把 Python 服务依赖固化成 `requirements.txt` 或独立部署说明。
4. 收敛两套语音识别实现，避免后续维护分叉。
5. 为截图和视频数据增加保留策略、删除任务和用户可见的隐私说明。

