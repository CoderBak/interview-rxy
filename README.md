# AI 智能访谈系统

## 📋 项目概述

这是一个基于人工智能的智能访谈系统，通过多模态AI技术（语言、视觉、语音）提供接近真人访谈员的交互体验。系统能够根据受访者的回答质量和情绪状态动态调整访谈策略，实现个性化、人性化的智能访谈。

### 🎯 核心价值
- **智能化程度高**：AI自动生成问题、评估回答、决定追问策略
- **情绪感知能力**：通过面部表情分析理解受访者状态，提供贴心响应
- **多模态交互**：支持文字、语音、视觉多种交互方式
- **个性化体验**：根据不同用户状态提供差异化访谈体验

## 🌟 核心特性

### 智能功能
- **🤖 AI驱动访谈**
  - 智能生成背景问题和主题问题
  - 实时评估回答深度（1-10分）
  - 自适应追问机制（基于分数、次数、问题类型）
  - 自然的话题过渡和引导

- **😊 情绪感知系统**
  - MiniCPM-o 2.6模型分析面部表情
  - 识别紧张、困惑、自信等情绪状态
  - AI根据情绪动态调整提问策略
  - 提供更人性化的访谈体验

- **🎯 智能追问机制**
  - 背景问题：最多追问2次
  - 常规问题：最多追问3次
  - 是否/偏好类：最多追问1次
  - 基于深度评分的差异化追问

- **📊 自动评分系统**
  - 10个主题相关评分指标
  - 5个客观评分维度（完成度、逻辑性、流畅度、相关性、深度）
  - 详细的评分理由说明
  - 完整的访谈总结报告

### 交互模式

#### ⌨️ 文字模式
- 传统键盘输入
- 语音转文字辅助输入
- Ctrl+Enter快捷键提交
- 实时输入提示

#### 🎤 语音模式
- **全程语音交互**：打电话式自然对话
- **自动录音功能**：AI说完后300ms自动开始
- **静音检测**：1.5秒静音自动提交
- **实时转写**：语音实时转换为文字显示
- **TTS语音合成**：Higgs-Audio V2 3B高质量语音
- **音色选择**：男声/女声可选

#### 📷 摄像头功能（可选）
- **面部表情捕获**：5个时间点截图（0.5s、1.5s、2.5s、3.5s、4.5s）
- **情绪分析**：分析整体情绪和面部特征
- **隐私保护**：仅用于当前会话，不存储
- **视觉反馈**：分析结果以70%透明度显示

### 技术亮点
- **⚡ 并行处理**：偏题检查和深度评估同时进行
- **🔄 实时反馈**：语音波形可视化、实时状态显示
- **🎨 个性化体验**：4种访谈风格、2种TTS音色
- **📈 性能优化**：Redis缓存、队列管理、限流保护
- **🔒 隐私安全**：本地数据存储、HTTPS加密传输

## 🚀 快速开始

### 系统要求

#### 基础环境
- **Node.js** 14.0+
- **MongoDB** 4.4+
- **Redis** 6.0+（可选，用于缓存优化）
- **浏览器**：Chrome/Edge/Firefox最新版

#### GPU服务器要求（面部分析和TTS）
- **显卡**：NVIDIA A800或同等级别
- **显存**：至少16GB
- **系统**：Ubuntu 20.04+
- **Python**：3.8+

### 🔧 安装部署

#### 1. 克隆项目
```bash
git clone <repository-url>
cd /root/shx/2
```

#### 2. 配置环境变量
创建 `backend/.env` 文件：
```bash
# AI配置
AI_API_KEY=your-api-key-here
AI_MODEL=qwen-plus
ENABLE_AI=true
AI_MAX_CONCURRENT=5
AI_TIMEOUT=30000

# TTS语音服务
ENABLE_TTS=true
TTS_SERVICE_URL=http://localhost:8001
TTS_API_KEY=tts-key
TTS_SERVICE_TYPE=higgs

# 数据库配置
MONGODB_URI=mongodb://localhost:27017/interview_db
REDIS_HOST=localhost
REDIS_PORT=6379

# 服务端口
PORT=3000
FRONTEND_PORT=5002

# 生产环境
NODE_ENV=production  # 或 development
```

#### 3. 启动系统

##### 开发模式（推荐初次使用）
```bash
# 默认开发模式，自动热重载
./start_app.sh

# 或显式指定
./start_app.sh --development
```
访问地址：http://localhost:5002

##### 生产模式（正式部署）
```bash
# 构建优化版本，通过Nginx提供服务
./start_app.sh --production

# 跳过重建（如果已构建）
./start_app.sh --production --no-rebuild
```
访问地址：https://服务器IP:5000

##### 使用PM2管理（推荐生产环境）
```bash
USE_PM2=true ./start_app.sh --production
```

#### 4. 停止系统

```bash
# 正常停止
./stop_app.sh

# 强制停止（如果进程卡住）
./stop_app.sh --force

# 停止并清理缓存
./stop_app.sh --clean

# 生产模式停止（包括Nginx）
./stop_app.sh --production --stop-nginx
```

## 📖 详细使用指南

### 第一步：创建访谈主题

1. **进入主页**，点击"创建新主题"
2. **填写主题信息**：
   - **标题**：如"用户体验调研"、"产品反馈访谈"
   - **访谈大纲**：描述访谈背景和目的（200-500字）
   - **关键问题**：设置5-10个核心问题，每行一个
3. **保存主题**，系统自动生成评分指标

### 第二步：配置访谈

#### 2.1 选择访谈主题
从已创建的主题列表中选择

#### 2.2 选择访谈风格
- **🤗 友好的访谈伙伴**：温暖亲切，像朋友聊天
- **💼 专业的访谈专家**：正式专业，注重深度
- **💡 启发型访谈导师**：循循善诱，激发思考  
- **🎉 活力访谈主持人**：活泼有趣，充满活力

#### 2.3 选择交互模式
- **文字模式**：适合办公环境，支持深思熟虑
- **语音模式**：自然对话，解放双手

#### 2.4 音色选择（语音模式）
- **男声**：专业清晰
- **女声**：温柔优雅

#### 2.5 摄像头权限
- **允许**：启用面部表情分析，获得情绪感知体验
- **拒绝**：正常访谈，不进行表情分析

### 第三步：进行访谈

#### 访谈流程
```mermaid
graph LR
    A[背景了解] --> B[主题问题]
    B --> C[智能追问]
    C --> D[下一话题]
    D --> E[访谈总结]
```

#### 智能交互特性

##### 🧠 情绪响应机制

| 情绪状态 | AI响应策略 | 实际表现 |
|---------|-----------|---------|
| 😰 紧张/焦虑 | 温和耐心 | 使用鼓励性语言，降低问题难度，给予更多引导 |
| 😕 困惑 | 澄清解释 | 重新表述问题，提供具体例子，简化表达 |
| 😊 自信/放松 | 深入探讨 | 提出挑战性问题，期待详细回答，减少引导 |

##### 📊 追问决策机制

**背景问题逻辑**：
- 分数≥8分：不追问
- 分数6-7分且已追问1次：不追问
- 分数<6分且追问<2次：追问

**常规问题逻辑**：
- 分数≥8分：不追问
- 分数6-7分且追问≥2次：不追问
- 分数<6分且追问<3次：追问

**是否/偏好类问题**：
- 分数≥4分：不追问
- 分数<4分且未追问：追问一次

##### 🎯 偏题处理
- 轻微延伸：可以接受
- 明显偏题：温和引导回主题
- 考虑情绪：困惑时更宽容

### 第四步：查看结果

#### 访谈总结包含
1. **关键收获**：主要发现和洞察
2. **详细评分**：
   - 10个主题指标（基于访谈内容定制）
   - 5个客观指标（通用评价维度）
   - 每项1-10分，附详细理由
3. **完整对话**：时间轴形式的问答记录
4. **导出功能**：支持JSON/PDF格式

## 🏗️ 系统架构

### 技术栈
```yaml
前端技术:
  - 框架: Vue 3 (Composition API)
  - UI库: Ant Design Vue 3.x
  - 路由: Vue Router 4
  - 状态: Vuex 4
  - 构建: Vue CLI 5

后端技术:
  - 运行时: Node.js 14+
  - 框架: Express 4
  - 数据库: MongoDB 4.4 + Mongoose
  - 缓存: Redis 6
  - 队列: 自实现优先级队列

AI模型:
  - 语言模型: Qwen-Plus (可配置其他)
  - 视觉模型: MiniCPM-o 2.6 (8B参数)
  - 语音模型: Higgs-Audio V2 3B (3.6B LLM + 2.2B Adapter)

部署架构:
  - Web服务器: Nginx
  - 进程管理: PM2
  - 内网穿透: SSH反向隧道 / frp
  - 证书: 自签名SSL (开发) / Let's Encrypt (生产)
```

### 端口分配
| 端口 | 服务 | 说明 |
|-----|------|------|
| 3000 | 后端API | Express服务器 |
| 5002 | 前端开发 | Vue开发服务器 |
| 5000 | 生产前端 | Nginx HTTPS |
| 8001 | TTS服务 | GPU服务器语音合成 |
| 8002 | 视频服务 | 截图和分析服务 |
| 27017 | MongoDB | 数据库服务 |
| 6379 | Redis | 缓存服务 |

### 数据流架构
```
用户输入 → 前端验证 → 后端API → AI处理 → 响应生成 → 前端展示
    ↓                                ↑
摄像头截图 → MiniCPM-o分析 → 情绪状态 ↗
```

### 核心模块
1. **访谈管理模块**：主题创建、访谈流程控制
2. **AI交互模块**：问题生成、回答评估、追问决策
3. **语音处理模块**：语音识别、TTS合成、音频控制
4. **视觉分析模块**：截图捕获、表情分析、情绪识别
5. **数据存储模块**：MongoDB持久化、Redis缓存
6. **性能优化模块**：队列管理、并发控制、限流保护

## ⚙️ 高级配置

### 访谈参数配置
编辑 `backend/config.yaml`：
```yaml
interview:
  # 追问次数限制
  maxFollowUps:
    background: 2      # 背景问题
    regular: 3         # 常规问题
  
  # 深度评分阈值
  depthThresholds:
    excellent: 8       # 优秀（不需要追问）
    good: 6           # 良好（可能轻度追问）
    needsMore: 4      # 需要追问
  
  # 访谈时长
  maxDuration: 3600   # 最长时长（秒）
  
  # AI参数
  ai:
    temperature: 0.7   # 创造性（0-1）
    maxTokens: 2048    # 最大回复长度
```

### 性能优化配置
```yaml
performance:
  # 并发控制
  maxConcurrent: 5     # AI最大并发请求
  queueSize: 100       # 队列最大长度
  
  # 缓存策略
  cache:
    ttl: 900          # 缓存时间（秒）
    maxSize: 1000     # 最大缓存条目
  
  # 限流配置
  rateLimit:
    general: 100/15min     # 通用限流
    interview: 10/hour     # 访谈创建限流
    ai: 30/5min           # AI操作限流
```

## 🛠️ 运维管理

### 日志管理
```bash
# 查看实时日志
tail -f logs/backend.log        # 后端日志
tail -f logs/frontend-*.log     # 前端日志

# PM2日志（如果使用）
pm2 logs backend
pm2 logs frontend

# 清理历史日志
find logs -name "*.log" -mtime +30 -delete
```

### 数据备份
```bash
# MongoDB备份
mongodump --uri="mongodb://localhost:27017/interview_db" \
          --out=./backups/$(date +%Y%m%d)

# 恢复数据
mongorestore --uri="mongodb://localhost:27017/interview_db" \
             ./backups/20240101

# 配置备份
tar -czf config-backup-$(date +%Y%m%d).tar.gz \
    backend/.env backend/config.yaml *.json
```

### 健康检查
```bash
# 系统健康状态
curl http://localhost:3000/api/status/health

# AI队列状态
curl http://localhost:3000/api/status/queue

# 详细指标
curl http://localhost:3000/api/status/metrics

# TTS服务状态
curl http://localhost:8001/api/tts/health
```

### 性能监控
- **响应时间**：P95 < 2秒
- **并发用户**：支持100+
- **队列延迟**：< 5秒
- **缓存命中率**：> 60%

## 🔧 故障排除

### 常见问题及解决方案

#### 1. 端口被占用
```bash
# 错误信息：Port 3000 is already in use
# 解决方案：
lsof -i:3000                    # 查看占用进程
kill -9 <PID>                   # 终止进程
# 或使用其他端口
PORT=3001 ./start_app.sh
```

#### 2. MongoDB连接失败
```bash
# 检查MongoDB状态
sudo systemctl status mongod
# 启动MongoDB
sudo systemctl start mongod
# 检查连接
mongo --eval "db.adminCommand('ping')"
```

#### 3. Redis连接问题
```bash
# 检查Redis状态
redis-cli ping
# 启动Redis
sudo systemctl start redis
# 测试连接
redis-cli set test "ok" && redis-cli get test
```

#### 4. TTS服务不可用
```bash
# 检查SSH隧道
ps aux | grep "ssh.*8001"
# 重建隧道
ssh -N -R 8001:localhost:8001 -i ~/.ssh/key user@gpu-server
# 使用screen保持隧道
screen -S tts-tunnel
ssh -N -R 8001:localhost:8001 user@gpu-server
# Ctrl+A, D 脱离screen
```

#### 5. 前端构建失败
```bash
cd frontend
rm -rf node_modules package-lock.json
npm cache clean --force
npm install
npm run build
```

#### 6. GPU服务器问题
```bash
# 检查GPU状态
nvidia-smi
# 检查Python环境
python -c "import torch; print(torch.cuda.is_available())"
# 重启视频服务
pkill -f video_server.py
cd /root/shx/2 && python video_server.py
```

## 📊 性能优化

### 多层次优化策略

#### 1. AI请求优化
- **队列管理**：优先级队列，重要请求优先
- **并发控制**：最大5个并发，防止过载
- **自动重试**：失败自动重试，指数退避
- **降级机制**：AI不可用时提供基础服务

#### 2. 缓存策略
- **Redis缓存**：AI响应缓存15分钟
- **会话缓存**：访谈会话24小时
- **静态资源**：CDN加速，浏览器缓存
- **数据库查询**：查询结果缓存

#### 3. 数据库优化
- **索引优化**：关键字段建立索引
- **连接池**：复用数据库连接
- **批量操作**：减少数据库交互
- **数据压缩**：启用MongoDB压缩

#### 4. 前端优化
- **代码分割**：按需加载，减少首屏时间
- **资源压缩**：gzip压缩，图片优化
- **虚拟滚动**：长列表性能优化
- **防抖节流**：减少无效请求

## 🔒 安全与隐私

### 数据安全
- ✅ 所有数据本地存储，不上传第三方
- ✅ 敏感信息加密存储
- ✅ 定期数据备份
- ✅ 访问日志记录

### 隐私保护
- ✅ 摄像头权限可选，用户完全控制
- ✅ 面部表情分析仅用于当前会话
- ✅ 截图不持久化存储
- ✅ 支持数据导出和删除

### 传输安全
- ✅ 生产环境HTTPS加密
- ✅ WebSocket安全连接
- ✅ API密钥验证
- ✅ CORS策略配置

## 🤝 开发指南

### 项目结构
```
/root/shx/2/
├── backend/              # 后端代码
│   ├── models/          # 数据模型
│   ├── routes/          # API路由
│   ├── services/        # 业务逻辑
│   ├── utils/           # 工具函数
│   └── config/          # 配置文件
├── frontend/            # 前端代码
│   ├── src/
│   │   ├── views/      # 页面组件
│   │   ├── components/ # 通用组件
│   │   ├── services/   # API服务
│   │   └── store/      # 状态管理
├── logs/               # 日志文件
├── scripts/            # 辅助脚本
├── MEMORY.md           # 开发历史
├── GRAPH.md            # 流程图
└── README.md           # 本文档
```

### 开发流程
1. Fork项目到个人仓库
2. 创建功能分支 `feature/xxx`
3. 提交代码 `git commit -m "feat: xxx"`
4. 推送分支 `git push origin feature/xxx`
5. 提交Pull Request

### 代码规范
- **前端**：ESLint + Prettier
- **后端**：StandardJS
- **提交**：Conventional Commits
- **文档**：Markdown

## 📚 相关文档

- **[MEMORY.md](./MEMORY.md)** - 详细的开发历史和技术决策记录
- **[GRAPH.md](./GRAPH.md)** - 系统工作流程图和决策树
- **[API.md](./API.md)** - RESTful API接口文档
- **[DEPLOYMENT.md](./DEPLOYMENT.md)** - 生产环境部署指南

## 📈 发展路线

### 已完成功能 ✅
- 基础访谈流程
- AI智能追问
- 语音交互模式
- 面部表情分析
- 情绪感知响应
- 多种访谈风格
- 自动评分总结

### 开发中功能 🚧
- 多语言支持
- 视频录制回放
- 团队协作模式
- 数据分析仪表板

### 计划功能 📋
- 移动端适配
- 离线模式支持
- 插件系统
- AI模型本地化
- 批量访谈管理

## 🙏 致谢

感谢以下开源项目和团队：
- **阿里云** - Qwen系列模型
- **OpenBMB** - MiniCPM-o视觉模型
- **Higgs团队** - Higgs-Audio语音模型
- **Vue.js团队** - 优秀的前端框架
- **所有贡献者** - 感谢每一份贡献

## 📄 许可证

本项目采用 [MIT License](LICENSE) 开源许可证

## 📞 联系方式

- **Issues**: [GitHub Issues](https://github.com/your-repo/issues)
- **Email**: your-email@example.com
- **讨论组**: [Discussions](https://github.com/your-repo/discussions)

---

**最后更新时间**: 2025-08-09

**版本**: v1.0.0

Made with ❤️ by AI Interview Team