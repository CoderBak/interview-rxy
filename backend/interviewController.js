const interviewService = require('./interviewService');
const { validateResponse } = require('./utils/responseValidation');

// 开始新访谈
exports.startInterview = async (req, res) => {
  try {
    const { topicId, styleKey, mode, voiceId, allowCamera } = req.body;

    if (!topicId) {
      return res.status(400).json({
        success: false,
        message: '访谈主题ID是必需的'
      });
    }

    const interview = await interviewService.startInterview(topicId, styleKey, mode, voiceId, allowCamera);
    res.status(201).json({ success: true, data: interview });
  } catch (error) {
    console.error('Error starting interview:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 获取访谈状态
exports.getInterviewStatus = async (req, res) => {
  try {
    const interview = await interviewService.getInterviewById(req.params.id);

    if (!interview) {
      return res.status(404).json({ success: false, message: '未找到访谈' });
    }

    res.json({ success: true, data: interview });
  } catch (error) {
    console.error('Error getting interview status:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 提交用户回答
exports.submitResponse = async (req, res) => {
  try {
    const { response, emotionalState } = req.body;

    if (!response) {
      return res.status(400).json({
        success: false,
        message: '用户回答是必需的',
        validationError: true,
        suggestion: '请输入您的回答'
      });
    }

    // 先进行最基础的验证（空值、过短等）
    if (response.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: '您的回答不能为空',
        validationError: true,
        suggestion: '请输入您的回答'
      });
    }

    if (response.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: '您的回答过于简短',
        validationError: true,
        suggestion: '请提供更详细的回答'
      });
    }

    // 获取当前问题用于AI验证
    const interview = await interviewService.getInterviewById(req.params.id);
    if (interview && interview.dialogHistory.length > 0) {
      const lastQuestion = [...interview.dialogHistory].reverse().find(m => m.role === 'interviewer');
      if (lastQuestion) {
        // 使用AI验证回答质量
        const modelService = require('./modelService');
        try {
          const aiValidation = await modelService.validateResponseQuality(response, lastQuestion.content);
          
          if (!aiValidation.isValid) {
            return res.status(400).json({
              success: false,
              message: aiValidation.reason || '您的回答需要更加认真对待',
              validationError: true,
              suggestion: aiValidation.suggestion || '请根据问题提供真实、相关的回答'
            });
          }
        } catch (error) {
          // 如果AI验证失败，记录错误但不阻止用户提交
          console.error('AI validation error:', error);
          console.log('AI validation failed, allowing response to proceed');
        }
      }
    }

    const result = await interviewService.submitResponse(req.params.id, response, emotionalState);

    if (!result) {
      return res.status(404).json({ success: false, message: '未找到访谈或访谈已结束' });
    }

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error submitting response:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 获取下一个问题
exports.getNextQuestion = async (req, res) => {
  try {
    const result = await interviewService.getNextQuestion(req.params.id);

    if (!result) {
      return res.status(404).json({ success: false, message: '未找到访谈或访谈已结束' });
    }

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error getting next question:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 结束访谈
exports.endInterview = async (req, res) => {
  try {
    const result = await interviewService.endInterview(req.params.id);

    if (!result) {
      return res.status(404).json({ success: false, message: '未找到访谈或访谈已结束' });
    }

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error ending interview:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 获取特定主题的所有访谈
exports.getInterviewsByTopic = async (req, res) => {
  try {
    const { topicId } = req.params;
    const interviews = await interviewService.getInterviewsByTopic(topicId);
    res.json({ success: true, data: interviews });
  } catch (error) {
    console.error('Error getting interviews by topic:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 确认进入最后一个问题
exports.confirmLastQuestion = async (req, res) => {
  try {
    const result = await interviewService.confirmLastQuestion(req.params.id);

    if (!result) {
      return res.status(404).json({ success: false, message: '未找到访谈或访谈已结束' });
    }

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error confirming last question:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};
