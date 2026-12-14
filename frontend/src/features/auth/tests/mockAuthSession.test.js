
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
  getSession,
  clearSession,
  setLogoutPending,
} from '../utils/authSession';

import {
  mockAuthRequest,
  clearMockSession,
} from '../services/mockAuthServer';

const MOCK_KEY = 'careerdock.mock.auth.session';

let counter = 0;

beforeEach(() => {
  sessionStorage.clear();
  setLogoutPending(false);
});

afterEach(() => {
  clearSession();
  clearMockSession();
  setLogoutPending(false);

  sessionStorage.clear();

  vi.restoreAllMocks();
  vi.useRealTimers();
});

function readMockSession() {
  return JSON.parse(
    sessionStorage.getItem(MOCK_KEY)
  );
}

function updateMockSession(values) {
  const session = readMockSession();

  sessionStorage.setItem(
    MOCK_KEY,
    JSON.stringify({
      ...session,
      ...values,
    })
  );
}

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
  // MS-01
  it('returns the authenticated user', async () => {
    const { user } = await signIn();

    const result = await mockAuthRequest(
      'GET',
      '/auth/me'
    );

    expect(result).toEqual(user);
  });

  // MS-02
  it('rejects requests without a session', async () => {
    await expect(
      mockAuthRequest('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    });
  });

  // MS-03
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

  // MS-04
  it('rejects an expired mock session', async () => {
    await signIn();

    updateMockSession({
      expiresAt: Date.now() - 1000,
    });

    await expect(
      mockAuthRequest('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'TOKEN_EXPIRED',
    });
  });

  // MS-05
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

  // MS-06
  it('does not persist passwords', async () => {
    await signIn();

    const session = readMockSession();

    expect(session.user)
      .not.toHaveProperty('password');

    expect(session.user)
      .not.toHaveProperty('passwordHash');

    expect(session)
      .not.toHaveProperty('password');

    expect(session)
      .not.toHaveProperty('passwordHash');

    expect(
      sessionStorage.getItem(MOCK_KEY)
    ).not.toContain('TestPassword123');
  });

  // MS-07
  it('clears the mock session', async () => {
    await signIn();

    clearMockSession();

    expect(
      sessionStorage.getItem(MOCK_KEY)
    ).toBeNull();
  });

  // MS-08
  it('issues a new access token when refresh succeeds', async () => {
    const { user, response } = await signIn();

    const refreshedResponse = await mockAuthRequest(
      'POST',
      '/auth/refresh'
    );

    expect(refreshedResponse).toMatchObject({
      message: 'Token refreshed',
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 900,
    });

    expect(refreshedResponse.accessToken)
      .not.toBe(response.accessToken);

    const mockSession = readMockSession();

    expect(mockSession.accessToken)
      .toBe(refreshedResponse.accessToken);

    expect(mockSession.expiresAt)
      .toBeGreaterThan(Date.now());

    expect(mockSession.refreshExpiresAt)
      .toBeGreaterThan(Date.now());

    // The old access token is no longer valid
    // according to the mock server's behavior.
    await expect(
      mockAuthRequest('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_TOKEN',
    });

    saveSession(refreshedResponse);

    const currentUser = await mockAuthRequest(
      'GET',
      '/auth/me'
    );

    expect(currentUser).toEqual(user);

    expect(getSession()?.accessToken)
      .toBe(refreshedResponse.accessToken);
  });

  // MS-09
  it('refreshes successfully after the access token expires', async () => {
    const { user, response } = await signIn();

    // Expire the access token without expiring
    // the refresh session.
    updateMockSession({
      expiresAt: Date.now() - 1000,
    });

    await expect(
      mockAuthRequest('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'TOKEN_EXPIRED',
    });

    // Simulate the client no longer having
    // a valid access token.
    clearSession();

    expect(getSession()).toBeNull();

    const refreshedResponse = await mockAuthRequest(
      'POST',
      '/auth/refresh'
    );

    expect(refreshedResponse.accessToken)
      .not.toBe(response.accessToken);

    expect(refreshedResponse.tokenType)
      .toBe('Bearer');

    expect(refreshedResponse.expiresIn)
      .toBe(900);

    saveSession(refreshedResponse);

    expect(getSession()).not.toBeNull();

    const currentUser = await mockAuthRequest(
      'GET',
      '/auth/me'
    );

    expect(currentUser).toEqual(user);
  });

  // MS-10
  it('rejects refresh when no refresh session exists', async () => {
    await expect(
      mockAuthRequest('POST', '/auth/refresh')
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    });

    expect(getSession()).toBeNull();

    expect(
      sessionStorage.getItem(MOCK_KEY)
    ).toBeNull();
  });

  // MS-11
  it('rejects refresh after the seven-day refresh session expires', async () => {
    await signIn();

    const mockSession = readMockSession();

    const sevenDays =
      7 * 24 * 60 * 60 * 1000;

    // Verify the configured refresh lifetime.
    expect(
      mockSession.refreshExpiresAt -
      mockSession.expiresAt
    ).toBe(sevenDays - 900_000);

    // Simulate a time after the refresh deadline.
    vi.spyOn(Date, 'now').mockReturnValue(
      mockSession.refreshExpiresAt + 1000
    );

    await expect(
      mockAuthRequest('POST', '/auth/refresh')
    ).rejects.toMatchObject({
      status: 401,
      code: 'TOKEN_EXPIRED',
    });

    expect(
      sessionStorage.getItem(MOCK_KEY)
    ).toBeNull();

    expect(getSession()).toBeNull();
  });

  // MS-12
  it('invalidates the refresh session after server logout', async () => {
    await signIn();

    const result = await mockAuthRequest(
      'POST',
      '/auth/logout'
    );

    expect(result).toEqual({
      message: 'Logout successful',
    });

    expect(
      sessionStorage.getItem(MOCK_KEY)
    ).toBeNull();

    await expect(
      mockAuthRequest('POST', '/auth/refresh')
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    });

    // Complete client-side logout.
    clearSession();

    expect(getSession()).toBeNull();

    await expect(
      mockAuthRequest('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    });
  });

  // MS-13
  it('supports idempotent logout requests', async () => {
    await signIn();

    const firstResult = await mockAuthRequest(
      'POST',
      '/auth/logout'
    );

    const secondResult = await mockAuthRequest(
      'POST',
      '/auth/logout'
    );

    expect(firstResult).toEqual({
      message: 'Logout successful',
    });

    expect(secondResult).toEqual(firstResult);

    expect(
      sessionStorage.getItem(MOCK_KEY)
    ).toBeNull();

    clearSession();

    expect(getSession()).toBeNull();

    await expect(
      mockAuthRequest('POST', '/auth/refresh')
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    });
  });
});
