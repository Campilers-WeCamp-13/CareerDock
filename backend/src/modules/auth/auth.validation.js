const AppError = require('../../shared/utils/AppError');

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

/**
 * Ensure request body is a plain object so null/array payloads trigger 400 instead of TypeError.
 */
function normalizeBody(body) {
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}

/**
 * Validate and normalize POST /api/auth/register payload.
 */
function validateRegisterBody(body) {
  const payload = normalizeBody(body);
  const errors = [];
  const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
  const username =
    typeof payload.username === 'string' ? payload.username.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (fullName.length < 2 || fullName.length > 100) {
    errors.push({
      field: 'fullName',
      message: 'Full name must be between 2 and 100 characters',
    });
  }

  if (!USERNAME_PATTERN.test(username)) {
    errors.push({
      field: 'username',
      message: 'Username must be 3-30 characters using letters, digits, or _',
    });
  }

  if (password.length < 8 || password.length > 72) {
    errors.push({
      field: 'password',
      message: 'Password must be between 8 and 72 characters',
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return { fullName, username, password };
}

/**
 * Validate POST /api/auth/login payload.
 */
function validateLoginBody(body) {
  const payload = normalizeBody(body);
  const errors = [];
  const username =
    typeof payload.username === 'string' ? payload.username.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (!username) {
    errors.push({ field: 'username', message: 'Username is required' });
  }
  if (!password) {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return { username, password };
}

module.exports = {
  validateRegisterBody,
  validateLoginBody,
};
