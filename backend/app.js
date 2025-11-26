// 后端入口文件
const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const connectDB = require('./db');
const { generalLimiter, tieredLimiter } = require('./middleware/rateLimiter');

// 连接数据库
connectDB();

// 创建Express应用
const app = express();

// 中间件
app.use(cors({
  origin: config.cors.origins,
  credentials: config.cors.credentials
}));
app.use(express.json());

// Apply general rate limiting to all routes
app.use('/api/', tieredLimiter);

// Trust proxy for accurate IP detection (important for rate limiting)
app.set('trust proxy', 1);

// API路由
app.use('/api/topics', require('./topics'));
app.use('/api/interviews', require('./interviews'));
app.use('/api/summaries', require('./summaries'));
app.use('/api/status', require('./routes/status')); // System status endpoints
app.use('/api/tts', require('./routes/tts')); // TTS endpoints for voice mode

// ---- 服务前端静态文件 ----
const frontendDistPath = path.join(__dirname, '..', 'frontend', 'dist');
app.use(express.static(frontendDistPath));

// 对于所有其他GET请求 (非API, 非静态文件)，都发送 Vue app 的 index.html
// 这需要放在 API 路由和静态文件服务之后
app.get(/^(?!\/api).*$/, (req, res) => { // 正则表达式确保不捕获 /api 开头的路径
  res.sendFile(path.join(frontendDistPath, 'index.html'));
});

// Import error handlers
const { errorHandler, notFoundHandler } = require('./utils/errorHandler');

// 404 handler
app.use(notFoundHandler);

// Global error handler
app.use(errorHandler);

// 启动服务器
const PORT = config.server.port;
const HOST = config.server.host;

app.listen(PORT, HOST, () => {
  console.log(`Server running in ${config.env} mode`);
  console.log(`Server URL: http://${HOST}:${PORT}`);
});

module.exports = app;
