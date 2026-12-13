
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { request, ApiError } from '../api/client';

import {
  saveSession,
  getSession,
} from '../../features/auth/utils/authSession';

const LOGIN_RESPONSE = {
  accessToken: 'test-access-token',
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

describe('API Client Authentication', () => {
  let fetchMock;
  let unauthorizedListener;

  beforeEach(() => {
    sessionStorage.clear();

    fetchMock = vi.fn();

    vi.stubGlobal('fetch', fetchMock);

    unauthorizedListener = vi.fn();

    window.addEventListener(
      'careerdock:unauthorized',
      unauthorizedListener
    );
  });

  afterEach(() => {
    window.removeEventListener(
      'careerdock:unauthorized',
      unauthorizedListener
    );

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
  it('clears session after a protected 401 response', async () => {
    saveSession(LOGIN_RESPONSE);

    fetchMock.mockResolvedValue(
      mockUnauthorized()
    );

    await expect(
      request('GET', '/applications')
    ).rejects.toBeInstanceOf(ApiError);

    expect(getSession()).toBeNull();
  });

  // API-07
  it('dispatches unauthorized event after protected 401', async () => {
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

    let resolveRequest;

    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        })
    );

    const pendingRequest = request(
      'GET',
      '/applications'
    );

    expect(fetchMock.mock.calls[0][1].headers)
      .toMatchObject({
        Authorization: 'Bearer test-access-token',
      });

    saveSession({
      ...LOGIN_RESPONSE,
      accessToken: 'new-access-token',
    });

    resolveRequest(mockUnauthorized());

    await expect(
      pendingRequest
    ).rejects.toMatchObject({
      status: 401,
    });

    expect(getSession()?.accessToken)
      .toBe('new-access-token');

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();
  });

  // API-12
  it('does not dispatch unauthorized event without a token', async () => {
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
    });

    expect(getSession()).toBeNull();

    expect(unauthorizedListener)
      .not.toHaveBeenCalled();
  });
});
