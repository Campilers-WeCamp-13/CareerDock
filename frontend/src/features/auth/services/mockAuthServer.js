
import { ApiError } from '../../../shared/api/client';
import { getAccessToken } from '../utils/authSession';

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

  // Credentials remain in memory only.
  credentials.set(user.username, values.password);

  return { ...user };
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

  const accessToken = `mock-token-${crypto.randomUUID()}`;

  const mockSession = {
    accessToken,
    expiresAt: Date.now() + TOKEN_LIFETIME * 1000,
    user: { ...user },
  };

  sessionStorage.setItem(
    MOCK_SESSION_KEY,
    JSON.stringify(mockSession)
  );

  return {
    message: 'Login successful.',
    accessToken,
    tokenType: 'Bearer',
    expiresIn: TOKEN_LIFETIME,
  };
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

function getCurrentUser() {
  const token = getAccessToken();

  if (!token) {
    throw new ApiError(401, 'AUTHENTICATION_REQUIRED', {
      message: 'Authentication required.',
    });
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
    clearMockSession();

    throw new ApiError(401, 'TOKEN_EXPIRED', {
      message: 'Access token has expired.',
    });
  }

  return { ...session.user };
}

export async function mockAuthRequest(
  method,
  path,
  body = {}
) {
  await new Promise(resolve => setTimeout(resolve, 500));

  if (method === 'POST' && path === '/auth/register') {
    return registerUser(body);
  }

  if (method === 'POST' && path === '/auth/login') {
    return loginUser(body);
  }

  if (method === 'GET' && path === '/auth/me') {
    return getCurrentUser();
  }

  throw new ApiError(404, 'NOT_FOUND', {
    message: 'Mock endpoint not found.',
  });
}
