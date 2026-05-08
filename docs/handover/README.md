# 项目交接文档

这套文档面向第一次接触本仓库的开发者，目标是帮助你快速理解项目做什么、怎么运行、核心代码在哪里、后续改动应该从哪里下手。

## 项目一句话

DeepTalkMultimodal 是一个多模态 AI 智能访谈系统。用户先创建访谈主题和关键问题，然后选择文字或语音访谈模式、AI 访谈风格、是否启用摄像头；系统会自动生成背景问题、根据回答质量决定追问或推进问题、在结束后生成访谈总结和评分。

## 文档阅读顺序

1. [项目总览与架构](./01-overview-and-architecture.md)：先理解业务对象、用户流程和系统边界。
2. [启动、配置与运维](./02-setup-and-operations.md)：本地运行、生产启动、环境变量和健康检查。
3. [后端交接](./03-backend-guide.md)：Express API、MongoDB 模型、AI 调用、总结生成。
4. [前端交接](./04-frontend-guide.md)：Vue 页面、状态管理、语音/摄像头交互入口。
5. [AI 与媒体服务](./05-ai-and-media-services.md)：DashScope 兼容 AI、Higgs TTS、MiniCPM 表情分析。
6. [继续开发注意事项](./06-development-notes.md)：已知风险、常见改动路径、测试与发布建议。
7. [后端函数索引](./07-backend-function-reference.md)：后端 controller、service、AI、缓存、限流、工具函数说明。
8. [前端函数索引](./08-frontend-function-reference.md)：页面方法、Vuex action、前端服务类和语音模块说明。
9. [Python 服务函数索引](./09-python-services-function-reference.md)：TTS、截图、视频、表情分析服务函数说明。
10. [运维脚本函数索引](./10-ops-scripts-function-reference.md)：`start_app.sh` 和 `stop_app.sh` 的 shell 函数说明。

## 仓库结构速览

| 路径 | 作用 |
| --- | --- |
| `frontend/` | Vue 3 前端，使用 Ant Design Vue、Vue Router、Vuex。 |
| `backend/` | Express + Mongoose API 服务，负责主题、访谈、总结、TTS 代理和状态监控。 |
| `shared/` | 前后端共享配置和 API 基础工具。 |
| `video_server.py` | GPU 侧 FastAPI 服务，接收视频/截图并用 MiniCPM-o 分析表情。 |
| `higgs_tts_server.py` | GPU 侧 FastAPI TTS 服务，封装 Higgs-Audio V2。 |
| `start_app.sh` / `stop_app.sh` | 主启动和停止脚本。 |
| `docs/handover/` | 本交接文档目录。 |

## 核心概念

- `Topic`：访谈主题，包括标题、大纲和关键问题。
- `Interview`：一次访谈实例，保存状态、当前问题索引、追问次数、对话历史、模式、风格、音色和摄像头权限。
- `Summary`：访谈结束后的总结、评分、客观指标和完整对话记录。
- `interviewerStyle`：AI 访谈风格，当前有 `friendly`、`professional`、`inspiring`、`casual`。
- `mode`：访谈模式，当前支持 `text` 和 `voice`。

## 最短上手路径

如果只是想跑起来看效果，优先读 [启动、配置与运维](./02-setup-and-operations.md)，准备 `backend/.env`、MongoDB、Node 依赖后运行：

```bash
./start_app.sh --development
```

默认前端入口通常是 `http://localhost:5002` 或脚本输出的 Vue 实际端口，后端 API 是 `http://localhost:3000/api`。
