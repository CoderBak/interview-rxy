const Summary = require('./Summary');
const Interview = require('./Interview');

// 获取访谈总结
exports.getSummaryByInterviewId = async (interviewId) => {
  const summary = await Summary.findOne({ interviewId }).lean();
  
  // If dialogHistory is missing (old summaries), populate from interview
  if (summary && !summary.dialogHistory) {
    const interview = await Interview.findById(interviewId).lean();
    if (interview && interview.dialogHistory) {
      summary.dialogHistory = interview.dialogHistory;
    }
  }
  
  return summary;
};

// 创建访谈总结
exports.createSummary = async (summaryData) => {
  const newSummary = new Summary(summaryData);
  return await newSummary.save();
};

// 导出总结
exports.exportSummary = async (interviewId, format = 'json') => {
  const summary = await Summary.findOne({ interviewId }).lean();

  if (!summary) {
    console.log('Export - Summary not found for interviewId:', interviewId);
    return null;
  }

  const interview = await Interview.findById(interviewId).populate('topicId').lean();

  if (!interview) {
    console.log('Export - Interview not found for ID:', interviewId);
    return null;
  }
  
  // Debug info
  const debugInfo = {
    interviewId: interviewId,
    dialogHistoryLength: interview.dialogHistory?.length || 0,
    topicTitle: interview.topicId?.title || 'No title',
    hasKeyQuestions: !!interview.topicId?.keyQuestions,
    keyQuestionsLength: interview.topicId?.keyQuestions?.length || 0
  };
  console.log('Export debug:', debugInfo);

  // 根据格式导出
  switch (format.toLowerCase()) {
    case 'json':
      const jsonExport = {
        topic: interview.topicId.title,
        outline: interview.topicId.outline,
        keyQuestions: interview.topicId.keyQuestions,
        dialogHistory: interview.dialogHistory,
        takeaways: summary.takeaways,
        points: summary.points,
        explanations: summary.explanations,
        objectiveScores: summary.objectiveScores || {},
        objectiveExplanations: summary.objectiveExplanations || {},
        exportedAt: new Date()
      };
      console.log('JSON Export - Keys:', Object.keys(jsonExport));
      console.log('JSON Export - Has dialogHistory:', !!jsonExport.dialogHistory);
      console.log('JSON Export - dialogHistory length:', jsonExport.dialogHistory?.length);
      return jsonExport;

    case 'text':
      let textContent = `访谈主题: ${interview.topicId.title}\n`;
      textContent += `访谈大纲: ${interview.topicId.outline}\n\n`;
      
      // 添加完整对话历史
      textContent += `=== 完整对话记录 ===\n\n`;
      const dialogHistory = interview.dialogHistory || [];
      dialogHistory.forEach((entry, index) => {
        const role = entry.role === 'interviewer' ? '访谈员' : '受访者';
        const timestamp = new Date(entry.timestamp).toLocaleString('zh-CN');
        textContent += `[${timestamp}] ${role}: ${entry.content}\n\n`;
      });
      
      textContent += `\n=== 访谈总结 ===\n\n`;
      textContent += `主要收获:\n${summary.takeaways}\n\n`;
      
      // 主观评分
      textContent += `评分与说明:\n`;
      for (let i = 0; i < summary.points.length; i++) {
        textContent += `${i + 1}. 评分: ${summary.points[i]}/10\n   说明: ${summary.explanations[i]}\n\n`;
      }
      
      // 客观评分（如果存在）
      if (summary.objectiveScores && Object.keys(summary.objectiveScores).length > 0) {
        textContent += `\n客观评分指标:\n`;
        for (const [metric, score] of Object.entries(summary.objectiveScores)) {
          const explanation = summary.objectiveExplanations?.[metric] || '';
          textContent += `- ${metric}: ${score}/10\n  说明: ${explanation}\n\n`;
        }
      }

      textContent += `\n导出时间: ${new Date().toLocaleString('zh-CN')}`;

      return { content: textContent };

    default:
      return {
        topic: interview.topicId.title,
        outline: interview.topicId.outline,
        keyQuestions: interview.topicId.keyQuestions,
        dialogHistory: interview.dialogHistory,
        takeaways: summary.takeaways,
        points: summary.points,
        explanations: summary.explanations,
        objectiveScores: summary.objectiveScores || {},
        objectiveExplanations: summary.objectiveExplanations || {},
        exportedAt: new Date()
      };
  }
};

// 获取所有总结
exports.getAllSummaries = async () => {
  return await Summary.find().populate({
    path: 'interviewId',
    populate: { path: 'topicId', select: 'title' }
  }).sort({ createdAt: -1 }).lean();
};

// 删除总结
exports.deleteSummary = async (interviewId) => {
  try {
    // 删除总结记录
    const deletedSummary = await Summary.findOneAndDelete({ interviewId });

    if (!deletedSummary) {
      return null;
    }

    // 可选：同时删除对应的访谈记录，或者只清除访谈记录中的summary引用
    const interview = await Interview.findById(interviewId);
    if (interview) {
      interview.summary = null;
      await interview.save();
    }

    return deletedSummary;
  } catch (error) {
    throw error;
  }
};
