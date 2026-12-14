
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  request,
  ApiError,
  refreshAccessToken,
  waitForPendingRefresh,
} from '../api/client';

import {
  saveSession,
  getSession,
  clearSession,
  setLogoutPending,
} from '../../features/auth/utils/authSession';

const LOGIN_RESPONSE = {
  accessToken: 'test-access-token',
  tokenType: 'Bearer',
  expiresIn: 900,
};

const REFRESH_RESPONSE = {
  message: 'Token refreshed',
  accessToken: 'refreshed-access-token',
  tokenType: 'Bearer',
  expiresIn: 900,
};

function mockResponse(status, data = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => data,
  };
}

function mockUnauthorized() {
  return mockResponse(401, {
    code: 'INVALID_TOKEN',
    message: 'Invalid token',
  });
}

function deferred() {
  let resolve;

  const promise = new Promise((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

describe('API Client Authentication', () => {
  let fetchMock;
  let unauthorizedListener;
  let refreshedListener;

  beforeEach(() => {
    sessionStorage.clear();
    setLogoutPending(false);

    fetchMock = vi.fn();

    vi.stubGlobal('fetch', fetchMock);

    unauthorizedListener = vi.fn();
    refreshedListener = vi.fn();

    window.addEventListener(
      'careerdock:unauthorized',
      unauthorizedListener
    );

    window.addEventListener(
      'careerdock:session-refreshed',
      refreshedListener
    );
  });

  afterEach(() => {
    window.removeEventListener(
      'careerdock:unauthorized',
      unauthorizedListener
    );

    window.removeEventListener(
      'careerdock:session-refreshed',
      refreshedListener
    );

    clearSession();
    setLogoutPending(false);

    sessionStorage.clear();

    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  // API-01
  it('attaches Bearer token to protected requests', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockResponse(200, [])
    );

    await request('GET', '/applications');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/applications',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-access-token',
        }),
      })
    );
  });

  // API-02
  it('does not attach token to login requests', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockResponse(200, LOGIN_RESPONSE)
    );

    await request('POST', '/auth/login', {
      username: 'testuser',
      password: 'password123',
    });

    const options = fetchMock.mock.calls[0][1];

    expect(options.headers.Authorization)
      .toBeUndefined();

    expect(options.headers['Content-Type'])
      .toBe('application/json');
  });

  // API-03
  it('does not attach token to register requests', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockResponse(201, { id: 1 })
    );

    await request('POST', '/auth/register', {
      fullName: 'Test User',
      username: 'testuser',
      password: 'password123',
    });

    const options = fetchMock.mock.calls[0][1];

    expect(options.headers.Authorization)
      .toBeUndefined();
  });

  // API-04
  it('does not attach token to health requests', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockResponse(200, { status: 'ok' })
    );

    await request('GET', '/health');

    const options = fetchMock.mock.calls[0][1];

    expect(options.headers?.Authorization)
      .toBeUndefined();
  });

  // API-05
  it('does not attach an expired token', async () => {
    vi.useFakeTimers();

    saveSession(LOGIN_RESPONSE);

    vi.advanceTimersByTime(900_000);

    fetchMock.mockResolvedValue(
      mockResponse(200, [])
    );

    await request('GET', '/applications');

    const options = fetchMock.mock.calls[0][1];

    expect(options.headers?.Authorization)
      .toBeUndefined();

    expect(getSession()).toBeNull();
  });

  // API-06
  it('clears session when protected request and refresh return 401', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockUnauthorized()
    );

    await expect(
      request('GET', '/applications')
    ).rejects.toBeInstanceOf(ApiError);

    expect(getSession()).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(2);

    expect(fetchMock.mock.calls[1][0])
      .toBe('/api/auth/refresh');
  });

  // API-07
  it('dispatches unauthorized event after refresh fails with 401', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockUnauthorized()
    );

    await expect(
      request('GET', '/auth/me')
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_TOKEN',
    });

    expect(unauthorizedListener)
      .toHaveBeenCalledTimes(1);
  });

  // API-08
  it('does not clear session after a login 401 response', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockResponse(401, {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid username or password',
      })
    );

    await expect(
      request('POST', '/auth/login', {
        username: 'testuser',
        password: 'wrong-password',
      })
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    });

    expect(getSession()?.accessToken)
      .toBe('test-access-token');

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // API-09
  it('preserves session after a 400 response', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockResponse(400, {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input',
      })
    );

    await expect(
      request('POST', '/applications', {})
    ).rejects.toMatchObject({
      status: 400,
    });

    expect(getSession()?.accessToken)
      .toBe('test-access-token');

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();
  });

  // API-10
  it('preserves session after a 500 response', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockResponse(500, {
        code: 'SERVER_ERROR',
        message: 'Internal server error',
      })
    );

    await expect(
      request('GET', '/applications')
    ).rejects.toMatchObject({
      status: 500,
    });

    expect(getSession()?.accessToken)
      .toBe('test-access-token');

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();
  });

  // API-11
  it('preserves a new session when an old request returns 401', async () => {
    saveSession(LOGIN_RESPONSE);

    const oldRequest = deferred();

    fetchMock.mockReturnValueOnce(
      oldRequest.promise
    );

    const pendingRequest = request(
      'GET',
      '/applications'
    );

    expect(fetchMock.mock.calls[0][1].headers)
      .toMatchObject({
        Authorization: 'Bearer test-access-token',
      });

    // Start a different authentication session.
    clearSession();

    saveSession({
      ...LOGIN_RESPONSE,
      accessToken: 'new-access-token',
    });

    oldRequest.resolve(mockUnauthorized());

    await expect(
      pendingRequest
    ).rejects.toMatchObject({
      status: 401,
      code: 'SESSION_CHANGED',
    });

    expect(getSession()?.accessToken)
      .toBe('new-access-token');

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // API-12
  it('attempts refresh without an access token and dispatches unauthorized if refresh fails', async () => {
    fetchMock.mockResolvedValue(
      mockResponse(401, {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication required',
      })
    );

    await expect(
      request('GET', '/applications')
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    });

    expect(getSession()).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(2);

    expect(fetchMock.mock.calls[1][0])
      .toBe('/api/auth/refresh');

    expect(unauthorizedListener)
      .toHaveBeenCalledTimes(1);
  });

  // API-13
  it('refreshes the session after a protected 401', async () => {
    saveSession(LOGIN_RESPONSE);

    const applications = [{ id: 1 }];

    fetchMock
      .mockResolvedValueOnce(mockUnauthorized())
      .mockResolvedValueOnce(
        mockResponse(200, REFRESH_RESPONSE)
      )
      .mockResolvedValueOnce(
        mockResponse(200, applications)
      );

    const result = await request(
      'GET',
      '/applications'
    );

    expect(result).toEqual(applications);

    expect(getSession()?.accessToken)
      .toBe('refreshed-access-token');

    expect(refreshedListener)
      .toHaveBeenCalledTimes(1);

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  // API-14
  it('retries the original request with the refreshed access token', async () => {
    saveSession(LOGIN_RESPONSE);

    const payload = {
      status: 'INTERVIEW',
    };

    fetchMock
      .mockResolvedValueOnce(mockUnauthorized())
      .mockResolvedValueOnce(
        mockResponse(200, REFRESH_RESPONSE)
      )
      .mockResolvedValueOnce(
        mockResponse(200, { id: 1, ...payload })
      );

    await request(
      'PATCH',
      '/applications/1',
      payload
    );

    expect(fetchMock.mock.calls[0][1].headers)
      .toMatchObject({
        Authorization: 'Bearer test-access-token',
      });

    expect(fetchMock.mock.calls[2][0])
      .toBe('/api/applications/1');

    expect(fetchMock.mock.calls[2][1])
      .toMatchObject({
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer refreshed-access-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
  });

  // API-15
  it('clears session when refresh token has expired', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock
      .mockResolvedValueOnce(mockUnauthorized())
      .mockResolvedValueOnce(
        mockResponse(401, {
          code: 'TOKEN_EXPIRED',
          message: 'Refresh token has expired',
        })
      );

    await expect(
      request('GET', '/applications')
    ).rejects.toMatchObject({
      status: 401,
      code: 'TOKEN_EXPIRED',
    });

    expect(getSession()).toBeNull();

    expect(unauthorizedListener)
      .toHaveBeenCalledTimes(1);

    expect(refreshedListener)
      .not.toHaveBeenCalled();

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // API-16
  it('does not create an infinite refresh loop when retry returns 401', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock
      .mockResolvedValueOnce(mockUnauthorized())
      .mockResolvedValueOnce(
        mockResponse(200, REFRESH_RESPONSE)
      )
      .mockResolvedValueOnce(mockUnauthorized());

    await expect(
      request('GET', '/applications')
    ).rejects.toMatchObject({
      status: 401,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);

    const refreshCalls = fetchMock.mock.calls.filter(
      ([url]) => url === '/api/auth/refresh'
    );

    expect(refreshCalls).toHaveLength(1);

    expect(getSession()).toBeNull();

    expect(unauthorizedListener)
      .toHaveBeenCalledTimes(1);
  });

  // API-17
  it('uses one refresh request for concurrent protected requests', async () => {
    saveSession(LOGIN_RESPONSE);

    const refreshGate = deferred();

    fetchMock.mockImplementation(
      (url, options) => {
        if (url === '/api/auth/refresh') {
          return refreshGate.promise;
        }

        if (
          options.headers?.Authorization ===
          'Bearer test-access-token'
        ) {
          return Promise.resolve(mockUnauthorized());
        }

        if (
          options.headers?.Authorization ===
          'Bearer refreshed-access-token'
        ) {
          return Promise.resolve(
            mockResponse(200, { success: true })
          );
        }

        throw new Error(`Unexpected request: ${url}`);
      }
    );

    const firstRequest = request(
      'GET',
      '/applications'
    );

    const secondRequest = request(
      'GET',
      '/auth/me'
    );

    const resultsPromise = Promise.all([
      firstRequest,
      secondRequest,
    ]);

    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.filter(
        ([url]) => url === '/api/auth/refresh'
      )).toHaveLength(1);
    });

    refreshGate.resolve(
      mockResponse(200, REFRESH_RESPONSE)
    );

    const results = await resultsPromise;

    expect(results).toEqual([
      { success: true },
      { success: true },
    ]);

    const refreshCalls = fetchMock.mock.calls.filter(
      ([url]) => url === '/api/auth/refresh'
    );

    expect(refreshCalls).toHaveLength(1);

    expect(fetchMock).toHaveBeenCalledTimes(5);

    expect(refreshedListener)
      .toHaveBeenCalledTimes(1);

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();
  });

  // API-18
  it('includes credentials in refresh requests without a Bearer token', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockResponse(200, REFRESH_RESPONSE)
    );

    const session = await refreshAccessToken();

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/refresh',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      })
    );

    const options = fetchMock.mock.calls[0][1];

    expect(options.headers?.Authorization)
      .toBeUndefined();

    expect(session.accessToken)
      .toBe('refreshed-access-token');
  });

  // API-19
  it('includes credentials in logout requests without a Bearer token', async () => {
    saveSession(LOGIN_RESPONSE);

    setLogoutPending(true);

    fetchMock.mockResolvedValue(
      mockResponse(200, {
        message: 'Logout successful',
      })
    );

    const result = await request(
      'POST',
      '/auth/logout'
    );

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      })
    );

    const options = fetchMock.mock.calls[0][1];

    expect(options.headers?.Authorization)
      .toBeUndefined();

    expect(result).toEqual({
      message: 'Logout successful',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // API-20
  it('blocks protected requests while logout is pending', async () => {
    saveSession(LOGIN_RESPONSE);

    setLogoutPending(true);

    await expect(
      request('GET', '/applications')
    ).rejects.toMatchObject({
      status: 401,
      code: 'LOGOUT_IN_PROGRESS',
    });

    expect(fetchMock).not.toHaveBeenCalled();

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();
  });

  // API-21
  it('blocks token refresh while logout is pending', async () => {
    saveSession(LOGIN_RESPONSE);

    setLogoutPending(true);

    await expect(
      refreshAccessToken()
    ).rejects.toMatchObject({
      status: 401,
      code: 'LOGOUT_IN_PROGRESS',
    });

    expect(fetchMock).not.toHaveBeenCalled();

    expect(refreshedListener)
      .not.toHaveBeenCalled();
  });

  // API-22
  it('does not restore a session when an old refresh completes after logout starts', async () => {
    saveSession(LOGIN_RESPONSE);

    const refreshGate = deferred();

    fetchMock.mockReturnValueOnce(
      refreshGate.promise
    );

    const pendingRefresh = refreshAccessToken();

    const rejection = expect(
      pendingRefresh
    ).rejects.toMatchObject({
      status: 401,
      code: 'SESSION_CHANGED',
    });

    setLogoutPending(true);
    clearSession();

    const waiting = waitForPendingRefresh();

    refreshGate.resolve(
      mockResponse(200, REFRESH_RESPONSE)
    );

    await rejection;
    await waiting;

    expect(getSession()).toBeNull();

    expect(refreshedListener)
      .not.toHaveBeenCalled();

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // API-23
  it('preserves the current session when refresh fails with a network error', async () => {
    saveSession(LOGIN_RESPONSE);

    const networkError = new TypeError(
      'Failed to fetch'
    );

    fetchMock
      .mockResolvedValueOnce(mockUnauthorized())
      .mockRejectedValueOnce(networkError);

    await expect(
      request('GET', '/applications')
    ).rejects.toBe(networkError);

    expect(getSession()?.accessToken)
      .toBe('test-access-token');

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();

    expect(refreshedListener)
      .not.toHaveBeenCalled();

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // API-24
  it('reuses the refreshed token when an older request returns a delayed 401', async () => {
    saveSession(LOGIN_RESPONSE);

    const delayedRequest = deferred();

    fetchMock.mockImplementation(
      (url, options) => {
        const token = options.headers?.Authorization;

        if (url === '/api/auth/refresh') {
          return Promise.resolve(
            mockResponse(200, REFRESH_RESPONSE)
          );
        }

        if (
          url === '/api/applications' &&
          token === 'Bearer test-access-token'
        ) {
          return delayedRequest.promise;
        }

        if (
          url === '/api/auth/me' &&
          token === 'Bearer test-access-token'
        ) {
          return Promise.resolve(mockUnauthorized());
        }

        if (
          token === 'Bearer refreshed-access-token'
        ) {
          return Promise.resolve(
            mockResponse(200, { success: true })
          );
        }

        throw new Error(`Unexpected request: ${url}`);
      }
    );

    const firstRequest = request(
      'GET',
      '/applications'
    );

    const secondResult = await request(
      'GET',
      '/auth/me'
    );

    expect(secondResult).toEqual({
      success: true,
    });

    expect(getSession()?.accessToken)
      .toBe('refreshed-access-token');

    delayedRequest.resolve(mockUnauthorized());

    const firstResult = await firstRequest;

    expect(firstResult).toEqual({
      success: true,
    });

    const refreshCalls = fetchMock.mock.calls.filter(
      ([url]) => url === '/api/auth/refresh'
    );

    expect(refreshCalls).toHaveLength(1);

    expect(fetchMock).toHaveBeenCalledTimes(5);

    expect(refreshedListener)
      .toHaveBeenCalledTimes(1);

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();
  });
});
