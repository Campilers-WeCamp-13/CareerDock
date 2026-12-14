const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('./AppError');

const ACCESS_TOKEN_EXPIRES_IN_SECONDS = 900;
const JWT_ALGORITHM = 'HS256';

function getJwtSecret() {
  if (!env.jwtSecret) {
    throw new AppError(500, 'INTERNAL_ERROR', 'JWT_SECRET is not configured');
  }
  return env.jwtSecret;
}

/**
 * Sign a 15-minute access token carrying the user's id in `sub`.
 */
function signAccessToken(userId) {
  return jwt.sign({ sub: userId }, getJwtSecret(), {
    algorithm: JWT_ALGORITHM,
    expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
  });
}

/**
 * Verify a Bearer access token and return the numeric user id from `sub`.
 */
function verifyAccessToken(token) {
  const secret = getJwtSecret();

  let payload;
  try {
    payload = jwt.verify(token, secret, { algorithms: [JWT_ALGORITHM] });
  } catch (err) {
    if (err && err.name === 'TokenExpiredError') {
      throw new AppError(
        401,
        'TOKEN_EXPIRED',
        'Your session has expired. Please log in again'
      );
    }
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid access token');
  }

  const rawSub = payload && typeof payload === 'object' ? payload.sub : undefined;
  const isValidSub =
    typeof rawSub === 'number'
      ? Number.isInteger(rawSub) && rawSub > 0
      : typeof rawSub === 'string' && /^[1-9]\d*$/.test(rawSub);

  if (!isValidSub) {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid access token');
  }

  return Number(rawSub);
}

module.exports = {
  ACCESS_TOKEN_EXPIRES_IN_SECONDS,
  signAccessToken,
  verifyAccessToken,
};
