// Response validation utilities
const modelService = require('../modelService');

// Check if response is empty or whitespace only
function isEmptyResponse(response) {
  if (!response || typeof response !== 'string') {
    return true;
  }
  
  return response.trim().length === 0;
}

// Check if response contains only repetitive characters
function isRepetitiveText(response) {
  if (!response || response.length < 3) {
    return false;
  }
  
  const trimmed = response.trim();
  
  // Check for single character repetition (e.g., "aaaaa", "!!!!!")
  const uniqueChars = new Set(trimmed.replace(/\s/g, '')).size;
  if (uniqueChars <= 2 && trimmed.length > 10) {
    return true;
  }
  
  // Check for pattern repetition (e.g., "hahaha", "lalala")
  if (trimmed.length >= 6) {
    for (let patternLength = 1; patternLength <= 3; patternLength++) {
      const pattern = trimmed.substring(0, patternLength);
      const repeated = pattern.repeat(Math.floor(trimmed.length / patternLength));
      if (repeated === trimmed.substring(0, repeated.length)) {
        return true;
      }
    }
  }
  
  return false;
}

// Check if response is too short for meaningful content
function isTooShort(response, minLength = 5) {
  if (!response || typeof response !== 'string') {
    return true;
  }
  
  // Remove spaces and punctuation for actual content check
  const contentOnly = response.replace(/[\s\p{P}]/gu, '');
  return contentOnly.length < minLength;
}

// Check if response contains only gibberish or random characters
function isGibberish(response) {
  if (!response || response.length < 3) {
    return false;
  }
  
  const trimmed = response.trim().toLowerCase();
  
  // Common patterns of gibberish
  const gibberishPatterns = [
    /^[aeiou]+$/i,  // Only vowels
    /^[bcdfghjklmnpqrstvwxyz]+$/i,  // Only consonants
    /^(\w)\1{4,}$/,  // Same character repeated 5+ times
    /^[!@#$%^&*()]+$/,  // Only special characters
    /^[0-9]+$/,  // Only numbers
    /^(asdf|qwer|zxcv|jkl;|uiop|hjkl|dfgh|cvbn)+$/i,  // Keyboard mashing patterns
    /^[a-z]{20,}$/,  // Very long string of random letters
    /^[a-z]{4,12}$/i,  // Random letters (4-12 chars, common for keyboard mashing)
    /^(一|二|三|四|五|六|七|八|九|十|零)+$/,  // Chinese numbers only
    /^[\u4e00-\u9fa5]{1,3}$/, // 1-3 random Chinese characters
  ];
  
  // Check for random seeming patterns like "123pkueqwex"
  const hasRandomPattern = /^[\d]+[a-z]+$/i.test(trimmed) || /^[a-z]+[\d]+[a-z]+$/i.test(trimmed);
  
  return gibberishPatterns.some(pattern => pattern.test(trimmed)) || hasRandomPattern;
}

// Comprehensive validation function
async function validateResponse(response, context = {}) {
  const validationResult = {
    isValid: true,
    reason: null,
    suggestion: null
  };
  
  // Check if empty
  if (isEmptyResponse(response)) {
    validationResult.isValid = false;
    validationResult.reason = '您的回答不能为空';
    validationResult.suggestion = '请输入您的回答，分享您的想法或经验。';
    return validationResult;
  }
  
  // Check if too short
  if (isTooShort(response, 5)) {
    validationResult.isValid = false;
    validationResult.reason = '您的回答过于简短';
    validationResult.suggestion = '请提供更详细的回答，至少包含一个完整的句子。';
    return validationResult;
  }
  
  // Check for repetitive text
  if (isRepetitiveText(response)) {
    validationResult.isValid = false;
    validationResult.reason = '您的回答包含重复内容';
    validationResult.suggestion = '请认真回答问题，分享您真实的想法。';
    return validationResult;
  }
  
  // Check for gibberish
  if (isGibberish(response)) {
    validationResult.isValid = false;
    validationResult.reason = '您的回答似乎不是有意义的内容';
    validationResult.suggestion = '请用完整的句子认真回答问题。';
    return validationResult;
  }
  
  // Additional AI-based validation for nonsensical content
  if (context.checkWithAI && response.length > 10) {
    try {
      const aiValidation = await modelService.validateResponseQuality(response, context.question);
      if (aiValidation && !aiValidation.isValid) {
        validationResult.isValid = false;
        validationResult.reason = aiValidation.reason || '您的回答需要更加认真对待';
        validationResult.suggestion = aiValidation.suggestion || '请根据问题提供真实、相关的回答。';
        return validationResult;
      }
    } catch (error) {
      console.error('AI validation error:', error);
      // Continue with basic validation if AI fails
    }
  }
  
  return validationResult;
}

module.exports = {
  validateResponse,
  isEmptyResponse,
  isRepetitiveText,
  isTooShort,
  isGibberish
};