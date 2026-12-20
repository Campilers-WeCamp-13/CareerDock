import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockAuthRequest } from '../services/mockAuthServer';

function post(path, body) {
  const promise = mockAuthRequest('POST', '/auth/' + path, body);
  // Attach a handler before advancing timers to avoid unhandled rejections.
  promise.catch(() => {});
  return vi.advanceTimersByTimeAsync(500).then(() => promise);
}

const payload = email => ({ fullName: 'Test User', email, password: 'Password123!' });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('Mock email registration lifecycle', () => {
  it('creates account only after verification and consumes the OTP', async () => {
    const email = 'first@example.com';
    const sent = await post('register', payload(email));
    expect(sent).toMatchObject({ email, expiresIn: 900, resendAfter: 60 });
    expect(sent).not.toHaveProperty('code');
    expect(sent).not.toHaveProperty('id');
    await expect(post('verify-email', { email, code: '000000' })).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_CODE' });
    const user = await post('verify-email', { email, code: '123456' });
    expect(user).toMatchObject({ email, fullName: 'Test User' });
    expect(user).not.toHaveProperty('password');
    await expect(post('verify-email', { email, code: '123456' })).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_CODE' });
    await expect(post('register', payload(' FIRST@example.com '))).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
  });
  it('enforces cooldown and invalidates old OTP on resend', async () => {
    const email = 'resend@example.com';
    await post('register', payload(email));
    await expect(post('resend-verification', { email })).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    await vi.advanceTimersByTimeAsync(60000);
    await post('resend-verification', { email });
    await expect(post('verify-email', { email, code: '123456' })).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_CODE' });
    await expect(post('verify-email', { email, code: '123457' })).resolves.toMatchObject({ email });
  });
  it('rejects expired OTP', async () => {
    const email = 'expired@example.com';
    await post('register', payload(email));
    await vi.advanceTimersByTimeAsync(900000);
    await expect(post('verify-email', { email, code: '123456' })).rejects.toMatchObject({ code: 'VERIFICATION_EXPIRED' });
  });
  it('locks after five failures and resets attempts on resend', async () => {
    const email = 'locked@example.com';
    await post('register', payload(email));
    for (let i = 0; i < 4; i++) {
      await expect(post('verify-email', { email, code: '999999' })).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_CODE' });
    }
    await expect(post('verify-email', { email, code: '999999' })).rejects.toMatchObject({ code: 'VERIFICATION_MAX_ATTEMPTS' });
    await expect(post('verify-email', { email, code: '123456' })).rejects.toMatchObject({ code: 'VERIFICATION_MAX_ATTEMPTS' });
    await vi.advanceTimersByTimeAsync(60000);
    await post('resend-verification', { email });
    await expect(post('verify-email', { email, code: '123457' })).resolves.toMatchObject({ email });
  });
  it('cannot resend for missing registration', async () => {
    await expect(post('resend-verification', { email: 'absent@example.com' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
