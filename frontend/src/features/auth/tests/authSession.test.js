
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

import {
  saveSession,
  getSession,
  getAccessToken,
  clearSession,
} from '../utils/authSession';

const KEY = 'careerdock.auth.session';

const LOGIN_RESPONSE = {
  accessToken: 'test-access-token',
  tokenType: 'Bearer',
  expiresIn: 900,
};

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-13T12:00:00Z'));
});

afterEach(() => {
  sessionStorage.clear();
  vi.useRealTimers();
});

describe('Authentication Session', () => {
  it('saves the access token', () => {
    saveSession(LOGIN_RESPONSE);

    expect(getAccessToken()).toBe('test-access-token');
  });

  it('calculates expiration from expiresIn', () => {
    const session = saveSession(LOGIN_RESPONSE);

    expect(session.expiresAt).toBe(
      Date.now() + 900000
    );
  });

  it('returns null when no session exists', () => {
    expect(getSession()).toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it('restores a valid stored session', () => {
    const session = saveSession(LOGIN_RESPONSE);

    expect(getSession()).toEqual(session);
  });

  it('keeps the session valid before expiration', () => {
    saveSession(LOGIN_RESPONSE);

    vi.advanceTimersByTime(899999);

    expect(getAccessToken()).toBe('test-access-token');
  });

  it('removes the session exactly at expiration', () => {
    saveSession(LOGIN_RESPONSE);

    vi.advanceTimersByTime(900000);

    expect(getSession()).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('clears the session on logout', () => {
    saveSession(LOGIN_RESPONSE);

    clearSession();

    expect(getSession()).toBeNull();
  });

  it('removes corrupted JSON', () => {
    sessionStorage.setItem(KEY, 'invalid-json');

    expect(getSession()).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it.each([
    null,
    {},
    { accessToken: '', expiresAt: 9999999999999 },
    { accessToken: 'token', expiresAt: 'invalid' },
  ])('rejects malformed stored sessions: %j', value => {
    sessionStorage.setItem(KEY, JSON.stringify(value));

    expect(getSession()).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it.each([
    { accessToken: '' },
    { accessToken: null },
    { tokenType: 'Invalid' },
    { expiresIn: 0 },
    { expiresIn: -1 },
    { expiresIn: '900' },
  ])('rejects invalid login responses: %j', override => {
    expect(() =>
      saveSession({
        ...LOGIN_RESPONSE,
        ...override,
      })
    ).toThrow('Invalid login response.');

    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('does not persist credentials or extra fields', () => {
    saveSession({
      ...LOGIN_RESPONSE,
      username: 'testuser',
      password: 'test-password',
    });

    expect(
      JSON.parse(sessionStorage.getItem(KEY))
    ).toEqual({
      accessToken: 'test-access-token',
      expiresAt: Date.now() + 900000,
    });
  });
});
