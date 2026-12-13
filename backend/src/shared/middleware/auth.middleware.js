const AppError = require('../utils/AppError');

/**
 * Extract Bearer token from Authorization header and verify session.
 * TODO(auth): Verify JWT signature/expiry with jsonwebtoken and attach { id } to req.user.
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

  return next(
    new AppError(501, 'NOT_IMPLEMENTED', 'JWT verification is not implemented yet')
  );
};
