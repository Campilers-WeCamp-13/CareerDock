
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import {
  saveSession,
  clearSession,
} from '../utils/authSession';

import {
  mockAuthRequest,
  clearMockSession,
} from '../services/mockAuthServer';

const MOCK_KEY = 'careerdock.mock.auth.session';

let counter = 0;

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

async function signIn() {
  const username = `session_user_${++counter}`;
  const password = 'TestPassword123';

  const user = await mockAuthRequest(
    'POST',
    '/auth/register',
    {
      fullName: 'Test User',
      username,
      password,
    }
  );

  const response = await mockAuthRequest(
    'POST',
    '/auth/login',
    { username, password }
  );

  saveSession(response);

  return { user, response };
}

describe('Mock Authentication Session', () => {
  it('returns the authenticated user', async () => {
    const { user } = await signIn();

    const result = await mockAuthRequest(
      'GET',
      '/auth/me'
    );

    expect(result).toEqual(user);
  });

  it('rejects requests without a session', async () => {
    await expect(
      mockAuthRequest('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    });
  });

  it('rejects an invalid access token', async () => {
    await signIn();

    saveSession({
      accessToken: 'invalid-token',
      tokenType: 'Bearer',
      expiresIn: 900,
    });

    await expect(
      mockAuthRequest('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_TOKEN',
    });
  });

  it('rejects an expired mock session', async () => {
    await signIn();

    const session = JSON.parse(
      sessionStorage.getItem(MOCK_KEY)
    );

    session.expiresAt = Date.now() - 1000;

    sessionStorage.setItem(
      MOCK_KEY,
      JSON.stringify(session)
    );

    await expect(
      mockAuthRequest('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'TOKEN_EXPIRED',
    });
  });

  it('rejects access after client logout', async () => {
    await signIn();

    clearSession();
    clearMockSession();

    await expect(
      mockAuthRequest('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    });
  });

  it('does not persist passwords', async () => {
    await signIn();

    const session = JSON.parse(
      sessionStorage.getItem(MOCK_KEY)
    );

    expect(session.user).not.toHaveProperty('password');
    expect(session.user).not.toHaveProperty('passwordHash');
    expect(session).not.toHaveProperty('password');
  });

  it('clears the mock session', async () => {
    await signIn();

    clearMockSession();

    expect(sessionStorage.getItem(MOCK_KEY)).toBeNull();
  });
});
