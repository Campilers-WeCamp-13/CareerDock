
import { ApiError } from '../../../shared/api/client';
import { getAccessToken, getSessionGeneration, isLogoutPending } from '../utils/authSession';
import {
  createSettingsValues,
  validateSettings,
  SETTINGS_NO_CHANGES,
} from '../../settings/utils/settingsValidation';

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
        !['fullName', 'newPassword', 'confirmPassword'].includes(key) || typeof value !== 'string')) {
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
    user.id === current.id && user.username === current.username && user.createdAt === current.createdAt
  );

  // Mock credentials only exist in this module's memory. A restored snapshot
  // cannot be used to create credentials for an account that is no longer here.
  if (values.newPassword && (!storedUser || !credentials.has(current.username))) {
    throw new ApiError(400, 'MOCK_ACCOUNT_UNAVAILABLE');
  }

  const session = readMockSession();
  sessionStorage.setItem(MOCK_SESSION_KEY, JSON.stringify({ ...session, user: updated }));
  if (storedUser) storedUser.fullName = updated.fullName;
  if (values.newPassword) credentials.set(current.username, values.newPassword);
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
    return registerUser(body);
  }

  if (method === 'POST' && path === '/auth/login') {
    return loginUser(body);
  }

  if (method === 'POST' && path === '/auth/refresh') {
    return refreshSession();
  }

  if (method === 'POST' && path === '/auth/logout') {
    return logoutUser();
  }

  if (method === 'PATCH' && path === '/auth/me') {
    if (generation !== getSessionGeneration() || isLogoutPending()) {
      throw new ApiError(401, 'SESSION_CHANGED');
    }
    return updateAccount(body);
  }

  if (method === 'GET' && path === '/auth/me') {
    return getCurrentUser();
  }

  throw new ApiError(404, 'NOT_FOUND', {
    message: 'Mock endpoint not found.',
  });
}
