
import { ApiError } from '../../../shared/api/client';
import { createSettingsValues, validateSettings, SETTINGS_NO_CHANGES } from '../../settings/utils/settingsValidation';
import { getAccessToken, getSessionGeneration, isLogoutPending } from '../utils/authSession';
import {
  normalizeEmail, normalizeEmailRegistration, validateEmail,
  validateEmailRegistration, validateVerificationCode,
  normalizeEmailLogin, validateEmailLogin, validateResetPassword,
} from '../utils/emailAuthValidation';

import {
  validateRegistration,
  normalizeRegistrationInput,
} from '../utils/registrationValidation';

import {
  validateLogin,
  normalizeLoginInput,
} from '../utils/loginValidation';

// Mock-only database.
// Never use real credentials.
const users = [];
const credentials = new Map();
const pendingRegistrations = new Map();
const passwordResets = new Map();
const resetSequences = new Map();
const RESET_SESSION_LIFETIME = 600;
const OTP_LIFETIME = 900;
const OTP_COOLDOWN = 60;
const OTP_MAX_ATTEMPTS = 5;
const loginFailures = new Map();
const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const MOCK_SESSION_KEY = 'careerdock.mock.auth.session';

const TOKEN_LIFETIME = 900;
const REFRESH_LIFETIME = 7 * 24 * 60 * 60;

let nextId = 1;

function checkValidation(errors) {
  if (Object.keys(errors).length > 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', {
      errors: Object.entries(errors).map(
        ([field, message]) => ({ field, message })
      ),
    });
  }
}

function registerUser(body) {
  checkValidation(validateRegistration(body));

  const values = normalizeRegistrationInput(body);

  const exists = users.some(
    user => user.username === values.username
  );

  if (exists) {
    throw new ApiError(409, 'USERNAME_TAKEN', {
      message: 'This username is already taken.',
    });
  }

  const user = {
    id: nextId++,
    fullName: values.fullName,
    username: values.username,
    createdAt: new Date().toISOString(),
  };

  users.push(user);

  credentials.set(
    user.username,
    values.password
  );

  return { ...user };
}

// Mock-only deterministic codes, never displayed by the UI or logged.
// First request is 123456, subsequent resends increment the code.
// Production OTP generation, delivery and verification belong to the backend.
function sendMockRegistrationCode(values) {
  const previous = pendingRegistrations.get(values.email);
  const now = Date.now();
  if (previous && now < previous.resendAt) {
    throw new ApiError(429, 'TOO_MANY_REQUESTS');
  }
  const sequence = (previous?.sequence ?? -1) + 1;
  pendingRegistrations.set(values.email, {
    values,
    sequence,
    code: String((123456 + sequence) % 1000000).padStart(6, '0'),
    expiresAt: now + OTP_LIFETIME * 1000,
    resendAt: now + OTP_COOLDOWN * 1000,
    attempts: 0,
  });
  return {
    message: 'Verification code sent to your email',
    email: values.email,
    expiresIn: OTP_LIFETIME,
    resendAfter: OTP_COOLDOWN,
  };
}

function registerEmail(body) {
  checkValidation(validateEmailRegistration(body));
  const values = normalizeEmailRegistration(body);
  if (users.some(user => user.email === values.email)) {
    throw new ApiError(409, 'EMAIL_TAKEN');
  }
  return sendMockRegistrationCode(values);
}

function resendEmail(body) {
  const email = normalizeEmail(body.email);
  const error = validateEmail(email);
  if (error) checkValidation({ email: error });
  const pending = pendingRegistrations.get(email);
  if (!pending) throw new ApiError(404, 'NOT_FOUND');
  return sendMockRegistrationCode(pending.values);
}

function verifyRegistration(body) {
  const email = normalizeEmail(body.email);
  const errors = {};
  const emailError = validateEmail(email);
  const codeError = validateVerificationCode(body.code);
  if (emailError) errors.email = emailError;
  if (codeError) errors.code = codeError;
  checkValidation(errors);
  const pending = pendingRegistrations.get(email);
  if (!pending) throw new ApiError(400, 'INVALID_VERIFICATION_CODE');
  if (Date.now() >= pending.expiresAt) throw new ApiError(400, 'VERIFICATION_EXPIRED');
  if (pending.attempts >= OTP_MAX_ATTEMPTS) throw new ApiError(400, 'VERIFICATION_MAX_ATTEMPTS');
  if (pending.code !== body.code) {
    pending.attempts += 1;
    throw new ApiError(400, pending.attempts >= OTP_MAX_ATTEMPTS
      ? 'VERIFICATION_MAX_ATTEMPTS' : 'INVALID_VERIFICATION_CODE');
  }
  if (users.some(user => user.email === email)) throw new ApiError(409, 'EMAIL_TAKEN');
  const user = {
    id: nextId++,
    fullName: pending.values.fullName,
    email,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  credentials.set(email, pending.values.password);
  pendingRegistrations.delete(email);
  return { ...user };
}

// Mock-only recovery simulation, separate from registration codes.
function sendResetCode(body) {
  const email = normalizeEmail(body.email);
  const error = validateEmail(email);
  if (error) checkValidation({ email: error });
  if (!users.some(user => user.email === email)) throw new ApiError(404, 'USER_NOT_FOUND');
  const now = Date.now();
  const previous = passwordResets.get(email);
  if (previous && now < previous.resendAt) throw new ApiError(429, 'TOO_MANY_REQUESTS');
  const sequence = (resetSequences.get(email) ?? -1) + 1;
  resetSequences.set(email, sequence);
  passwordResets.set(email, {
    code: String((234567 + sequence) % 1000000).padStart(6, '0'),
    expiresAt: now + OTP_LIFETIME * 1000,
    resendAt: now + OTP_COOLDOWN * 1000,
    attempts: 0,
    resetToken: null,
  });
  return { message: 'Password reset code sent to your email', email, expiresIn: OTP_LIFETIME, resendAfter: OTP_COOLDOWN };
}

function verifyResetCode(body) {
  const email = normalizeEmail(body.email);
  const errors = {};
  const emailError = validateEmail(email);
  const codeError = validateVerificationCode(body.code);
  if (emailError) errors.email = emailError;
  if (codeError) errors.code = codeError;
  checkValidation(errors);
  const record = passwordResets.get(email);
  if (!record || record.resetToken) throw new ApiError(400, 'INVALID_VERIFICATION_CODE');
  if (Date.now() >= record.expiresAt) throw new ApiError(400, 'VERIFICATION_EXPIRED');
  if (record.attempts >= OTP_MAX_ATTEMPTS) throw new ApiError(400, 'VERIFICATION_MAX_ATTEMPTS');
  if (body.code !== record.code) {
    record.attempts++;
    throw new ApiError(400, record.attempts >= OTP_MAX_ATTEMPTS
      ? 'VERIFICATION_MAX_ATTEMPTS' : 'INVALID_VERIFICATION_CODE');
  }
  record.resetToken = crypto.randomUUID();
  record.expiresAt = Date.now() + RESET_SESSION_LIFETIME * 1000;
  return { message: 'Verification code confirmed', resetToken: record.resetToken, expiresIn: RESET_SESSION_LIFETIME };
}

function applyPasswordReset(body) {
  const errors = validateResetPassword({
    newPassword: body.newPassword ?? '', confirmPassword: body.confirmPassword ?? '',
  });
  if (typeof body.resetToken !== 'string' || !body.resetToken.trim()) errors.resetToken = 'Reset token is required.';
  checkValidation(errors);
  const entry = [...passwordResets.entries()].find(([, record]) => record.resetToken === body.resetToken);
  if (!entry) throw new ApiError(400, 'INVALID_RESET_TOKEN');
  const [email, record] = entry;
  if (Date.now() >= record.expiresAt) {
    passwordResets.delete(email);
    throw new ApiError(400, 'RESET_TOKEN_EXPIRED');
  }
  passwordResets.delete(email);
  credentials.set(email, body.newPassword);
  // The mock has one browser session; never clear another user's session.
  if (readMockSession()?.user?.email === email) clearMockSession();
  return { message: 'Password reset successfully. Please sign in.' };
}

function issueSession(user, message) {
  const accessToken =
    `mock-token-${crypto.randomUUID()}`;

  const now = Date.now();

  const mockSession = {
    accessToken,
    expiresAt: now + TOKEN_LIFETIME * 1000,
    refreshExpiresAt:
      now + REFRESH_LIFETIME * 1000,
    user: { ...user },
  };

  sessionStorage.setItem(
    MOCK_SESSION_KEY,
    JSON.stringify(mockSession)
  );

  return {
    message,
    accessToken,
    tokenType: 'Bearer',
    expiresIn: TOKEN_LIFETIME,
  };
}

// Simulates the agreed contract in mock mode. The API must be authoritative
// in real mode; client-side counters cannot enforce production rate limits.
function loginEmail(body) {
  checkValidation(validateEmailLogin(body));
  const { email, password } = normalizeEmailLogin(body);
  const now = Date.now();
  let failures = loginFailures.get(email);
  if (failures && now >= failures.expiresAt) {
    loginFailures.delete(email);
    failures = undefined;
  }
  if (failures?.count >= LOGIN_MAX_FAILURES) {
    throw new ApiError(429, 'TOO_MANY_REQUESTS', {
      message: 'Too many failed attempts. Please try again later.',
    });
  }

  const user = users.find(item => item.email === email);
  if (!user || credentials.get(email) !== password) {
    loginFailures.set(email, {
      count: (failures?.count ?? 0) + 1,
      expiresAt: failures?.expiresAt ?? now + LOGIN_WINDOW_MS,
    });
    throw new ApiError(401, 'INVALID_CREDENTIALS', {
      message: 'Invalid email or password',
    });
  }

  loginFailures.delete(email);
  return issueSession(user, 'Login successful');
}

function loginUser(body) {
  checkValidation(validateLogin(body));

  const values = normalizeLoginInput(body);

  const user = users.find(
    item => item.username === values.username
  );

  if (
    !user ||
    credentials.get(values.username) !== values.password
  ) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', {
      message: 'Invalid username or password.',
    });
  }

  return issueSession(
    user,
    'Login successful'
  );
}

export function clearMockSession() {
  sessionStorage.removeItem(MOCK_SESSION_KEY);
}

function readMockSession() {
  try {
    return JSON.parse(
      sessionStorage.getItem(MOCK_SESSION_KEY)
    );
  } catch {
    clearMockSession();
    return null;
  }
}

function refreshSession() {
  const session = readMockSession();

  if (!session) {
    throw new ApiError(
      401,
      'AUTHENTICATION_REQUIRED',
      {
        message: 'Authentication required',
      }
    );
  }

  if (
    !session.user ||
    !Number.isFinite(session.refreshExpiresAt)
  ) {
    clearMockSession();

    throw new ApiError(401, 'INVALID_TOKEN', {
      message: 'Invalid refresh session',
    });
  }

  if (session.refreshExpiresAt <= Date.now()) {
    clearMockSession();

    throw new ApiError(401, 'TOKEN_EXPIRED', {
      message:
        'Your session has expired. Please log in again',
    });
  }

  return issueSession(
    session.user,
    'Token refreshed'
  );
}

function logoutUser() {
  clearMockSession();

  return {
    message: 'Logout successful',
  };
}

function getCurrentUser() {
  const token = getAccessToken();

  if (!token) {
    throw new ApiError(
      401,
      'AUTHENTICATION_REQUIRED',
      {
        message: 'Authentication required.',
      }
    );
  }

  const session = readMockSession();

  if (
    !session ||
    session.accessToken !== token ||
    !session.user ||
    !Number.isFinite(session.expiresAt)
  ) {
    throw new ApiError(401, 'INVALID_TOKEN', {
      message: 'Invalid access token.',
    });
  }

  if (session.expiresAt <= Date.now()) {
    throw new ApiError(401, 'TOKEN_EXPIRED', {
      message: 'Access token has expired.',
    });
  }

  return { ...session.user };
}

// Mock AccountUpdate: validate the complete patch before changing either field.
function updateAccount(body) {
  const current = getCurrentUser();
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.entries(body).some(([key, value]) =>
        !['fullName', 'currentPassword', 'newPassword', 'confirmPassword'].includes(key) || typeof value !== 'string')) {
    throw new ApiError(400, 'VALIDATION_ERROR');
  }

  const values = { ...createSettingsValues(current), ...body };
  const errors = validateSettings(values, current);
  if (errors.form) {
    throw new ApiError(400, 'NO_CHANGES', { message: SETTINGS_NO_CHANGES });
  }
  checkValidation(errors);

  const updated = { ...current, fullName: values.fullName.trim() };
  const storedUser = users.find(user =>
    user.id === current.id && user.email === current.email && user.username === current.username && user.createdAt === current.createdAt
  );

  // Mock credentials only exist in this module's memory. A restored snapshot
  // cannot be used to create credentials for an account that is no longer here.
  if (values.newPassword && (!storedUser || !credentials.has(current.email ?? current.username))) {
    throw new ApiError(400, 'MOCK_ACCOUNT_UNAVAILABLE');
  }

  if (values.newPassword && credentials.get(current.email ?? current.username) !== values.currentPassword) {
    checkValidation({ currentPassword: 'Current password is incorrect' });
  }

  const session = readMockSession();
  sessionStorage.setItem(MOCK_SESSION_KEY, JSON.stringify({ ...session, user: updated }));
  if (storedUser) storedUser.fullName = updated.fullName;
  if (values.newPassword) credentials.set(current.email ?? current.username, values.newPassword);
  return updated;
}

export async function mockAuthRequest(
  method,
  path,
  body = {}
) {
  const generation = getSessionGeneration();
  await new Promise(
    resolve => setTimeout(resolve, 500)
  );

  if (method === 'POST' && path === '/auth/register') {
    return Object.hasOwn(body, 'email') ? registerEmail(body) : registerUser(body);
  }

  if (method === 'POST' && path === '/auth/verify-email') {
    return verifyRegistration(body);
  }

  if (method === 'POST' && path === '/auth/resend-verification') {
    return resendEmail(body);
  }

  if (method === 'POST' && path === '/auth/forgot-password') return sendResetCode(body);
  if (method === 'POST' && path === '/auth/forgot-password/verify-otp') return verifyResetCode(body);
  if (method === 'POST' && path === '/auth/forgot-password/reset') return applyPasswordReset(body);

  if (method === 'POST' && path === '/auth/login') {
    return Object.hasOwn(body, 'email') ? loginEmail(body) : loginUser(body);
  }

  if (method === 'POST' && path === '/auth/refresh') {
    return refreshSession();
  }

  if (method === 'POST' && path === '/auth/logout') {
    return logoutUser();
  }

  if (method === 'PATCH' && path === '/auth/me') {
    if (generation !== getSessionGeneration() || isLogoutPending()) throw new ApiError(401, 'SESSION_CHANGED');
    return updateAccount(body);
  }

  if (method === 'GET' && path === '/auth/me') {
    return getCurrentUser();
  }

  throw new ApiError(404, 'NOT_FOUND', {
    message: 'Mock endpoint not found.',
  });
}
