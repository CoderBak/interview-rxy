// 访谈相关API路由
const express = require('express');
const router = express.Router();
const interviewController = require('./interviewController');
const { interviewCreateLimiter, aiOperationLimiter, summaryLimiter, costLimitMiddleware } = require('./middleware/rateLimiter');

// 开始新访谈 - Apply strict rate limiting
router.post('/', interviewCreateLimiter, costLimitMiddleware(100), interviewController.startInterview);

// 获取访谈状态
router.get('/:id', interviewController.getInterviewStatus);

// 提交用户回答 - Apply AI operation limiting
router.post('/:id/response', aiOperationLimiter, costLimitMiddleware(20), interviewController.submitResponse);

// 获取下一个问题
router.post('/:id/next', aiOperationLimiter, costLimitMiddleware(10), interviewController.getNextQuestion);

// 结束访谈 - Apply summary limiting
router.post('/:id/end', summaryLimiter, costLimitMiddleware(50), interviewController.endInterview);

// 获取特定主题的所有访谈
router.get('/topic/:topicId', interviewController.getInterviewsByTopic);

// 确认进入最后一个问题
router.post('/:id/confirm-last', interviewController.confirmLastQuestion);

module.exports = router;
