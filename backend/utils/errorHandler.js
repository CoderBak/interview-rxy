const config = require('../config');
const {
  ApplicationError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  DatabaseError
} = require('../../shared/errorTypes');

// Legacy aliases for backward compatibility
class AppError extends ApplicationError {}
class AuthenticationError extends UnauthorizedError {}
class AuthorizationError extends ForbiddenError {}

// Async error handler wrapper
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// MongoDB error handler
const handleMongoError = (error) => {
  if (error.code === 11000) {
    // Duplicate key error
    const field = Object.keys(error.keyPattern)[0];
    return new ConflictError(`${field} already exists`, { field, value: error.keyValue[field] });
  }
  
  if (error.name === 'ValidationError') {
    // Mongoose validation error
    const details = Object.keys(error.errors).map(field => ({
      field,
      message: error.errors[field].message,
      value: error.errors[field].value
    }));
    const message = details.map(d => d.message).join(', ');
    return new ValidationError(message, details);
  }
  
  if (error.name === 'CastError') {
    // Invalid ObjectId
    return new ValidationError('Invalid ID format', {
      field: error.path,
      value: error.value,
      kind: error.kind
    });
  }
  
  return new DatabaseError('Database operation failed', error);
};

// Global error handler middleware
const errorHandler = (err, req, res, next) => {
  let error = err;

  // Log error with context
  const errorContext = {
    timestamp: new Date().toISOString(),
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    userAgent: req.get('user-agent')
  };

  if (config.isDevelopment) {
    console.error('Error Details:', { ...errorContext, error: err });
  } else {
    console.error('Error:', err.message, errorContext);
  }

  // Handle MongoDB errors
  if (err.name === 'MongoError' || err.name === 'ValidationError' || err.name === 'CastError') {
    error = handleMongoError(err);
  }

  // Ensure error is an ApplicationError instance
  if (!(error instanceof ApplicationError)) {
    error = new ApplicationError(
      config.isDevelopment ? err.message : 'Internal Server Error',
      err.statusCode || err.status || 500,
      err.code || 'UNKNOWN_ERROR'
    );
  }

  // Build error response
  const errorResponse = {
    success: false,
    error: {
      message: error.message,
      code: error.code,
      timestamp: error.timestamp
    }
  };

  // Add additional info based on environment
  if (config.isDevelopment) {
    errorResponse.error.stack = err.stack;
    errorResponse.error.details = error.details;
  } else if (error.details && error.statusCode < 500) {
    // Include details for client errors in production
    errorResponse.error.details = error.details;
  }

  // Add request ID if available
  if (req.id || req.requestId) {
    errorResponse.error.requestId = req.id || req.requestId;
  }

  // Send error response
  res.status(error.statusCode).json(errorResponse);
};

// Not found handler
const notFoundHandler = (req, res, next) => {
  const error = new NotFoundError('Route', req.originalUrl);
  next(error);
};

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  asyncHandler,
  errorHandler,
  notFoundHandler,
  handleMongoError
};