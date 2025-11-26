class ApplicationError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode,
      details: this.details,
      timestamp: this.timestamp
    };
  }
}

class ValidationError extends ApplicationError {
  constructor(message, details = null) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

class NotFoundError extends ApplicationError {
  constructor(resource, identifier) {
    const message = identifier 
      ? `${resource} with identifier '${identifier}' not found`
      : `${resource} not found`;
    super(message, 404, 'NOT_FOUND', { resource, identifier });
  }
}

class UnauthorizedError extends ApplicationError {
  constructor(message = 'Unauthorized access') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

class ForbiddenError extends ApplicationError {
  constructor(message = 'Access forbidden') {
    super(message, 403, 'FORBIDDEN');
  }
}

class ConflictError extends ApplicationError {
  constructor(message, details = null) {
    super(message, 409, 'CONFLICT', details);
  }
}

class RateLimitError extends ApplicationError {
  constructor(message = 'Too many requests', retryAfter = null) {
    super(message, 429, 'RATE_LIMIT_EXCEEDED', { retryAfter });
  }
}

class ExternalServiceError extends ApplicationError {
  constructor(service, originalError = null) {
    const message = `External service '${service}' error`;
    super(message, 502, 'EXTERNAL_SERVICE_ERROR', { 
      service, 
      originalError: originalError?.message 
    });
  }
}

class AIServiceError extends ExternalServiceError {
  constructor(operation, originalError = null) {
    super('AI Service', originalError);
    this.code = 'AI_SERVICE_ERROR';
    this.details = {
      ...this.details,
      operation
    };
  }
}

class DatabaseError extends ApplicationError {
  constructor(operation, originalError = null) {
    const message = `Database operation '${operation}' failed`;
    super(message, 500, 'DATABASE_ERROR', {
      operation,
      originalError: originalError?.message
    });
  }
}

// Export for CommonJS (Node.js)
module.exports = {
  ApplicationError,
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  RateLimitError,
  ExternalServiceError,
  AIServiceError,
  DatabaseError
};