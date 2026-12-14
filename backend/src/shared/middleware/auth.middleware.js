const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/jwt');

/**
 * Extract Bearer token from Authorization header and verify JWT session.
 */
module.exports = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new AppError(401, 'AUTHENTICATION_REQUIRED', 'Authentication required'));
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return next(new AppError(401, 'INVALID_TOKEN', 'Invalid access token'));
  }

  try {
    const userId = verifyAccessToken(token);
    req.user = { id: userId };
    return next();
  } catch (err) {
    return next(err);
  }
};
