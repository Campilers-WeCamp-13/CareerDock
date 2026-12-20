const env = require('../../shared/config/env');
const authValidation = require('./auth.validation');
const authService = require('./auth.service');

const REFRESH_TOKEN_COOKIE_NAME = 'refreshToken';

/**
 * Build HttpOnly cookie options for the refresh token scoped to /api/auth.
 */
function getRefreshCookieOptions(maxAge) {
  const options = {
    httpOnly: true,
    secure: env.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api/auth',
  };
  if (typeof maxAge === 'number') {
    options.maxAge = maxAge;
  }
  return options;
}

/**
 * Extract a cookie value from req.cookies or the raw Cookie request header.
 */
function getCookieValue(req, name) {
  if (req.cookies && typeof req.cookies[name] === 'string') {
    return req.cookies[name];
  }

  const header = req.headers && req.headers.cookie;
  if (!header || typeof header !== 'string') {
    return '';
  }

  const prefix = `${name}=`;
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const rawValue = trimmed.slice(prefix.length);
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }

  return '';
}

async function register(req, res) {
  const input = authValidation.validateRegisterBody(req.body);
  const result = await authService.register(input);
  res.status(202).json(result);
}

async function verifyEmail(req, res) {
  const input = authValidation.validateVerifyEmailBody(req.body);
  const user = await authService.verifyEmail(input);
  res.status(201).json(user);
}

async function resendVerification(req, res) {
  const input = authValidation.validateResendVerificationBody(req.body);
  const result = await authService.resendVerification(input);
  res.status(200).json(result);
}

async function forgotPassword(req, res) {
  const input = authValidation.validateForgotPasswordBody(req.body);
  const result = await authService.requestPasswordReset(input);
  res.status(200).json(result);
}

async function verifyResetOtp(req, res) {
  const input = authValidation.validateVerifyResetOtpBody(req.body);
  const result = await authService.verifyPasswordResetOtp(input);
  res.status(200).json(result);
}

async function resetPassword(req, res) {
  const input = authValidation.validateResetPasswordBody(req.body);
  const result = await authService.resetPassword(input);
  res.status(200).json(result);
}

async function login(req, res) {
  const input = authValidation.validateLoginBody(req.body);
  const result = await authService.login(input);
  res.cookie(
    REFRESH_TOKEN_COOKIE_NAME,
    result.refreshToken,
    getRefreshCookieOptions(result.refreshTokenMaxAgeMs)
  );
  res.status(200).json(result.body);
}

async function refresh(req, res) {
  const rawRefreshToken = getCookieValue(req, REFRESH_TOKEN_COOKIE_NAME);

  try {
    const result = await authService.refreshSession(rawRefreshToken);
    res.cookie(
      REFRESH_TOKEN_COOKIE_NAME,
      result.refreshToken,
      getRefreshCookieOptions(result.refreshTokenMaxAgeMs)
    );
    res.status(200).json(result.body);
  } catch (err) {
    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, getRefreshCookieOptions());
    throw err;
  }
}

async function logout(req, res) {
  const rawRefreshToken = getCookieValue(req, REFRESH_TOKEN_COOKIE_NAME);
  await authService.logout(rawRefreshToken);
  res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, getRefreshCookieOptions());
  res.status(200).json({ message: 'Logout successful' });
}

async function me(req, res) {
  const user = await authService.getCurrentUser(req.user.id);
  res.status(200).json(user);
}

async function updateMe(req, res) {
  const input = authValidation.validateUpdateMeBody(req.body);
  const user = await authService.updateCurrentUser(req.user.id, input);
  res.status(200).json(user);
}

module.exports = {
  register,
  verifyEmail,
  resendVerification,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  login,
  refresh,
  logout,
  me,
  updateMe,
};
