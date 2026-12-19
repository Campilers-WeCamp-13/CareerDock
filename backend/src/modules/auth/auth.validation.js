const AppError = require('../../shared/utils/AppError');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_PATTERN = /^\d{6}$/;
const MAX_EMAIL_LENGTH = 254;

/**
 * Ensure request body is a plain object so null/array payloads trigger 400 instead of TypeError.
 */
function normalizeBody(body) {
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}

/**
 * Trim and lowercase an email input string.
 */
function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * Push a field error when email is missing, malformed, or exceeds RFC max length.
 */
function validateEmailField(email, errors) {
  if (!email) {
    errors.push({ field: 'email', message: 'Email is required' });
    return;
  }
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    errors.push({ field: 'email', message: 'Please enter a valid email address' });
  }
}

/**
 * Validate and normalize POST /api/auth/register payload.
 */
function validateRegisterBody(body) {
  const payload = normalizeBody(body);
  const errors = [];
  const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
  const email = normalizeEmail(payload.email);
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (fullName.length < 2 || fullName.length > 100) {
    errors.push({
      field: 'fullName',
      message: 'Full name must be between 2 and 100 characters',
    });
  }

  validateEmailField(email, errors);

  if (password.length < 8 || password.length > 72) {
    errors.push({
      field: 'password',
      message: 'Password must be between 8 and 72 characters',
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return { fullName, email, password };
}

/**
 * Validate and normalize POST /api/auth/verify-email payload.
 */
function validateVerifyEmailBody(body) {
  const payload = normalizeBody(body);
  const errors = [];
  const email = normalizeEmail(payload.email);
  const code = typeof payload.code === 'string' ? payload.code.trim() : '';

  validateEmailField(email, errors);

  if (!OTP_PATTERN.test(code)) {
    errors.push({
      field: 'code',
      message: 'Verification code must be a 6-digit number',
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return { email, code };
}

/**
 * Validate and normalize POST /api/auth/resend-verification payload.
 */
function validateResendVerificationBody(body) {
  const payload = normalizeBody(body);
  const errors = [];
  const email = normalizeEmail(payload.email);

  validateEmailField(email, errors);

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return { email };
}

/**
 * Validate and normalize POST /api/auth/forgot-password payload.
 */
function validateForgotPasswordBody(body) {
  const payload = normalizeBody(body);
  const errors = [];
  const email = normalizeEmail(payload.email);

  validateEmailField(email, errors);

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return { email };
}

/**
 * Validate and normalize POST /api/auth/forgot-password/verify-otp payload.
 */
function validateVerifyResetOtpBody(body) {
  return validateVerifyEmailBody(body);
}

/**
 * Validate POST /api/auth/forgot-password/reset payload.
 */
function validateResetPasswordBody(body) {
  const payload = normalizeBody(body);
  const errors = [];
  const resetToken =
    typeof payload.resetToken === 'string' ? payload.resetToken.trim() : '';
  const newPassword = typeof payload.newPassword === 'string' ? payload.newPassword : '';
  const confirmPassword =
    typeof payload.confirmPassword === 'string' ? payload.confirmPassword : '';

  if (!resetToken) {
    errors.push({ field: 'resetToken', message: 'Reset token is required' });
  }

  if (newPassword.length < 8 || newPassword.length > 72) {
    errors.push({
      field: 'newPassword',
      message: 'Password must be between 8 and 72 characters',
    });
  }

  if (!confirmPassword) {
    errors.push({
      field: 'confirmPassword',
      message: 'Please confirm your new password',
    });
  } else if (confirmPassword !== newPassword) {
    errors.push({
      field: 'confirmPassword',
      message: 'Passwords do not match',
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return { resetToken, newPassword, confirmPassword };
}

/**
 * Validate POST /api/auth/login payload.
 */
function validateLoginBody(body) {
  const payload = normalizeBody(body);
  const errors = [];
  const email = normalizeEmail(payload.email);
  const password = typeof payload.password === 'string' ? payload.password : '';

  validateEmailField(email, errors);

  if (!password) {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return { email, password };
}

module.exports = {
  validateRegisterBody,
  validateVerifyEmailBody,
  validateResendVerificationBody,
  validateForgotPasswordBody,
  validateVerifyResetOtpBody,
  validateResetPasswordBody,
  validateLoginBody,
};
