const { aiClient } = require('./services/apiClient');
const config = require('./config');
const promptService = require('./services/promptService');
const cacheService = require('./services/cacheService');
const aiQueueService = require('./services/aiQueueService');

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

// Evaluate a single scoring criterion with caching
async function evaluateSingleCriterion(criterion, dialogHistory, title, outline) {
  // Generate cache key for this specific criterion
  const cacheKey = {
    criterion,
    dialogLength: dialogHistory.length,
    title,
    outline: outline.substring(0, 100) // Use first 100 chars for cache key
  };
  
  // Check cache first
  const cached = await cacheService.getCachedAIResponse('evaluateCriterion', cacheKey);
  if (cached) {
    console.log(`Using cached evaluation for criterion: ${criterion}`);
    return cached;
  }

  // Format dialog history (limit to recent exchanges for context)
  const recentHistory = dialogHistory.slice(-10); // Last 10 exchanges
  const formattedHistory = recentHistory.map(item => {
    const role = item.role === 'interviewer' ? '访谈员' : '受访者';
    return `${role}: ${item.content}`;
  }).join('\n\n');

  const prompt = `基于以下访谈对话，请评价受访者在"${criterion}"这一方面的表现。

访谈主题：${title}
访谈大纲：${outline}

最近对话内容：
${formattedHistory}

请返回JSON格式：
{
  "score": <1-10的评分>,
  "explanation": "<50字以内的评价说明>"
}`;

  const messages = [
    {
      role: 'system',
      content: '你是一个专业的访谈评估专家。请基于对话内容，对受访者在特定评价维度上的表现进行评分。'
    },
    {
      role: 'user',
      content: prompt
    }
  ];

  try {
    const result = await callAI(messages, getSamplingParams('evaluation'));
    if (!result) {
      return { score: 5, explanation: 'AI服务暂时不可用' };
    }

    const cleanedResult = cleanJsonResponse(result);
    const parsed = JSON.parse(cleanedResult);
    
    // Cache the result
    await cacheService.cacheAIResponse('evaluateCriterion', cacheKey, parsed, 3600); // Cache for 1 hour
    
    return parsed;
  } catch (error) {
    console.error(`Error evaluating criterion ${criterion}:`, error);
    return { score: 5, explanation: '评分生成失败' };
  }
}

// Generate key takeaways from dialog with chunking
async function generateTakeaways(title, outline, dialogHistory) {
  // Check cache first
  const cacheKey = {
    title,
    outline: outline.substring(0, 100),
    dialogLength: dialogHistory.length
  };
  
  const cached = await cacheService.getCachedAIResponse('generateTakeaways', cacheKey);
  if (cached) {
    console.log('Using cached takeaways');
    return cached;
  }

  // For very long dialogs, use a summary approach
  let dialogContent;
  if (dialogHistory.length > 50) {
    // Take beginning, middle, and end portions
    const beginning = dialogHistory.slice(0, 10);
    const middle = dialogHistory.slice(Math.floor(dialogHistory.length/2) - 5, Math.floor(dialogHistory.length/2) + 5);
    const end = dialogHistory.slice(-10);
    
    dialogContent = [...beginning, ...middle, ...end].map(item => {
      const role = item.role === 'interviewer' ? '访谈员' : '受访者';
      return `${role}: ${item.content}`;
    }).join('\n\n');
  } else {
    dialogContent = dialogHistory.map(item => {
      const role = item.role === 'interviewer' ? '访谈员' : '受访者';
      return `${role}: ${item.content}`;
    }).join('\n\n');
  }

  const prompt = `基于以下访谈内容，请提取3-5个关键要点或洞察。

访谈主题：${title}
访谈大纲：${outline}

对话内容：
${dialogContent}

请返回JSON格式：
{
  "takeaways": ["要点1", "要点2", "要点3"]
}`;

  const messages = [
    {
      role: 'system',
      content: '你是一个专业的访谈分析专家。请提取访谈中的关键要点和洞察。'
    },
    {
      role: 'user',
      content: prompt
    }
  ];

  try {
    const result = await callAI(messages, getSamplingParams('summary'));
    if (!result) {
      return ['访谈已完成'];
    }

    const cleanedResult = cleanJsonResponse(result);
    const parsed = JSON.parse(cleanedResult);
    
    // Cache the result
    await cacheService.cacheAIResponse('generateTakeaways', cacheKey, parsed.takeaways, 3600);
    
    return parsed.takeaways;
  } catch (error) {
    console.error('Error generating takeaways:', error);
    return ['访谈总结生成失败'];
  }
}

// Optimized generate summary with parallel processing
exports.generateSummaryOptimized = async (title, outline, dialogHistory, scoringCriteria) => {
  console.log('Starting optimized summary generation with criteria:', scoringCriteria);
  
  try {
    // Step 1: Generate takeaways and evaluate each criterion in parallel
    const tasks = [];
    
    // Add takeaways generation task
    tasks.push(generateTakeaways(title, outline, dialogHistory));
    
    // Add individual criterion evaluation tasks
    const criteriaEvaluations = scoringCriteria.map(criterion => 
      evaluateSingleCriterion(criterion, dialogHistory, title, outline)
    );
    tasks.push(...criteriaEvaluations);
    
    // Execute all tasks in parallel
    const results = await Promise.allSettled(tasks);
    
    // Process results
    const takeaways = results[0].status === 'fulfilled' ? results[0].value : ['访谈总结生成失败'];
    
    const points = {};
    const explanations = {};
    
    // Process criterion evaluations
    scoringCriteria.forEach((criterion, index) => {
      const resultIndex = index + 1; // +1 because takeaways is at index 0
      if (results[resultIndex].status === 'fulfilled') {
        const evaluation = results[resultIndex].value;
        points[criterion] = evaluation.score || 5;
        explanations[criterion] = evaluation.explanation || '评分数据缺失';
      } else {
        points[criterion] = 5;
        explanations[criterion] = '评分生成失败';
      }
    });
    
    console.log('Optimized summary generation completed');
    return {
      takeaways,
      points,
      explanations
    };
    
  } catch (error) {
    console.error('Error in optimized summary generation:', error);
    // Return fallback summary
    const fallbackSummary = {
      takeaways: ['访谈总结生成时出现错误'],
      points: {},
      explanations: {}
    };
    
    scoringCriteria.forEach(criterion => {
      fallbackSummary.points[criterion] = 5;
      fallbackSummary.explanations[criterion] = '评分生成失败';
    });
    
    return fallbackSummary;
  }
};

// Optimized evaluate objective metrics with parallel processing
exports.evaluateObjectiveMetricsOptimized = async (dialogHistory) => {
  const objectiveMetrics = config.summary.objectiveMetrics;
  
  // Evaluate each metric in parallel
  const evaluationTasks = objectiveMetrics.map(async (metric) => {
    // Check cache first
    const cacheKey = {
      metricName: metric.name,
      dialogLength: dialogHistory.length
    };
    
    const cached = await cacheService.getCachedAIResponse('evaluateMetric', cacheKey);
    if (cached) {
      console.log(`Using cached evaluation for metric: ${metric.name}`);
      return { metric: metric.name, ...cached };
    }
    
    // Format recent dialog for context
    const recentHistory = dialogHistory.slice(-15).map(item => {
      const role = item.role === 'interviewer' ? '访谈员' : '受访者';
      return `${role}: ${item.content}`;
    }).join('\n\n');
    
    const prompt = `请评估以下对话中"${metric.name}"的表现。
${metric.description}

最近对话内容：
${recentHistory}

请返回JSON格式：
{
  "score": <1-10的评分>,
  "explanation": "<50字以内的评价说明>"
}`;

    const messages = [
      {
        role: 'system',
        content: '你是一个专业的访谈评估专家。请基于对话内容进行客观评价。'
      },
      {
        role: 'user',
        content: prompt
      }
    ];
    
    try {
      const result = await callAI(messages, getSamplingParams('evaluation'));
      if (!result) {
        return { metric: metric.name, score: 5, explanation: 'AI服务暂时不可用' };
      }
      
      const cleanedResult = cleanJsonResponse(result);
      const parsed = JSON.parse(cleanedResult);
      
      // Cache the result
      await cacheService.cacheAIResponse('evaluateMetric', cacheKey, parsed, 3600);
      
      return { metric: metric.name, ...parsed };
    } catch (error) {
      console.error(`Error evaluating metric ${metric.name}:`, error);
      return { metric: metric.name, score: 5, explanation: '评分生成失败' };
    }
  });
  
  // Execute all evaluations in parallel
  const results = await Promise.allSettled(evaluationTasks);
  
  // Process results
  const scores = {};
  const explanations = {};
  
  results.forEach((result) => {
    if (result.status === 'fulfilled') {
      const { metric, score, explanation } = result.value;
      scores[metric] = score;
      explanations[metric] = explanation;
    }
  });
  
  return { scores, explanations };
};

// Export all original functions to maintain compatibility
module.exports = {
  ...require('./modelService'),
  generateSummaryOptimized: exports.generateSummaryOptimized,
  evaluateObjectiveMetricsOptimized: exports.evaluateObjectiveMetricsOptimized
};