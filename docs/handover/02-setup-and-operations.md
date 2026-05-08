# 启动、配置与运维

## 基础依赖

- Node.js 14+，分别安装 `backend/` 和 `frontend/` 的 npm 依赖。
- MongoDB 4.4+，默认库名 `interview_db`。
- Redis 6+ 可选，用于 AI 响应缓存和部分限流能力；不可用时服务会降级运行。
- Chrome/Edge 等支持 Web Speech API 的浏览器，用于语音输入。
- GPU 服务可选但影响多模态体验：`higgs_tts_server.py` 负责 TTS，`video_server.py` 负责截图/表情分析。

## 环境变量

后端本地配置放在 `backend/.env`。可从 `backend/.env.example` 或根目录 `.env.example` 复制后修改：

```bash
cp backend/.env.example backend/.env
```

重点变量：

- `AI_API_KEY`、`AI_API_URL`、`AI_MODEL`：AI 模型服务。
- `MONGODB_URI`：MongoDB 连接。
- `REDIS_HOST`、`REDIS_PORT`：Redis，可留默认。
- `ENABLE_TTS`、`TTS_SERVICE_URL`、`TTS_API_KEY`：TTS 服务。
- `PORT`、`HOST`、`FRONTEND_URL` 或 CORS 相关变量：端口和跨域。

前端开发环境在 `frontend/.env.development`，生产环境在 `frontend/.env.production`。截图服务地址由 `VUE_APP_VIDEO_SERVER_URL` 控制。

## 推荐启动方式

一键开发启动：

```bash
./start_app.sh --development
```

脚本会检查 Node、MongoDB、Redis、TTS、Nginx、端口，安装 npm 依赖，启动后端和 Vue dev server。停止：

```bash
./stop_app.sh
```

手动启动：

```bash
cd backend && npm install && npm run dev
cd frontend && npm install && npm run serve
```

生产构建：

```bash
./start_app.sh --production
USE_PM2=true ./start_app.sh --production
```

生产模式会构建 `frontend/dist/`，脚本期望 Nginx 在 5000 端口提供 HTTPS 访问。

## GPU 服务启动

TTS 服务：

```bash
TTS_API_KEY=tts-key python higgs_tts_server.py --host 0.0.0.0 --port 8001
```

截图/表情分析服务：

```bash
python video_server.py
```

注意：`video_server.py` 中 MiniCPM-o 模型路径当前硬编码为 `/fs/fast/u2023202305/models/openbmb/MiniCPM-o-2_6`，换机器部署必须修改或参数化。

## 健康检查

- 后端健康：`GET /api/status/health`
- AI 队列：`GET /api/status/queue`
- 系统指标：`GET /api/status/metrics`
- TTS 代理健康：`GET /api/tts/health`
- TTS GPU 服务：`GET http://localhost:8001/health`
- 视频服务：`GET http://localhost:8002/health`

## 运行产物

`logs/` 保存脚本启动日志，`pids/` 保存进程号，`audio-cache/` 保存本地音频缓存，Python 服务会在工作目录下创建 `videos/` 和 `screenshots/`。

