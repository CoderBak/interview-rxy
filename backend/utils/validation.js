const { ValidationError } = require('./errorHandler');

// Common validation patterns
const patterns = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  url: /^https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)$/,
  mongoId: /^[0-9a-fA-F]{24}$/,
  alphanumeric: /^[a-zA-Z0-9]+$/,
  phone: /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{4,6}$/
};

// Validation helpers
const validators = {
  // Check if value is required
  required: (value, fieldName) => {
    if (!value || (typeof value === 'string' && value.trim() === '')) {
      throw new ValidationError(`${fieldName} is required`, fieldName);
    }
    return true;
  },

  // Check string length
  length: (value, fieldName, min, max) => {
    if (typeof value !== 'string') {
      throw new ValidationError(`${fieldName} must be a string`, fieldName);
    }
    
    if (min && value.length < min) {
      throw new ValidationError(`${fieldName} must be at least ${min} characters`, fieldName);
    }
    
    if (max && value.length > max) {
      throw new ValidationError(`${fieldName} must be at most ${max} characters`, fieldName);
    }
    
    return true;
  },

  // Check if value matches pattern
  pattern: (value, fieldName, pattern, message) => {
    if (!pattern.test(value)) {
      throw new ValidationError(message || `${fieldName} has invalid format`, fieldName);
    }
    return true;
  },

  // Validate email
  email: (value, fieldName = 'Email') => {
    validators.pattern(value, fieldName, patterns.email, `${fieldName} is not valid`);
    return true;
  },

  // Validate URL
  url: (value, fieldName = 'URL') => {
    validators.pattern(value, fieldName, patterns.url, `${fieldName} is not valid`);
    return true;
  },

  // Validate MongoDB ObjectId
  mongoId: (value, fieldName = 'ID') => {
    validators.pattern(value, fieldName, patterns.mongoId, `${fieldName} is not a valid ID`);
    return true;
  },

  // Validate array
  array: (value, fieldName, options = {}) => {
    if (!Array.isArray(value)) {
      throw new ValidationError(`${fieldName} must be an array`, fieldName);
    }
    
    if (options.minLength && value.length < options.minLength) {
      throw new ValidationError(`${fieldName} must have at least ${options.minLength} items`, fieldName);
    }
    
    if (options.maxLength && value.length > options.maxLength) {
      throw new ValidationError(`${fieldName} must have at most ${options.maxLength} items`, fieldName);
    }
    
    if (options.unique && new Set(value).size !== value.length) {
      throw new ValidationError(`${fieldName} must contain unique values`, fieldName);
    }
    
    return true;
  },

  // Validate number
  number: (value, fieldName, options = {}) => {
    const num = Number(value);
    
    if (isNaN(num)) {
      throw new ValidationError(`${fieldName} must be a number`, fieldName);
    }
    
    if (options.min !== undefined && num < options.min) {
      throw new ValidationError(`${fieldName} must be at least ${options.min}`, fieldName);
    }
    
    if (options.max !== undefined && num > options.max) {
      throw new ValidationError(`${fieldName} must be at most ${options.max}`, fieldName);
    }
    
    if (options.integer && !Number.isInteger(num)) {
      throw new ValidationError(`${fieldName} must be an integer`, fieldName);
    }
    
    return true;
  },

  // Validate enum
  enum: (value, fieldName, allowedValues) => {
    if (!allowedValues.includes(value)) {
      throw new ValidationError(
        `${fieldName} must be one of: ${allowedValues.join(', ')}`,
        fieldName
      );
    }
    return true;
  },

  // Validate date
  date: (value, fieldName, options = {}) => {
    const date = new Date(value);
    
    if (isNaN(date.getTime())) {
      throw new ValidationError(`${fieldName} is not a valid date`, fieldName);
    }
    
    if (options.min && date < new Date(options.min)) {
      throw new ValidationError(`${fieldName} must be after ${options.min}`, fieldName);
    }
    
    if (options.max && date > new Date(options.max)) {
      throw new ValidationError(`${fieldName} must be before ${options.max}`, fieldName);
    }
    
    return true;
  }
};

// Sanitization helpers
const sanitizers = {
  // Trim whitespace
  trim: (value) => {
    return typeof value === 'string' ? value.trim() : value;
  },

  // Convert to lowercase
  lowercase: (value) => {
    return typeof value === 'string' ? value.toLowerCase() : value;
  },

  // Convert to uppercase
  uppercase: (value) => {
    return typeof value === 'string' ? value.toUpperCase() : value;
  },

  // Remove HTML tags
  stripHtml: (value) => {
    return typeof value === 'string' ? value.replace(/<[^>]*>/g, '') : value;
  },

  // Escape HTML characters
  escapeHtml: (value) => {
    if (typeof value !== 'string') return value;
    
    const htmlEscapes = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    
    return value.replace(/[&<>"']/g, char => htmlEscapes[char]);
  },

  // Normalize whitespace
  normalizeWhitespace: (value) => {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value;
  },

  // Convert to number
  toNumber: (value) => {
    const num = Number(value);
    return isNaN(num) ? value : num;
  },

  // Convert to boolean
  toBoolean: (value) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const lower = value.toLowerCase();
      if (lower === 'true' || lower === '1' || lower === 'yes') return true;
      if (lower === 'false' || lower === '0' || lower === 'no') return false;
    }
    return !!value;
  },

  // Convert to array
  toArray: (value) => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string' && value.includes(',')) {
      return value.split(',').map(item => item.trim());
    }
    return value ? [value] : [];
  }
};

// Validation middleware factory
const validate = (schema) => {
  return (req, res, next) => {
    try {
      // Validate and sanitize each field
      for (const [field, rules] of Object.entries(schema)) {
        let value = req.body[field];
        
        // Apply sanitizers first
        if (rules.sanitize) {
          for (const sanitizer of rules.sanitize) {
            if (typeof sanitizer === 'string' && sanitizers[sanitizer]) {
              value = sanitizers[sanitizer](value);
            } else if (typeof sanitizer === 'function') {
              value = sanitizer(value);
            }
          }
          req.body[field] = value;
        }
        
        // Apply validators
        if (rules.validate) {
          for (const validator of rules.validate) {
            if (typeof validator === 'function') {
              validator(value, field);
            }
          }
        }
      }
      
      next();
    } catch (error) {
      next(error);
    }
  };
};

module.exports = {
  patterns,
  validators,
  sanitizers,
  validate
};