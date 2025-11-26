const mongoose = require('mongoose');

const InterviewSchema = new mongoose.Schema({
  topicId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Topic',
    required: true
  },
  status: {
    type: String,
    enum: ['in-progress', 'completed'],
    default: 'in-progress'
  },
  currentQuestionIndex: {
    type: Number,
    default: 0
  },
  followUpCount: {
    type: Number,
    default: 0
  },
  dialogHistory: [{
    role: {
      type: String,
      enum: ['interviewer', 'interviewee'],
      required: true
    },
    content: {
      type: String,
      required: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    }
  }],
  ratingMetrics: [{
    type: String
  }], // 存储评分指标
  interviewerStyle: {
    type: String,
    enum: ['friendly', 'professional', 'inspiring', 'casual'],
    default: 'friendly'
  }, // 存储选定的访谈风格
  mode: {
    type: String,
    enum: ['text', 'voice'],
    default: 'text'
  }, // 存储访谈模式
  voiceId: {
    type: String,
    enum: ['en_man', 'en_woman', null],
    default: null
  }, // 存储TTS音色ID
  allowCamera: {
    type: Boolean,
    default: false
  }, // 存储是否允许使用摄像头
  summary: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Summary'
  }, // 引用总结文档
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// 更新时自动更新updatedAt字段
InterviewSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Interview', InterviewSchema);
