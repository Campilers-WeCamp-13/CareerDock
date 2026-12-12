
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

import { request } from '../../../shared/api/client';
import { mockAuthRequest } from '../services/mockAuthServer';

vi.mock('../../../shared/api/client', () => ({
  request: vi.fn(),
}));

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

beforeEach(() => {
  vi.resetAllMocks();
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Auth Service - Real API', () => {
  let register;
  let login;

  beforeEach(async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');

    const service = await import('../services/authService');

    register = service.register;
    login = service.login;
  });

  it('calls the correct registration endpoint', async () => {
    request.mockResolvedValue(USER);

    await register(REGISTER_VALUES);

    expect(request).toHaveBeenCalledWith(
      'POST',
      '/auth/register',
      REGISTER_VALUES
    );
  });

  it('calls the correct login endpoint', async () => {
    request.mockResolvedValue(LOGIN_RESPONSE);

    await login(LOGIN_VALUES);

    expect(request).toHaveBeenCalledWith(
      'POST',
      '/auth/login',
      LOGIN_VALUES
    );
  });

  it('returns the registered user', async () => {
    request.mockResolvedValue(USER);

    const result = await register(REGISTER_VALUES);

    expect(result).toEqual(USER);
  });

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

  it('returns the login token response', async () => {
    request.mockResolvedValue(LOGIN_RESPONSE);

    const result = await login(LOGIN_VALUES);

    expect(result).toEqual(LOGIN_RESPONSE);
  });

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

  it('propagates network errors', async () => {
    const error = new TypeError('Failed to fetch');

    request.mockRejectedValue(error);

    await expect(
      login(LOGIN_VALUES)
    ).rejects.toBe(error);
  });
});

describe('Auth Service - API Mode Switching', () => {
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

    expect(request).not.toHaveBeenCalled();
    expect(result).toEqual(USER);
  });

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

    expect(request).not.toHaveBeenCalled();
    expect(result).toEqual(LOGIN_RESPONSE);
  });

  it('uses Real API when VITE_USE_MOCK is false', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');

    request.mockResolvedValue(LOGIN_RESPONSE);

    const { login } = await import(
      '../services/authService'
    );

    await login(LOGIN_VALUES);

    expect(request).toHaveBeenCalledWith(
      'POST',
      '/auth/login',
      LOGIN_VALUES
    );

    expect(mockAuthRequest).not.toHaveBeenCalled();
  });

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

    expect(request).not.toHaveBeenCalled();
  });
});
