
import { ApiError } from '../../../shared/api/client';

import {
  validateRegistration,
  normalizeRegistrationInput,
} from '../utils/registrationValidation';

import {
  validateLogin,
  normalizeLoginInput,
} from '../utils/loginValidation';

// Temporary mock database.
// Only use test credentials.
// All data is reset when the page reloads.
const users = [];
const credentials = new Map();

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

  // Mock-only credentials, never persisted to browser storage.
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

  return {
    message: 'Login successful.',
    accessToken: `mock-token-${crypto.randomUUID()}`,
    tokenType: 'Bearer',
    expiresIn: 900,
  };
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

  throw new ApiError(404, 'NOT_FOUND', {
    message: 'Mock endpoint not found.',
  });
}
