const env = require('../config/env');
const logger = require('../utils/logger');

const DEFAULT_ERROR_CODES = {
  400: 'VALIDATION_ERROR',
  401: 'AUTHENTICATION_REQUIRED',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
};

/**
 * Central Express error handler returning { code, message, errors? } JSON.
 */
module.exports = (err, req, res, _next) => {
  const status = err.status || err.statusCode || 500;
  const code = err.code || DEFAULT_ERROR_CODES[status] || 'INTERNAL_ERROR';
  const isProdServerError = status >= 500 && env.nodeEnv === 'production';
  const message = isProdServerError
    ? 'Internal server error'
    : err.message || 'Server error';

  const summary = `${req.method} ${req.originalUrl} -> ${status} (${code}) | ${err.message || 'Server error'}`;
  if (status >= 500) {
    logger.error(summary, { requestId: req.id, err });
  } else {
    logger.warn(summary, { requestId: req.id });
  }

  const body = { code, message };
  if (Array.isArray(err.errors)) {
    body.errors = err.errors;
  }

  res.status(status).json(body);
};
