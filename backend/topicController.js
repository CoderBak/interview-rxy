const topicService = require('./topicService');
const { asyncHandler, ValidationError, NotFoundError } = require('./utils/errorHandler');
const { validators, sanitizers, validate } = require('./utils/validation');

// Validation schemas
const createTopicSchema = {
  title: {
    sanitize: ['trim', 'normalizeWhitespace'],
    validate: [
      (value) => validators.required(value, 'Title'),
      (value) => validators.length(value, 'Title', 1, 200)
    ]
  },
  outline: {
    sanitize: ['trim', 'normalizeWhitespace'],
    validate: [
      (value) => validators.required(value, 'Outline'),
      (value) => validators.length(value, 'Outline', 1, 5000)
    ]
  },
  keyQuestions: {
    sanitize: [(value) => {
      if (!Array.isArray(value)) return value;
      return value
        .map(q => sanitizers.trim(q))
        .filter(q => q.length > 0);
    }],
    validate: [
      (value) => validators.required(value, 'Key questions'),
      (value) => validators.array(value, 'Key questions', { minLength: 1, maxLength: 50 })
    ]
  }
};

// 获取所有访谈主题
exports.getAllTopics = asyncHandler(async (req, res) => {
  const topics = await topicService.getAllTopics();
  res.json({ success: true, data: topics });
});

// 创建新访谈主题
exports.createTopic = [
  validate(createTopicSchema),
  asyncHandler(async (req, res) => {
    const { title, outline, keyQuestions } = req.body;

    const newTopic = await topicService.createTopic({
      title,
      outline,
      keyQuestions
    });

    res.status(201).json({ success: true, data: newTopic });
  })
];

// 获取特定访谈主题
exports.getTopicById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  // Validate ID format
  validators.mongoId(id, 'Topic ID');
  
  const topic = await topicService.getTopicById(id);
  if (!topic) {
    throw new NotFoundError('Topic');
  }
  
  res.json({ success: true, data: topic });
});

// 更新访谈主题
exports.updateTopic = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, outline, keyQuestions } = req.body;
  
  // Validate ID format
  validators.mongoId(id, 'Topic ID');
  
  // Sanitize input
  const updateData = {};
  if (title !== undefined) {
    updateData.title = sanitizers.trim(title);
    validators.length(updateData.title, 'Title', 1, 200);
  }
  if (outline !== undefined) {
    updateData.outline = sanitizers.trim(outline);
    validators.length(updateData.outline, 'Outline', 1, 5000);
  }
  if (keyQuestions !== undefined) {
    updateData.keyQuestions = keyQuestions
      .map(q => sanitizers.trim(q))
      .filter(q => q.length > 0);
    validators.array(updateData.keyQuestions, 'Key questions', { minLength: 1, maxLength: 50 });
  }
  
  const updatedTopic = await topicService.updateTopic(id, updateData);
  
  if (!updatedTopic) {
    throw new NotFoundError('Topic');
  }
  
  res.json({ success: true, data: updatedTopic });
});

// 删除访谈主题
exports.deleteTopic = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  // Validate ID format
  validators.mongoId(id, 'Topic ID');
  
  const result = await topicService.deleteTopic(id);
  if (!result) {
    throw new NotFoundError('Topic');
  }
  
  res.json({ success: true, message: 'Topic deleted successfully' });
});