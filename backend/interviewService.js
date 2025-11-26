const Interview = require('./Interview');
const Topic = require('./Topic');
const Summary = require('./Summary');
const modelService = require('./modelService');
const modelServiceOptimized = require('./modelServiceOptimized');
const config = require('./config');

// 开始新访谈
exports.startInterview = async (topicId, userSelectedStyleKey = null, mode = 'text', voiceId = null, allowCamera = false) => {
  // 检查主题是否存在
  const topic = await Topic.findById(topicId);
  if (!topic) {
    throw new Error('访谈主题不存在');
  }

  console.log('开始创建访谈，AI准备中...');
  console.log('用户选择的风格参数:', userSelectedStyleKey);
  console.log('访谈模式:', mode);
  
  // 使用用户选择的风格，或者如果没有提供则随机选择
  let styleKey;
  if (userSelectedStyleKey && config.interview.interviewerStyles[userSelectedStyleKey]) {
    styleKey = userSelectedStyleKey;
    console.log(`使用用户选择的风格: ${styleKey}`);
  } else {
    // 如果用户没有选择或选择无效，则随机选择
    const styleKeys = Object.keys(config.interview.interviewerStyles);
    styleKey = styleKeys[Math.floor(Math.random() * styleKeys.length)];
    console.log(`用户未选择或选择无效，随机选择风格: ${styleKey}`);
  }
  
  const selectedStyle = config.interview.interviewerStyles[styleKey];
  console.log(`最终选择的访谈风格: ${selectedStyle.name} (${styleKey})`);

  // 同时生成背景问题和评分指标，确保AI充分准备
  const [backgroundQuestion, ratingMetrics] = await Promise.allSettled([
    modelService.generateBackgroundQuestion(topic.outline, styleKey),
    modelService.analyzeInterviewOutline(topic.title, topic.outline, topic.keyQuestions)
  ]);

  // 处理背景问题生成结果
  let finalBackgroundQuestion;
  if (backgroundQuestion.status === 'fulfilled' && backgroundQuestion.value) {
    finalBackgroundQuestion = backgroundQuestion.value;
    console.log('背景问题生成成功:', finalBackgroundQuestion);
  } else {
    console.error('背景问题生成失败，使用默认问题:', backgroundQuestion.reason);
    finalBackgroundQuestion = '欢迎参与本次访谈！请先简单介绍一下您的背景和与今天访谈主题的相关经验。';
  }

  // 处理评分指标生成结果
  let finalRatingMetrics;
  if (ratingMetrics.status === 'fulfilled' && ratingMetrics.value) {
    finalRatingMetrics = ratingMetrics.value;
    console.log('评分指标生成成功:', finalRatingMetrics);
  } else {
    console.error('评分指标生成失败，使用默认指标:', ratingMetrics.reason);
    finalRatingMetrics = [
      '回答完整性',
      '思考深度', 
      '逻辑清晰度',
      '个人见解',
      '表达能力'
    ];
  }

  // 创建新访谈，包含第一个问题和选定的访谈风格
  const newInterview = new Interview({
    topicId,
    status: 'in-progress',
    currentQuestionIndex: 0,
    dialogHistory: [
      {
        role: 'interviewer',
        content: finalBackgroundQuestion,
        timestamp: new Date()
      }
    ],
    ratingMetrics: finalRatingMetrics,
    isAIReady: true, // 标记AI已准备就绪
    interviewerStyle: styleKey, // 保存选定的访谈风格
    mode: mode, // 保存访谈模式（text或voice）
    voiceId: voiceId, // 保存选定的TTS音色
    allowCamera: allowCamera // 保存摄像头权限设置
  });

  // 保存访谈记录
  const savedInterview = await newInterview.save();
  console.log('访谈创建完成，AI已准备就绪，ID:', savedInterview._id);
  
  // 返回包含完整信息的访谈
  return await Interview.findById(savedInterview._id).populate('topicId');
};

// 获取访谈信息
exports.getInterviewById = async (id) => {
  return await Interview.findById(id).populate('topicId');
};

// 提交用户回答
exports.submitResponse = async (interviewId, response, emotionalState = null) => {
  // 获取访谈
  const interview = await Interview.findById(interviewId).populate('topicId');
  if (!interview || interview.status === 'completed') {
    return null;
  }

  // 添加用户回答到对话历史
  interview.dialogHistory.push({
    role: 'interviewee',
    content: response,
    timestamp: new Date()
  });

  // 获取当前问题和问题类型
  const currentQuestion = getCurrentQuestion(interview);
  const questionType = detectQuestionType(currentQuestion);

  // 获取当前问题的对话历史上下文
  const currentQuestionContext = getCurrentQuestionContext(interview);

  // 并行执行偏题检查和深度评分以提高性能
  const [offTopicCheck, evaluation] = await Promise.all([
    modelService.checkOffTopicAndGuide(currentQuestion, response, questionType, currentQuestionContext, interview.interviewerStyle, emotionalState),
    modelService.evaluateResponse(currentQuestion, response, questionType, currentQuestionContext)
  ]);

  // 如果检测到偏题
  if (offTopicCheck.isOffTopic && offTopicCheck.guidance) {
    console.log('检测到回答偏题，提供引导');

    // 添加引导解释到对话历史
    interview.dialogHistory.push({
      role: 'interviewer',
      content: offTopicCheck.guidance,
      timestamp: new Date()
    });

    // 保存访谈
    await interview.save();

    // 返回引导信息，不进行深度分析
    return {
      isOffTopic: true,
      nextQuestion: offTopicCheck.guidance,
      guidance: true,
      shouldMoveToNext: false
    };
  }

  let nextQuestion;
  const isBackgroundQuestion = interview.currentQuestionIndex === 0;
  const config = require('./config');
  const maxFollowUps = isBackgroundQuestion 
    ? config.interview.maxFollowUps.background 
    : config.interview.maxFollowUps.regular;
  
  // 根据评分决定是否追问
  const score = evaluation.score || 5;
  const thresholds = config.interview.depthThresholds;
  
  // 决定是否需要追问
  let shouldFollowUp = false;
  if (score < thresholds.needsMore && interview.followUpCount < maxFollowUps) {
    shouldFollowUp = true;
  } else if (score < thresholds.good && interview.followUpCount < Math.floor(maxFollowUps / 2)) {
    // 中等分数，只在追问次数较少时继续追问
    shouldFollowUp = true;
  }
  
  // 对于yes/no或偏好类问题，降低追问标准
  if (questionType === 'yesno' || questionType === 'preference') {
    shouldFollowUp = score < 4 && interview.followUpCount < 1;
  }

  if (shouldFollowUp) {
    // 生成针对性的深入问题，传入上下文和情绪状态
    nextQuestion = await modelService.generateDeeperQuestion(currentQuestion, response, evaluation, currentQuestionContext, interview.interviewerStyle, emotionalState);

    // 增加追问计数
    interview.followUpCount++;

    // 添加追问到对话历史
    interview.dialogHistory.push({
      role: 'interviewer',
      content: nextQuestion,
      timestamp: new Date()
    });
  }

  // 保存访谈
  await interview.save();

  // 返回结果
  return {
    isOffTopic: false,
    evaluation: evaluation,
    score: score,
    nextQuestion: nextQuestion || null,
    guidance: false,
    shouldMoveToNext: !nextQuestion
  };
};

// 获取下一个问题
exports.getNextQuestion = async (interviewId) => {
  // 获取访谈
  const interview = await Interview.findById(interviewId).populate('topicId');
  if (!interview || interview.status === 'completed') {
    return null;
  }

  const topic = interview.topicId;
  const nextQuestionIndex = interview.currentQuestionIndex + 1;

  // 检查是否即将到达最后一个问题
  if (nextQuestionIndex >= topic.keyQuestions.length) {
    // 所有问题已问完，自然结束访谈
    return {
      isLastQuestion: true,
      needsConfirmation: false,
      message: '感谢您参加访谈，将在3秒后进入总结界面',
      shouldAutoEnd: true
    };
  }

  // 检查是否是最后一个问题
  const isLastQuestion = nextQuestionIndex === topic.keyQuestions.length - 1;

  // 移动到下一个问题
  interview.currentQuestionIndex = nextQuestionIndex;
  interview.followUpCount = 0; // 为下一个主问题重置追问计数器

  // 获取当前问题
  const currentQuestion = topic.keyQuestions[interview.currentQuestionIndex];

  // 生成过渡语句，提供更多上下文
  const previousQuestion = interview.currentQuestionIndex > 0
    ? topic.keyQuestions[interview.currentQuestionIndex - 1]
    : null;

  // 获取最近的对话历史作为上下文
  const recentDialogHistory = interview.dialogHistory.slice(-4); // 最近4条对话
  const contextText = recentDialogHistory.map(d => `${d.role === 'interviewer' ? '访谈员' : '受访者'}: ${d.content}`).join('\n');

  const transition = await modelService.generateTransitionWithContext(
    interview.currentQuestionIndex + 1,  // currentIndex (1-based for display)
    topic.keyQuestions.length,  // totalQuestions
    contextText,  // recentHistory
    currentQuestion,  // nextQuestion
    interview.interviewerStyle  // interviewer style
  );

  // 添加过渡语句到对话历史
  const displayText = transition || currentQuestion;
  interview.dialogHistory.push({
    role: 'interviewer',
    content: displayText,
    timestamp: new Date()
  });

  // 保存访谈
  await interview.save();

  // 返回结果
  return {
    question: currentQuestion,
    transition,
    fullText: transition ? `${transition} ${currentQuestion}` : currentQuestion,
    questionIndex: interview.currentQuestionIndex,
    totalQuestions: topic.keyQuestions.length,
    isLastQuestion: isLastQuestion
  };
};

// 确认进入最后问题
exports.confirmLastQuestion = async (interviewId) => {
  const interview = await Interview.findById(interviewId).populate('topicId');
  if (!interview || interview.status === 'completed') {
    return null;
  }

  const topic = interview.topicId;
  const lastQuestionIndex = topic.keyQuestions.length - 1;

  // 移动到最后一个问题
  interview.currentQuestionIndex = lastQuestionIndex;
  interview.followUpCount = 0;

  const lastQuestion = topic.keyQuestions[lastQuestionIndex];
  const previousQuestion = lastQuestionIndex > 0 ? topic.keyQuestions[lastQuestionIndex - 1] : null;

  // 获取最近的对话历史作为上下文
  const recentDialogHistory = interview.dialogHistory.slice(-4);
  const contextText = recentDialogHistory.map(d => `${d.role === 'interviewer' ? '访谈员' : '受访者'}: ${d.content}`).join('\n');

  const transition = await modelService.generateTransitionWithContext(
    lastQuestionIndex + 1,  // currentIndex (1-based for display)
    topic.keyQuestions.length,  // totalQuestions
    contextText,  // recentHistory
    lastQuestion,  // nextQuestion
    interview.interviewerStyle  // interviewer style
  );

  const displayText = transition || lastQuestion;
  interview.dialogHistory.push({
    role: 'interviewer',
    content: displayText,
    timestamp: new Date()
  });

  await interview.save();

  return {
    question: lastQuestion,
    transition,
    fullText: transition ? `${transition} ${lastQuestion}` : lastQuestion,
    questionIndex: lastQuestionIndex,
    totalQuestions: topic.keyQuestions.length,
    isLastQuestion: true
  };
};

// 结束访谈
exports.endInterview = async (interviewId) => {
  console.log('=== endInterview called with ID:', interviewId);
  
  // 获取访谈
  const interview = await Interview.findById(interviewId).populate('topicId');
  if (!interview || interview.status === 'completed') {
    console.log('Interview not found or already completed');
    return null;
  }

  // 检查是否有未回答的问题
  const topic = interview.topicId;
  const totalQuestions = topic.keyQuestions.length;
  const currentQuestionIndex = interview.currentQuestionIndex;
  
  console.log('=== 结束访谈处理 ===');
  console.log('当前问题索引:', currentQuestionIndex);
  console.log('总问题数:', totalQuestions);
  console.log('对话历史长度（处理前）:', interview.dialogHistory.length);
  
  // 检查当前是背景问题（索引0）还是主题问题
  const isOnBackgroundQuestion = currentQuestionIndex === 0;
  const mainQuestionsStartIndex = 0; // 主题问题从索引0开始
  
  // 如果用户在背景问题阶段就结束，需要记录所有主题问题
  if (isOnBackgroundQuestion) {
    console.log('用户在背景问题阶段结束访谈');
    // 获取最后一个对话条目
    const lastDialog = interview.dialogHistory[interview.dialogHistory.length - 1];
    
    // 如果最后一个是背景问题且得到了回答，我们需要添加所有主题问题
    // 为所有主题问题添加记录
    for (let i = 0; i < totalQuestions; i++) {
      const question = topic.keyQuestions[i];
      
      // 添加问题
      interview.dialogHistory.push({
        role: 'interviewer',
        content: `[系统记录：以下问题因用户提前结束访谈而未被提问] ${question}`,
        timestamp: new Date()
      });
      
      // 添加未回答记录
      interview.dialogHistory.push({
        role: 'interviewee',
        content: '[未回答 - 用户已提前结束访谈]',
        timestamp: new Date()
      });
      
      console.log(`添加了问题 ${i+1}: ${question}`);
    }
  } else {
    console.log('用户在主题问题阶段结束访谈');
    // 用户已经进入主题问题阶段
    // 获取最后一个对话条目
    const lastDialog = interview.dialogHistory[interview.dialogHistory.length - 1];
    
    // 如果最后一个是访谈员的问题且没有得到回答，添加用户选择跳过的记录
    if (lastDialog && lastDialog.role === 'interviewer') {
      interview.dialogHistory.push({
        role: 'interviewee',
        content: '[用户选择提前结束访谈，跳过了当前问题]',
        timestamp: new Date()
      });
      console.log('添加了当前问题的跳过记录');
    }
    
    // 为剩余的未问问题添加记录
    for (let i = currentQuestionIndex + 1; i < totalQuestions; i++) {
      const question = topic.keyQuestions[i];
      
      // 添加问题
      interview.dialogHistory.push({
        role: 'interviewer',
        content: `[系统记录：以下问题因用户提前结束访谈而未被提问] ${question}`,
        timestamp: new Date()
      });
      
      // 添加未回答记录
      interview.dialogHistory.push({
        role: 'interviewee',
        content: '[未回答 - 用户已提前结束访谈]',
        timestamp: new Date()
      });
      
      console.log(`添加了问题 ${i+1}: ${question}`);
    }
  }
  
  console.log('对话历史长度（处理后）:', interview.dialogHistory.length);

  // 更新状态
  interview.status = 'completed';
  await interview.save();
  
  // 验证保存后的数据
  const savedInterview = await Interview.findById(interviewId);
  console.log('保存后的对话历史长度:', savedInterview.dialogHistory.length);
  console.log('===================');

  // 准备生成总结所需的数据
  const title = topic.title;
  const outline = topic.outline;
  const dialogHistory = interview.dialogHistory;
  const scoringCriteria = interview.ratingMetrics || [];

  // 生成访谈总结和客观评分，添加错误处理
  let summaryData, objectiveMetrics;
  try {
    // 使用优化版本进行并行处理和缓存
    console.log('Using optimized summary generation with Redis caching...');
    [summaryData, objectiveMetrics] = await Promise.all([
      modelServiceOptimized.generateSummaryOptimized(title, outline, dialogHistory, scoringCriteria),
      modelServiceOptimized.evaluateObjectiveMetricsOptimized(dialogHistory)
    ]);
  } catch (error) {
    console.error('Error generating summary or metrics:', error);
    // 如果 AI 生成失败，使用默认值
    summaryData = {
      takeaways: '访谈总结生成失败，请稍后重试。',
      points: {},
      explanations: {}
    };
    objectiveMetrics = {
      scores: {},
      explanations: {}
    };
  }

  // 获取该主题下的总结数量，以确定总结编号
  const summaryCount = await Summary.countDocuments({ topicId: topic._id });
  
  // 创建总结文档
  // Ensure the order of points and explanations match the scoring criteria
  const orderedPoints = [];
  const orderedExplanations = [];
  
  console.log('Summary data from AI:', JSON.stringify(summaryData, null, 2));
  
  if (summaryData.points && summaryData.explanations) {
    // Check if points is an object (from optimized version) or array (from original version)
    if (Array.isArray(summaryData.points)) {
      // Original format - already an array
      orderedPoints.push(...summaryData.points);
      orderedExplanations.push(...summaryData.explanations);
    } else {
      // Optimized format - convert object to array in scoring criteria order
      scoringCriteria.forEach((criterion) => {
        const point = summaryData.points[criterion] || 5;
        const explanation = summaryData.explanations[criterion] || '评分数据缺失';
        orderedPoints.push(point);
        orderedExplanations.push(explanation);
      });
    }
    console.log(`Created ordered arrays - points: ${orderedPoints.length}, explanations: ${orderedExplanations.length}`);
  } else {
    // If no ratings data, create default ones
    scoringCriteria.forEach(() => {
      orderedPoints.push(5);
      orderedExplanations.push('AI未能生成评分数据');
    });
  }
  
  const summary = new Summary({
    interviewId: interview._id,
    topicId: topic._id,
    topicTitle: title,
    summaryNumber: summaryCount + 1,
    takeaways: typeof summaryData.takeaways === 'string' ? summaryData.takeaways : 
               Array.isArray(summaryData.takeaways) ? summaryData.takeaways.join('\n') : 
               JSON.stringify(summaryData.takeaways),
    points: orderedPoints.length > 0 ? orderedPoints : Object.values(summaryData.points || {}),
    explanations: orderedExplanations.length > 0 ? orderedExplanations : Object.values(summaryData.explanations || {}),
    dialogHistory: dialogHistory,
    objectiveScores: objectiveMetrics.scores || {},
    objectiveExplanations: objectiveMetrics.explanations || {}
  });

  await summary.save();
  
  // Update the interview with the summary reference
  interview.summary = summary._id;
  await interview.save();

  return {
    isCompleted: true,
    summaryId: summary._id,
    aiTimeout: summaryData.takeaways === '访谈总结生成失败，请稍后重试。'
  };
};

// 辅助函数：获取当前问题
function getCurrentQuestion(interview) {
  const topic = interview.topicId;
  return topic.keyQuestions[interview.currentQuestionIndex];
}

// 辅助函数：检测问题类型
function detectQuestionType(question) {
  const lowerQuestion = question.toLowerCase();
  
  // Yes/No questions
  if (lowerQuestion.includes('是否') || lowerQuestion.includes('会不会') || 
      lowerQuestion.includes('愿意') || lowerQuestion.includes('同意') ||
      lowerQuestion.match(/吗[？?]?$/)) {
    return 'yesno';
  }
  
  // Preference questions
  if (lowerQuestion.includes('喜欢') || lowerQuestion.includes('偏好') || 
      lowerQuestion.includes('倾向') || lowerQuestion.includes('更愿意')) {
    return 'preference';
  }
  
  // How/Why questions (usually require deeper answers)
  if (lowerQuestion.includes('如何') || lowerQuestion.includes('怎么') || 
      lowerQuestion.includes('为什么') || lowerQuestion.includes('原因')) {
    return 'analytical';
  }
  
  return 'regular';
}

// 辅助函数：获取当前问题的上下文
function getCurrentQuestionContext(interview) {
  // 找到当前主问题的起始位置
  let startIdx = interview.dialogHistory.length - 1;
  let questionCount = 0;
  
  console.log('=== 获取当前问题上下文 ===');
  console.log('对话历史长度:', interview.dialogHistory.length);
  console.log('主题关键问题:', interview.topicId.keyQuestions);
  
  // 向前查找，直到找到之前的主问题或到达开始
  for (let i = interview.dialogHistory.length - 1; i >= 0; i--) {
    const entry = interview.dialogHistory[i];
    if (entry.role === 'interviewer') {
      // 检查是否是主问题（通过检查是否包含关键问题）
      const isMainQuestion = interview.topicId.keyQuestions.some(q => 
        entry.content.includes(q)
      );
      
      console.log(`检查第${i}条 - 主问题: ${isMainQuestion}, 内容: ${entry.content.substring(0, 50)}...`);
      
      if (isMainQuestion && questionCount > 0) {
        startIdx = i + 1;
        break;
      }
      if (isMainQuestion) {
        questionCount++;
      }
    }
  }
  
  // 返回当前问题的对话历史
  const context = interview.dialogHistory.slice(Math.max(0, startIdx));
  console.log(`返回的上下文: 从索引${startIdx}开始，包含${context.length}条记录`);
  console.log('上下文内容:');
  context.forEach((entry, idx) => {
    console.log(`  ${idx}. [${entry.role}]: ${entry.content.substring(0, 80)}...`);
  });
  console.log('===================');
  
  return context;
}

// 获取特定主题的所有访谈
exports.getInterviewsByTopic = async (topicId) => {
  // 获取已完成的访谈
  const completedInterviews = await Interview.find({ 
    topicId: topicId,
    status: 'completed'
  }).populate('topicId').sort({ createdAt: -1 });
  
  // 过滤出有总结的访谈（检查Summary集合）
  const Summary = require('./Summary');
  const interviewsWithSummary = [];
  
  for (const interview of completedInterviews) {
    const summaryExists = await Summary.findOne({ interviewId: interview._id });
    if (summaryExists) {
      interviewsWithSummary.push(interview);
    }
  }
  
  return interviewsWithSummary;
};
