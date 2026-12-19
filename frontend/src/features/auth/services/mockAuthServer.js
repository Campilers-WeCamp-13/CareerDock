
import { ApiError } from '../../../shared/api/client';
import { getAccessToken } from '../utils/authSession';
import { validateForgotPassword, normalizeForgotPasswordInput } from '../utils/forgotPasswordValidation';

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

// Demo credentials exist only in this module's memory; never call a network API.
function resetDemoAccount(body) {
  if (!import.meta.env.DEV || import.meta.env.VITE_USE_MOCK !== 'true') {
    throw new ApiError(403, 'RECOVERY_UNAVAILABLE');
  }
  checkValidation(validateForgotPassword(body));
  const { username, newPassword } = normalizeForgotPasswordInput(body);
  if (!credentials.has(username)) {
    throw new ApiError(404, 'USER_NOT_FOUND');
  }
  credentials.set(username, newPassword);
  if (readMockSession()?.user?.username === username) clearMockSession();
  return { message: 'Password reset successfully. Please sign in.' };
}

export async function mockAuthRequest(
  method,
  path,
  body = {}
) {
  await new Promise(
    resolve => setTimeout(resolve, 500)
  );

  if (method === 'POST' && path === '/auth/register') {
    return registerUser(body);
  }

  if (method === 'POST' && path === '/auth/forgot-password') {
    return resetDemoAccount(body);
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

  if (method === 'GET' && path === '/auth/me') {
    return getCurrentUser();
  }

  throw new ApiError(404, 'NOT_FOUND', {
    message: 'Mock endpoint not found.',
  });
}
