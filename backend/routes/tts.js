/**
 * TTS 路由 - 处理语音相关请求
 */
const express = require('express');
const router = express.Router();
const ttsService = require('../services/ttsService');
const { aiOperationLimiter } = require('../middleware/rateLimiter');

// 生成语音
router.post('/generate', aiOperationLimiter, async (req, res) => {
  try {
    const { text, voiceId, voice, styleKey, options } = req.body;
    
    if (!text) {
      return res.status(400).json({
        success: false,
        message: '文本内容不能为空'
      });
    }
    
    // 兼容旧的styleKey参数，优先使用voiceId或voice
    const selectedVoice = voiceId || voice || styleKey;
    const audioBuffer = await ttsService.textToSpeech(text, selectedVoice, options);
    
    if (audioBuffer) {
      res.set({
        'Content-Type': 'audio/mpeg',
        'Content-Length': audioBuffer.length,
        'Cache-Control': 'public, max-age=3600' // 缓存1小时
      });
      res.send(audioBuffer);
    } else {
      res.status(503).json({
        success: false,
        message: 'TTS 服务暂时不可用'
      });
    }
  } catch (error) {
    console.error('TTS generation error:', error);
    res.status(500).json({
      success: false,
      message: '语音生成失败',
      error: error.message
    });
  }
});

// 批量生成语音
router.post('/generate-batch', aiOperationLimiter, async (req, res) => {
  try {
    const { texts, voiceId, voice, styleKey, options } = req.body;
    
    if (!Array.isArray(texts) || texts.length === 0) {
      return res.status(400).json({
        success: false,
        message: '文本数组不能为空'
      });
    }
    
    if (texts.length > 10) {
      return res.status(400).json({
        success: false,
        message: '批量生成最多支持10条文本'
      });
    }
    
    // 兼容旧的styleKey参数，优先使用voiceId或voice
    const selectedVoice = voiceId || voice || styleKey;
    const results = await ttsService.batchTextToSpeech(texts, selectedVoice, options);
    
    res.json({
      success: true,
      data: results
    });
  } catch (error) {
    console.error('Batch TTS generation error:', error);
    res.status(500).json({
      success: false,
      message: '批量语音生成失败',
      error: error.message
    });
  }
});

// 获取可用音色
router.get('/voices', async (req, res) => {
  try {
    const voices = ttsService.getAvailableVoices();
    res.json({
      success: true,
      data: voices
    });
  } catch (error) {
    console.error('Failed to get TTS voices:', error);
    res.status(500).json({
      success: false,
      message: '获取语音音色失败',
      error: error.message
    });
  }
});

// 获取音色详情
router.get('/voices/:voiceId', async (req, res) => {
  try {
    const { voiceId } = req.params;
    const voiceDetails = ttsService.getVoiceDetails(voiceId);
    
    if (voiceDetails) {
      res.json({
        success: true,
        data: voiceDetails
      });
    } else {
      res.status(404).json({
        success: false,
        message: '音色不存在'
      });
    }
  } catch (error) {
    console.error('Failed to get voice details:', error);
    res.status(500).json({
      success: false,
      message: '获取音色详情失败',
      error: error.message
    });
  }
});

// 兼容旧的styles端点
router.get('/styles', async (req, res) => {
  // 重定向到voices端点
  const voices = ttsService.getAvailableVoices();
  res.json({
    success: true,
    data: voices.map(v => ({ key: v.id, name: v.name }))
  });
});

// 健康检查
router.get('/health', async (req, res) => {
  try {
    const health = await ttsService.checkHealth();
    
    if (health.healthy) {
      res.json({
        success: true,
        data: health
      });
    } else {
      res.status(503).json({
        success: false,
        message: 'TTS 服务不健康',
        data: health
      });
    }
  } catch (error) {
    console.error('TTS health check error:', error);
    res.status(503).json({
      success: false,
      message: 'TTS 服务健康检查失败',
      error: error.message
    });
  }
});

// 清除缓存（需要管理员权限）
router.delete('/cache', async (req, res) => {
  try {
    // 这里应该添加管理员权限验证
    const localResult = ttsService.clearLocalCache();
    
    let remoteResult = null;
    try {
      remoteResult = await ttsService.clearRemoteCache();
    } catch (error) {
      console.error('Failed to clear remote cache:', error.message);
    }
    
    res.json({
      success: true,
      data: {
        local: localResult,
        remote: remoteResult || { message: 'Remote cache clear failed' }
      }
    });
  } catch (error) {
    console.error('Cache clear error:', error);
    res.status(500).json({
      success: false,
      message: '清除缓存失败',
      error: error.message
    });
  }
});

module.exports = router;