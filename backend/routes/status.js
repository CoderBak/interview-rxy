const express = require('express');
const router = express.Router();
const aiQueueService = require('../services/aiQueueService');
const cacheService = require('../services/cacheService');
const mongoose = require('mongoose');

/**
 * System status endpoint
 * Provides health check and metrics
 */
router.get('/health', async (req, res) => {
  try {
    const status = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: {
          connected: mongoose.connection.readyState === 1,
          state: ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState]
        },
        cache: {
          connected: cacheService.isConnected
        },
        aiQueue: aiQueueService.getStatus()
      },
      metrics: {
        ai: aiQueueService.getMetrics(),
        memory: {
          used: process.memoryUsage().heapUsed / 1024 / 1024,
          total: process.memoryUsage().heapTotal / 1024 / 1024,
          unit: 'MB'
        },
        uptime: process.uptime()
      }
    };

    // Check if any service is unhealthy
    if (!status.services.database.connected || 
        status.services.aiQueue.queueLength > 80) {
      status.status = 'degraded';
    }

    res.json(status);
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
});

/**
 * Detailed metrics endpoint
 */
router.get('/metrics', async (req, res) => {
  try {
    const [cacheStats, dbStats] = await Promise.all([
      cacheService.getStats(),
      mongoose.connection.db.stats()
    ]);

    res.json({
      timestamp: new Date().toISOString(),
      ai: {
        queue: aiQueueService.getMetrics(),
        status: aiQueueService.getStatus()
      },
      cache: cacheStats,
      database: {
        collections: dbStats.collections,
        dataSize: (dbStats.dataSize / 1024 / 1024).toFixed(2) + ' MB',
        indexSize: (dbStats.indexSize / 1024 / 1024).toFixed(2) + ' MB',
        avgObjSize: dbStats.avgObjSize
      },
      system: {
        nodeVersion: process.version,
        platform: process.platform,
        cpuUsage: process.cpuUsage(),
        memory: process.memoryUsage()
      }
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch metrics',
      message: error.message
    });
  }
});

/**
 * Queue status endpoint
 */
router.get('/queue', (req, res) => {
  res.json({
    status: aiQueueService.getStatus(),
    metrics: aiQueueService.getMetrics()
  });
});

/**
 * Graceful degradation control
 */
router.post('/degradation', (req, res) => {
  const { mode } = req.body;
  
  if (mode === 'enable') {
    process.env.ENABLE_AI = 'false';
    res.json({ message: 'AI service disabled for graceful degradation' });
  } else if (mode === 'disable') {
    process.env.ENABLE_AI = 'true';
    res.json({ message: 'AI service re-enabled' });
  } else {
    res.status(400).json({ error: 'Invalid mode. Use "enable" or "disable"' });
  }
});

module.exports = router;