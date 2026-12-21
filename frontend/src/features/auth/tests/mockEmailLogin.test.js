import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockAuthRequest, clearMockSession } from '../services/mockAuthServer';
import { saveSession, clearSession } from '../utils/authSession';

const password = 'Password123!';

function call(method, path, body) {
  const promise = mockAuthRequest(method, '/auth/' + path, body);
  promise.catch(() => {});
  return vi.advanceTimersByTimeAsync(500).then(() => promise);
}

const post = (path, body) => call('POST', path, body);

async function createUser(email) {
  await post('register', { fullName: 'Test User', email, password });
  return post('verify-email', { email, code: '123456' });
}

beforeEach(() => { vi.useFakeTimers(); sessionStorage.clear(); });
afterEach(() => {
  clearSession();
  clearMockSession();
  vi.useRealTimers();
});

describe('Mock email login contract', () => {
  it('allows verified email login, /me and logout', async () => {
    const email = 'verified@example.com';
    const user = await createUser(email);
    const response = await post('login', { email: ' VERIFIED@example.com ', password });
    expect(response).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    saveSession(response);
    expect(await call('GET', 'me')).toEqual(user);
    await post('logout');
    await expect(call('GET', 'me')).rejects.toMatchObject({ status: 401 });
  });

  it('rejects unverified, unknown and wrong credentials with the same public error', async () => {
    const pendingEmail = 'pending-login@example.com';
    await post('register', { fullName: 'Test User', email: pendingEmail, password });
    const verifiedEmail = 'wrong-password@example.com';
    await createUser(verifiedEmail);
    for (const body of [
      { email: pendingEmail, password },
      { email: 'unknown-login@example.com', password },
      { email: verifiedEmail, password: 'wrong' },
    ]) {
      await expect(post('login', body)).rejects.toMatchObject({
        status: 401, code: 'INVALID_CREDENTIALS', message: 'Invalid email or password',
      });
    }
    expect(sessionStorage.getItem('careerdock.mock.auth.session')).toBeNull();
    await post('verify-email', { email: pendingEmail, code: '123456' });
    await expect(post('login', { email: pendingEmail, password })).resolves.toHaveProperty('accessToken');
  });

  it('limits after five failures per normalized email and unlocks after the window', async () => {
    const email = 'limited@example.com';
    await createUser(email);
    for (let i = 0; i < 5; i++) {
      await expect(post('login', { email, password: 'wrong' })).rejects.toMatchObject({ status: 401 });
    }
    await expect(post('login', { email: ' LIMITED@example.com ', password })).rejects.toMatchObject({
      status: 429, code: 'TOO_MANY_REQUESTS',
    });
    await expect(post('login', { email: 'other-login@example.com', password })).rejects.toMatchObject({ status: 401 });
    expect(sessionStorage.getItem('careerdock.mock.auth.session')).toBeNull();
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    await expect(post('login', { email, password })).resolves.toHaveProperty('accessToken');
  });

  it('resets failure counter on successful login', async () => {
    const email = 'login-reset-count@example.com';
    await createUser(email);
    for (let i = 0; i < 4; i++) {
      await expect(post('login', { email, password: 'wrong' })).rejects.toMatchObject({ status: 401 });
    }
    await post('login', { email, password });
    for (let i = 0; i < 5; i++) {
      await expect(post('login', { email, password: 'wrong' })).rejects.toMatchObject({ status: 401 });
    }
    await expect(post('login', { email, password })).rejects.toMatchObject({ status: 429 });
  });

  it('invalid payloads do not consume the rate-limit window', async () => {
    const email = 'invalid-login@example.com';
    await createUser(email);
    for (let i = 0; i < 6; i++) {
      await expect(post('login', { email, password: '' })).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    }
    await expect(post('login', { email, password })).resolves.toHaveProperty('accessToken');
  });
});
