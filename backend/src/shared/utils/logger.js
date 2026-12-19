const env = require('../config/env');

const LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  silent: 4,
};

const COLORS = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
};

const LEVEL_COLORS = {
  debug: COLORS.dim,
  info: COLORS.green,
  warn: COLORS.yellow,
  error: COLORS.red,
};

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|authorization|cookie|connectionstring|databaseurl|apikey|api_key|otp/i;

/**
 * Recursively mask sensitive keys before logging objects.
 */
function redact(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(value.code ? { code: value.code } : {}),
      ...(value.stack ? { stack: value.stack } : {}),
    };
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, seen));
  }

  const sanitized = {};
  for (const [key, val] of Object.entries(value)) {
    sanitized[key] = SENSITIVE_KEY_PATTERN.test(key)
      ? '[REDACTED]'
      : redact(val, seen);
  }
  return sanitized;
}

function getActiveLevel() {
  if (env.logLevel && LEVELS[env.logLevel] !== undefined) {
    return LEVELS[env.logLevel];
  }
  if (env.nodeEnv === 'test') {
    return LEVELS.silent;
  }
  if (env.nodeEnv === 'production') {
    return LEVELS.info;
  }
  return LEVELS.debug;
}

function formatTime(date = new Date()) {
  return date.toTimeString().slice(0, 8);
}

function formatDevOutput(level, message, meta = {}, useColor = true) {
  const time = formatTime();
  const label = level.toUpperCase().padEnd(5);
  const reqTag = meta.requestId ? `[${meta.requestId}] ` : '';

  const prefix = useColor
    ? `${COLORS.dim}${time}${COLORS.reset} ${LEVEL_COLORS[level]}${label}${COLORS.reset} ${COLORS.cyan}${reqTag}${COLORS.reset}`
    : `${time} ${label} ${reqTag}`;

  const lines = [`${prefix}${message}`];
  const { requestId: _reqId, err, error, ...rest } = meta;
  const errorObj = err || error;

  const cleanRest = redact(rest);
  for (const [key, val] of Object.entries(cleanRest)) {
    if (val !== undefined) {
      const rendered = typeof val === 'object' ? JSON.stringify(val) : String(val);
      lines.push(`  ${key}: ${rendered}`);
    }
  }

  if (errorObj instanceof Error) {
    lines.push(`  ${errorObj.stack || errorObj.message}`);
  } else if (errorObj !== undefined) {
    lines.push(`  error: ${JSON.stringify(redact(errorObj))}`);
  }

  return lines.join('\n');
}

function writeLog(level, message, meta = {}) {
  if (LEVELS[level] < getActiveLevel()) {
    return;
  }

  const safeMeta = redact(meta);
  const useConsoleError = level === 'error' || level === 'warn';
  const sink = useConsoleError ? console.error : console.log;

  if (env.nodeEnv === 'production') {
    const payload = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...safeMeta,
    };
    sink(JSON.stringify(payload));
    return;
  }

  sink(formatDevOutput(level, message, meta, Boolean(process.stdout.isTTY)));
}

module.exports = {
  debug: (message, meta) => writeLog('debug', message, meta),
  info: (message, meta) => writeLog('info', message, meta),
  warn: (message, meta) => writeLog('warn', message, meta),
  error: (message, meta) => writeLog('error', message, meta),
  redact,
  formatDevOutput,
};
