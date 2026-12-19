
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

import {
  request,
  refreshAccessToken,
  waitForPendingRefresh,
} from '../../../shared/api/client';

import { mockAuthRequest } from '../services/mockAuthServer';

// Partial mock: preserve the actual exports,
// but replace API-related functions.
vi.mock('../../../shared/api/client', async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    request: vi.fn(),
    refreshAccessToken: vi.fn(),
    waitForPendingRefresh: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock('../services/mockAuthServer', () => ({
  mockAuthRequest: vi.fn(),
}));

const REGISTER_VALUES = {
  fullName: 'Ngoc Minh',
  username: 'ngocminh',
  password: 'CareerDock#26',
};

const LOGIN_VALUES = {
  username: 'ngocminh',
  password: 'CareerDock#26',
};

const USER = {
  id: 1,
  fullName: 'Ngoc Minh',
  username: 'ngocminh',
  createdAt: '2026-12-12T05:00:00Z',
};

const LOGIN_RESPONSE = {
  message: 'Login successful',
  accessToken: 'mock-token',
  tokenType: 'Bearer',
  expiresIn: 900,
};

const REFRESH_SESSION = {
  accessToken: 'refreshed-access-token',
  expiresAt: Date.parse('2026-12-14T12:15:00Z'),
};

const LOGOUT_RESPONSE = {
  message: 'Logout successful',
};

function deferred() {
  let resolve;

  const promise = new Promise((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.resetModules();

  sessionStorage.clear();

  waitForPendingRefresh.mockResolvedValue(undefined);
});

afterEach(async () => {
  const { setLogoutPending } = await import(
    '../utils/authSession'
  );

  setLogoutPending(false);

  vi.unstubAllEnvs();
  sessionStorage.clear();
});

describe('Auth Service - Real API', () => {
  let register;
  let login;
  let getCurrentUser;
  let refresh;
  let logout;
  let setLogoutPending;

  beforeEach(async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');

    const service = await import(
      '../services/authService'
    );

    const sessionUtils = await import(
      '../utils/authSession'
    );

    register = service.register;
    login = service.login;
    getCurrentUser = service.getCurrentUser;
    refresh = service.refresh;
    logout = service.logout;

    setLogoutPending = sessionUtils.setLogoutPending;

    setLogoutPending(false);
  });

  // AS-01
  it('calls the correct registration endpoint', async () => {
    request.mockResolvedValue(USER);

    await register(REGISTER_VALUES);

    expect(request).toHaveBeenCalledWith(
      'POST',
      '/auth/register',
      REGISTER_VALUES
    );
  });

  // AS-02
  it('calls the correct login endpoint', async () => {
    request.mockResolvedValue(LOGIN_RESPONSE);

    await login(LOGIN_VALUES);

    expect(waitForPendingRefresh)
      .toHaveBeenCalledTimes(1);

    expect(request).toHaveBeenCalledWith(
      'POST',
      '/auth/login',
      LOGIN_VALUES
    );
  });

  // AS-03
  it('returns the registered user', async () => {
    request.mockResolvedValue(USER);

    const result = await register(REGISTER_VALUES);

    expect(result).toEqual(USER);
  });

  // AS-04
  it('propagates duplicate username error', async () => {
    const error = Object.assign(
      new Error('Username already exists'),
      {
        status: 409,
        code: 'USERNAME_TAKEN',
      }
    );

    request.mockRejectedValue(error);

    await expect(
      register(REGISTER_VALUES)
    ).rejects.toBe(error);
  });

  // AS-05
  it('returns the login token response', async () => {
    request.mockResolvedValue(LOGIN_RESPONSE);

    const result = await login(LOGIN_VALUES);

    expect(result).toEqual(LOGIN_RESPONSE);
  });

  // AS-06
  it('propagates invalid credentials error', async () => {
    const error = Object.assign(
      new Error('Invalid credentials'),
      {
        status: 401,
        code: 'INVALID_CREDENTIALS',
      }
    );

    request.mockRejectedValue(error);

    await expect(
      login({
        ...LOGIN_VALUES,
        password: 'wrongpassword',
      })
    ).rejects.toBe(error);
  });

  // AS-07
  it('propagates network errors', async () => {
    const error = new TypeError('Failed to fetch');

    request.mockRejectedValue(error);

    await expect(
      login(LOGIN_VALUES)
    ).rejects.toBe(error);
  });

  // AS-12
  it('calls the correct current-user endpoint', async () => {
    request.mockResolvedValue(USER);

    const result = await getCurrentUser();

    expect(request).toHaveBeenCalledWith(
      'GET',
      '/auth/me'
    );

    expect(request).toHaveBeenCalledTimes(1);

    expect(result).toEqual(USER);

    expect(mockAuthRequest)
      .not.toHaveBeenCalled();
  });

  // AS-13
  it('delegates real API refresh to the HTTP client', async () => {
    refreshAccessToken.mockResolvedValue(
      REFRESH_SESSION
    );

    const result = await refresh();

    expect(refreshAccessToken)
      .toHaveBeenCalledTimes(1);

    expect(result).toEqual(REFRESH_SESSION);

    expect(request)
      .not.toHaveBeenCalled();

    expect(mockAuthRequest)
      .not.toHaveBeenCalled();
  });

  // AS-14
  it('calls the correct logout endpoint', async () => {
    request.mockResolvedValue(LOGOUT_RESPONSE);

    const result = await logout();

    expect(waitForPendingRefresh)
      .toHaveBeenCalledTimes(1);

    expect(request).toHaveBeenCalledWith(
      'POST',
      '/auth/logout'
    );

    expect(request).toHaveBeenCalledTimes(1);

    expect(result).toEqual(LOGOUT_RESPONSE);

    expect(mockAuthRequest)
      .not.toHaveBeenCalled();
  });

  // AS-15
  it('waits for a pending refresh before sending login', async () => {
    const refreshGate = deferred();

    waitForPendingRefresh.mockReturnValueOnce(
      refreshGate.promise
    );

    request.mockResolvedValue(LOGIN_RESPONSE);

    const pendingLogin = login(LOGIN_VALUES);

    expect(waitForPendingRefresh)
      .toHaveBeenCalledTimes(1);

    // Login must not reach the server
    // while a previous refresh is pending.
    expect(request)
      .not.toHaveBeenCalled();

    refreshGate.resolve();

    const result = await pendingLogin;

    expect(request).toHaveBeenCalledWith(
      'POST',
      '/auth/login',
      LOGIN_VALUES
    );

    expect(request).toHaveBeenCalledTimes(1);

    expect(result).toEqual(LOGIN_RESPONSE);
  });

  // AS-16
  it('waits for a pending refresh before sending logout', async () => {
    const refreshGate = deferred();

    waitForPendingRefresh.mockReturnValueOnce(
      refreshGate.promise
    );

    request.mockResolvedValue(LOGOUT_RESPONSE);

    setLogoutPending(true);

    const pendingLogout = logout();

    expect(waitForPendingRefresh)
      .toHaveBeenCalledTimes(1);

    // Logout must wait for the refresh response
    // before asking the server to revoke the session.
    expect(request)
      .not.toHaveBeenCalled();

    refreshGate.resolve();

    const result = await pendingLogout;

    expect(request).toHaveBeenCalledWith(
      'POST',
      '/auth/logout'
    );

    expect(request).toHaveBeenCalledTimes(1);

    expect(result).toEqual(LOGOUT_RESPONSE);
  });

  // AS-17
  it('blocks login while logout is pending', async () => {
    setLogoutPending(true);

    await expect(
      login(LOGIN_VALUES)
    ).rejects.toMatchObject({
      status: 401,
      code: 'LOGOUT_IN_PROGRESS',
    });

    expect(request)
      .not.toHaveBeenCalled();

    expect(mockAuthRequest)
      .not.toHaveBeenCalled();

    expect(waitForPendingRefresh)
      .not.toHaveBeenCalled();
  });

  // AS-18
  it('blocks refresh while logout is pending', async () => {
    setLogoutPending(true);

    await expect(
      refresh()
    ).rejects.toMatchObject({
      status: 401,
      code: 'LOGOUT_IN_PROGRESS',
    });

    expect(refreshAccessToken)
      .not.toHaveBeenCalled();

    expect(request)
      .not.toHaveBeenCalled();

    expect(mockAuthRequest)
      .not.toHaveBeenCalled();
  });
});

describe('Auth Service - API Mode Switching', () => {
  // AS-08
  it('uses Mock API by default', async () => {
    vi.stubEnv('VITE_USE_MOCK', undefined);

    mockAuthRequest.mockResolvedValue(USER);

    const { register } = await import(
      '../services/authService'
    );

    const result = await register(REGISTER_VALUES);

    expect(mockAuthRequest).toHaveBeenCalledWith(
      'POST',
      '/auth/register',
      REGISTER_VALUES
    );

    expect(request)
      .not.toHaveBeenCalled();

    expect(result).toEqual(USER);
  });

  // AS-09
  it('uses Mock API when VITE_USE_MOCK is true', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'true');

    mockAuthRequest.mockResolvedValue(LOGIN_RESPONSE);

    const { login } = await import(
      '../services/authService'
    );

    const result = await login(LOGIN_VALUES);

    expect(mockAuthRequest).toHaveBeenCalledWith(
      'POST',
      '/auth/login',
      LOGIN_VALUES
    );

    expect(request)
      .not.toHaveBeenCalled();

    expect(waitForPendingRefresh)
      .not.toHaveBeenCalled();

    expect(result).toEqual(LOGIN_RESPONSE);
  });

  // AS-10
  it('uses Real API when VITE_USE_MOCK is false', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');

    request.mockResolvedValue(LOGIN_RESPONSE);

    const { login } = await import(
      '../services/authService'
    );

    await login(LOGIN_VALUES);

    expect(waitForPendingRefresh)
      .toHaveBeenCalledTimes(1);

    expect(request).toHaveBeenCalledWith(
      'POST',
      '/auth/login',
      LOGIN_VALUES
    );

    expect(mockAuthRequest)
      .not.toHaveBeenCalled();
  });

  // AS-11
  it('propagates errors from Mock API', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'true');

    const error = Object.assign(
      new Error('Invalid credentials'),
      {
        status: 401,
        code: 'INVALID_CREDENTIALS',
      }
    );

    mockAuthRequest.mockRejectedValue(error);

    const { login } = await import(
      '../services/authService'
    );

    await expect(
      login(LOGIN_VALUES)
    ).rejects.toBe(error);

    expect(request)
      .not.toHaveBeenCalled();
  });
});

describe('CDK-92 account update adapter', () => {
  it('sends a name-only PATCH to the real API', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');
    const { updateCurrentUser } = await import('../services/authService');
    request.mockResolvedValueOnce(USER);
    const payload = { fullName: USER.fullName };
    await expect(updateCurrentUser(payload)).resolves.toEqual(USER);
    expect(request).toHaveBeenCalledExactlyOnceWith('PATCH', '/auth/me', payload);
    expect(mockAuthRequest).not.toHaveBeenCalled();
  });

  it('does not fall back to mock when the real API fails', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');
    const { updateCurrentUser } = await import('../services/authService');
    const failure = new Error('Unavailable');
    request.mockRejectedValueOnce(failure);
    await expect(updateCurrentUser({ fullName: 'Other Name' })).rejects.toBe(failure);
    expect(mockAuthRequest).not.toHaveBeenCalled();
  });
});

describe('CDK-92 password update adapter', () => {
  it('forwards the password pair unchanged without adding unrelated fields', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');
    const { updateCurrentUser } = await import('../services/authService');
    request.mockResolvedValueOnce(USER);
    const payload = { newPassword: ' StrongPass1! ', confirmPassword: ' StrongPass1! ' };
    await expect(updateCurrentUser(payload)).resolves.toEqual(USER);
    expect(request).toHaveBeenCalledExactlyOnceWith('PATCH', '/auth/me', payload);
    expect(mockAuthRequest).not.toHaveBeenCalled();
  });
});
