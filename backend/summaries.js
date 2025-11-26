// 总结相关API路由
const express = require('express');
const router = express.Router();
const summaryController = require('./summaryController');

// 获取所有总结
router.get('/', summaryController.getAllSummaries);

// 创建访谈总结
router.post('/', summaryController.createSummary);

// 获取访谈总结
router.get('/:interviewId', summaryController.getSummary);

// 导出总结
router.post('/:interviewId/export', summaryController.exportSummary);

// Debug endpoint
router.get('/:interviewId/debug', async (req, res) => {
  const Interview = require('./Interview');
  const Summary = require('./Summary');
  const summaryService = require('./summaryService');
  
  try {
    const interviewId = req.params.interviewId;
    const interview = await Interview.findById(interviewId).populate('topicId');
    const summary = await Summary.findOne({ interviewId });
    
    // Test the export service directly
    const exportResult = await summaryService.exportSummary(interviewId, 'json');
    
    // Get the raw object keys before sending
    const exportKeys = exportResult ? Object.keys(exportResult) : [];
    
    res.json({
      success: true,
      data: {
        interviewId,
        hasInterview: !!interview,
        hasSummary: !!summary,
        dialogHistoryLength: interview?.dialogHistory?.length || 0,
        topicTitle: interview?.topicId?.title,
        keyQuestionsLength: interview?.topicId?.keyQuestions?.length || 0,
        exportKeys: exportKeys,
        exportHasDialogHistory: !!exportResult?.dialogHistory,
        exportHasKeyQuestions: !!exportResult?.keyQuestions,
        exportDialogHistoryLength: exportResult?.dialogHistory?.length || 0,
        exportKeyQuestionsLength: exportResult?.keyQuestions?.length || 0
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Test export endpoint - bypasses service layer
router.get('/:interviewId/test-export', async (req, res) => {
  const Interview = require('./Interview');
  const Summary = require('./Summary');
  
  try {
    const interviewId = req.params.interviewId;
    
    // Use lean() to get plain objects
    const interview = await Interview.findById(interviewId).populate('topicId').lean();
    const summary = await Summary.findOne({ interviewId }).lean();
    
    if (!interview || !summary) {
      return res.status(404).json({ success: false, message: 'Data not found' });
    }
    
    // Build export object
    const exportData = {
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
    
    console.log('Test export - Keys:', Object.keys(exportData));
    console.log('Test export - Has dialogHistory:', !!exportData.dialogHistory);
    console.log('Test export - Has keyQuestions:', !!exportData.keyQuestions);
    
    res.json({ success: true, data: exportData });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 删除总结
router.delete('/:interviewId', summaryController.deleteSummary);

module.exports = router;
