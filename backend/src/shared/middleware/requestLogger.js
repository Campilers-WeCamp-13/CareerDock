const crypto = require('crypto');
const logger = require('../utils/logger');

/**
 * Attach a short request ID and log method, path, status, and duration on finish.
 */
module.exports = (req, res, next) => {
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' && incomingId.trim()
      ? incomingId.trim().slice(0, 32)
      : crypto.randomUUID().slice(0, 8);

  req.id = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const roundedMs = Math.round(durationMs);
    const status = res.statusCode;
    const summary = `${req.method} ${req.originalUrl} -> ${status} (${roundedMs}ms)`;

    if (status >= 500) {
      logger.error(summary, { requestId });
    } else if (status >= 400) {
      logger.warn(summary, { requestId });
    } else if (req.originalUrl === '/api/health') {
      logger.debug(summary, { requestId });
    } else {
      logger.info(summary, { requestId });
    }
  });

  next();
};
