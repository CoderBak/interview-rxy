const { aiClient } = require('./services/apiClient');
const config = require('./config');
const promptService = require('./services/promptService');
const cacheService = require('./services/cacheService');

// Helper function to clean JSON from AI responses
function cleanJsonResponse(response) {
  if (!response) return null;
  
  // Remove markdown code blocks
  let cleaned = response.replace(/```json\s*/gi, '').replace(/```\s*/g, '');
  
  // Remove any leading/trailing whitespace
  cleaned = cleaned.trim();
  
  // Try to find JSON object or array
  const jsonMatch = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if (jsonMatch) {
    return jsonMatch[1];
  }
  
  return cleaned;
}

// Get task-specific sampling parameters
const getSamplingParams = (taskType) => {
  const taskParams = config.ai.taskParams[taskType];
  if (taskParams) {
    return {
      temperature: taskParams.temperature,
      top_p: taskParams.top_p,
      repetition_penalty: taskParams.repetition_penalty,
      max_tokens: taskParams.max_tokens
    };
  }
  
  // Return default params if task type not found
  return {
    temperature: config.ai.temperature,
    top_p: config.ai.taskParams.evaluation.top_p,
    repetition_penalty: config.ai.taskParams.evaluation.repetition_penalty,
    max_tokens: config.ai.maxTokens
  };
};

// AI API call function
async function callAI(messages, samplingParams) {
  // Check if AI is disabled
  if (process.env.ENABLE_AI === 'false') {
    console.log('AI functionality is disabled, using fallback mode');
    return null;
  }

  // Check if API key is valid
  if (!config.ai.apiKey || config.ai.apiKey.length < 10) {
    console.log('Invalid API Key configuration, using fallback mode');
    return null;
  }

  return await aiClient.chatCompletion(messages, samplingParams);
}

// Check if user is unwilling to answer
exports.checkUnanswerable = async (currentQuestion, userResponse) => {
  const messages = promptService.buildMessages('checkUnanswerable', {
    question: currentQuestion,
    response: userResponse
  });

  try {
    const result = await callAI(messages, getSamplingParams('evaluation'));
    if (!result) {
      console.log('AI response is empty, assuming answerable');
      return { isUnanswerable: false, reason: 'AI service unavailable' };
    }

    const cleanedResult = cleanJsonResponse(result);
    const parsed = JSON.parse(cleanedResult);
    return parsed;
  } catch (error) {
    console.error('Error checking if response is unanswerable:', error);
    return { isUnanswerable: false, reason: 'Error processing response' };
  }
};

// Generate background question
exports.generateBackgroundQuestion = async (outline, styleKey = null) => {
  // Try to get from cache first
  const cached = await cacheService.getCachedAIResponse('generateBackgroundQuestion', { outline, styleKey });
  if (cached) {
    console.log('Using cached background question');
    return cached;
  }

  const messages = promptService.buildMessages('generateBackgroundQuestion', {
    outline: outline
  }, styleKey);

  try {
    const result = await callAI(messages, getSamplingParams('question'));
    if (!result) {
      return '能否简单介绍一下您与本次访谈主题相关的个人背景或经历？';
    }
    
    const trimmedResult = result.trim();
    // Cache the result
    await cacheService.cacheAIResponse('generateBackgroundQuestion', { outline, styleKey }, trimmedResult);
    
    return trimmedResult;
  } catch (error) {
    console.error('Error generating background question:', error);
    return '能否简单介绍一下您与本次访谈主题相关的个人背景或经历？';
  }
};

// Generate transition statement
exports.generateTransition = async (previousTopic, nextTopic, styleKey = null) => {
  const messages = promptService.buildMessages('generateTransition', {
    previousTopic: previousTopic,
    nextTopic: nextTopic
  }, styleKey);

  try {
    const result = await callAI(messages, getSamplingParams('transition'));
    if (!result) {
      return `谢谢您的分享。现在让我们来谈谈${nextTopic}。`;
    }
    return result.trim();
  } catch (error) {
    console.error('Error generating transition:', error);
    return `谢谢您的分享。现在让我们来谈谈${nextTopic}。`;
  }
};

// Generate transition with context
exports.generateTransitionWithContext = async (currentIndex, totalQuestions, recentHistory, nextQuestion, styleKey = null) => {
  const messages = promptService.buildMessages('generateTransitionWithContext', {
    currentIndex: currentIndex,
    totalQuestions: totalQuestions,
    recentHistory: recentHistory,
    nextQuestion: nextQuestion
  }, styleKey);

  try {
    const result = await callAI(messages, getSamplingParams('transition'));
    if (!result) {
      return '感谢您的回答。让我们继续下一个问题。';
    }
    return result.trim();
  } catch (error) {
    console.error('Error generating transition with context:', error);
    return '感谢您的回答。让我们继续下一个问题。';
  }
};

// Evaluate response with scoring
exports.evaluateResponse = async (question, response, questionType = 'regular', context = []) => {
  // Format context if provided
  const contextText = context.length > 0 
    ? context.map(d => `${d.role === 'interviewer' ? '访谈员' : '受访者'}: ${d.content}`).join('\n')
    : '';
  
  const messages = promptService.buildMessages('evaluateResponse', {
    question: question,
    response: response,
    questionType: questionType,
    context: contextText
  });

  try {
    const result = await callAI(messages, getSamplingParams('evaluation'));
    if (!result) {
      return {
        score: 5,
        dimensions: {},
        missingAspects: [],
        explanation: 'AI service unavailable'
      };
    }

    const cleanedResult = cleanJsonResponse(result);
    const parsed = JSON.parse(cleanedResult);
    return parsed;
  } catch (error) {
    console.error('Error evaluating response:', error);
    return {
      score: 5,
      dimensions: {},
      missingAspects: [],
      explanation: 'Error evaluating response'
    };
  }
};

// Generate deeper question based on evaluation
exports.generateDeeperQuestion = async (originalQuestion, response, evaluation, context = [], styleKey = null, emotionalState = null) => {
  // Format context if provided
  const contextText = context.length > 0 
    ? context.map(d => `${d.role === 'interviewer' ? '访谈员' : '受访者'}: ${d.content}`).join('\n')
    : '';
  
  // Format emotional context
  const emotionalContext = emotionalState 
    ? `\n\n受访者当前情绪状态：${emotionalState}`
    : '';
  
  const messages = promptService.buildMessages('generateDeeperQuestion', {
    originalQuestion: originalQuestion,
    response: response,
    depthScore: evaluation.score || 5,
    missingAspects: (evaluation.missingAspects || []).join('、') || '具体细节',
    context: contextText,
    emotionalContext: emotionalContext
  }, styleKey);

  try {
    const result = await callAI(messages, getSamplingParams('question'));
    if (!result) {
      return `嗯，您提到的很有意思。能不能再详细说说呢？`;
    }
    return result.trim();
  } catch (error) {
    console.error('Error generating deeper question:', error);
    return `您刚才说的挺好的，要不再展开讲讲？`;
  }
};

// Handle unanswerable response
exports.handleUnanswerableResponse = async (originalQuestion, topic, styleKey = null) => {
  const messages = promptService.buildMessages('handleUnanswerableResponse', {
    originalQuestion: originalQuestion,
    topic: topic
  }, styleKey);

  try {
    const result = await callAI(messages, getSamplingParams('question'));
    if (!result) {
      return '没关系，让我们换个角度来探讨这个话题。';
    }
    return result.trim();
  } catch (error) {
    console.error('Error handling unanswerable response:', error);
    return '理解您的情况。让我们从另一个角度来探讨这个话题。';
  }
};

// Analyze interview outline and generate scoring criteria
exports.analyzeInterviewOutline = async (title, outline, keyQuestions) => {
  // Try to get from cache first
  const cacheParams = { title, outline, keyQuestions: keyQuestions.join('\n') };
  const cached = await cacheService.getCachedAIResponse('analyzeInterviewOutline', cacheParams);
  if (cached) {
    console.log('Using cached scoring criteria');
    return cached;
  }

  const messages = promptService.buildMessages('analyzeInterviewOutline', {
    title: title,
    outline: outline,
    keyQuestions: keyQuestions.join('\n')
  });

  try {
    const result = await callAI(messages, getSamplingParams('evaluation'));
    if (!result) {
      // Return default scoring criteria
      return [
        '对访谈主题的理解深度',
        '回答的逻辑性和条理性',
        '提供具体例子的能力',
        '思维的创新性',
        '表达的清晰度',
        '对问题的直接回应程度',
        '知识的广度和深度',
        '批判性思维的展现',
        '个人见解的独特性',
        '整体沟通的有效性'
      ];
    }

    const cleanedResult = cleanJsonResponse(result);
    const parsed = JSON.parse(cleanedResult);
    
    // Cache the result
    await cacheService.cacheAIResponse('analyzeInterviewOutline', cacheParams, parsed);
    
    return parsed;
  } catch (error) {
    console.error('Error analyzing interview outline:', error);
    // Return default criteria on error
    return [
      '对访谈主题的理解深度',
      '回答的逻辑性和条理性',
      '提供具体例子的能力',
      '思维的创新性',
      '表达的清晰度',
      '对问题的直接回应程度',
      '知识的广度和深度',
      '批判性思维的展现',
      '个人见解的独特性',
      '整体沟通的有效性'
    ];
  }
};

// Generate final summary
exports.generateSummary = async (title, outline, dialogHistory, scoringCriteria) => {
  // Format dialog history
  const formattedHistory = (dialogHistory && Array.isArray(dialogHistory)) 
    ? dialogHistory.map(item => {
        const role = item.role === 'interviewer' ? '访谈员' : '受访者';
        return `${role}: ${item.content}`;
      }).join('\n\n')
    : '无对话历史';

  // Format scoring criteria
  const formattedCriteria = (scoringCriteria && scoringCriteria.length > 0) 
    ? scoringCriteria.map((criterion, index) => `${index + 1}. ${criterion}`).join('\n')
    : '1. 专业知识掌握程度\n2. 问题回答的准确性\n3. 表达的清晰度\n4. 思考的深度\n5. 整体表现';
  
  console.log('Scoring criteria sent to AI:', scoringCriteria);

  const messages = promptService.buildMessages('generateSummary', {
    title: title,
    outline: outline,
    dialogHistory: formattedHistory,
    scoringCriteria: formattedCriteria
  });

  try {
    const result = await callAI(messages, getSamplingParams('summary'));
    if (!result) {
      // Return a basic summary structure
      const basicSummary = {
        takeaways: ['访谈已完成，但AI总结生成失败'],
        points: {},
        explanations: {}
      };

      // Assign default scores
      const criteriaToUse = scoringCriteria && scoringCriteria.length > 0 
        ? scoringCriteria 
        : ['专业知识掌握程度', '问题回答的准确性', '表达的清晰度', '思考的深度', '整体表现'];
      
      criteriaToUse.forEach(criterion => {
        basicSummary.points[criterion] = 5;
        basicSummary.explanations[criterion] = 'AI服务暂时不可用，无法生成详细评价';
      });

      return basicSummary;
    }

    const cleanedResult = cleanJsonResponse(result);
    console.log('AI Summary Response (cleaned):', cleanedResult);
    const parsed = JSON.parse(cleanedResult);
    
    // Convert new format to expected format
    if (parsed.ratings && Array.isArray(parsed.ratings)) {
      const points = {};
      const explanations = {};
      
      parsed.ratings.forEach(rating => {
        points[rating.criterion] = rating.score;
        explanations[rating.criterion] = rating.explanation;
      });
      
      return {
        takeaways: parsed.takeaways,
        points: points,
        explanations: explanations
      };
    }
    
    return parsed;
  } catch (error) {
    console.error('Error generating summary:', error);
    // Return error summary
    const errorSummary = {
      takeaways: ['访谈总结生成时出现错误'],
      points: {},
      explanations: {}
    };

    const criteriaToUse = scoringCriteria && scoringCriteria.length > 0 
      ? scoringCriteria 
      : ['专业知识掌握程度', '问题回答的准确性', '表达的清晰度', '思考的深度', '整体表现'];
    
    criteriaToUse.forEach(criterion => {
      errorSummary.points[criterion] = 5;
      errorSummary.explanations[criterion] = '评分生成失败';
    });

    return errorSummary;
  }
};

// Evaluate objective metrics
exports.evaluateObjectiveMetrics = async (dialogHistory) => {
  const config = require('./config');
  const objectiveMetrics = config.summary.objectiveMetrics;
  
  // Format dialog history
  const formattedHistory = dialogHistory.map(item => {
    const role = item.role === 'interviewer' ? '访谈员' : '受访者';
    return `${role}: ${item.content}`;
  }).join('\n\n');
  
  // Format metrics list
  const metricsList = objectiveMetrics.map(m => `${m.name}：${m.description}`).join('\n');
  
  const messages = promptService.buildMessages('evaluateObjectiveMetrics', {
    dialogHistory: formattedHistory,
    objectiveMetrics: metricsList
  });

  try {
    const result = await callAI(messages, getSamplingParams('evaluation'));
    if (!result) {
      // Return default scores
      const defaultScores = {};
      const defaultExplanations = {};
      objectiveMetrics.forEach(metric => {
        defaultScores[metric.name] = 5;
        defaultExplanations[metric.name] = 'AI服务暂时不可用';
      });
      return { scores: defaultScores, explanations: defaultExplanations };
    }

    const cleanedResult = cleanJsonResponse(result);
    const parsed = JSON.parse(cleanedResult);
    return parsed;
  } catch (error) {
    console.error('Error evaluating objective metrics:', error);
    // Return error scores
    const errorScores = {};
    const errorExplanations = {};
    objectiveMetrics.forEach(metric => {
      errorScores[metric.name] = 5;
      errorExplanations[metric.name] = '评分生成失败';
    });
    return { scores: errorScores, explanations: errorExplanations };
  }
};

// Check if response is off-topic and generate guidance
exports.checkOffTopicAndGuide = async (currentQuestion, response, questionType = 'regular', context = [], styleKey = null, emotionalState = null) => {
  // Format context if provided
  const contextText = context.length > 0 
    ? context.map(d => `${d.role === 'interviewer' ? '访谈员' : '受访者'}: ${d.content}`).join('\n')
    : '';
  
  // Format emotional context
  const emotionalContext = emotionalState 
    ? `\n\n受访者当前情绪状态：${emotionalState}`
    : '';
  
  const messages = promptService.buildMessages('checkOffTopicAndGuide', {
    currentQuestion: currentQuestion,
    response: response,
    questionType: questionType,
    context: contextText,
    emotionalContext: emotionalContext
  }, styleKey);

  try {
    const result = await callAI(messages, getSamplingParams('evaluation'));
    if (!result) {
      return {
        isOffTopic: false,
        reason: 'AI service unavailable',
        guidance: null
      };
    }

    const cleanedResult = cleanJsonResponse(result);
    const parsed = JSON.parse(cleanedResult);
    return parsed;
  } catch (error) {
    console.error('Error checking off-topic:', error);
    return {
      isOffTopic: false,
      reason: 'Error processing response',
      guidance: null
    };
  }
};

// Validate response quality for nonsensical content
exports.validateResponseQuality = async (response, question) => {
  const messages = promptService.buildMessages('validateResponseQuality', {
    question: question,
    response: response
  });

  try {
    const result = await callAI(messages, getSamplingParams('evaluation'));
    if (!result) {
      // If AI is unavailable, assume response is valid
      return { isValid: true };
    }

    const cleanedResult = cleanJsonResponse(result);
    const parsed = JSON.parse(cleanedResult);
    return parsed;
  } catch (error) {
    console.error('Error validating response quality:', error);
    // If error occurs, assume response is valid to avoid blocking users
    return { isValid: true };
  }
};