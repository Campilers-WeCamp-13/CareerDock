import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockAuthRequest } from '../services/mockAuthServer';

const oldPassword = 'CareerDock@123';
const newPassword = 'CareerDock@456';
function post(path, body) {
  const promise = mockAuthRequest('POST', '/auth/' + path, body);
  promise.catch(() => {});
  return vi.advanceTimersByTimeAsync(500).then(() => promise);
}
async function account(email) {
  await post('register', { fullName: 'Test User', email, password: oldPassword });
  await post('verify-email', { email, code: '123456' });
}
const send = email => post('forgot-password', { email });
const verify = (email, code = '234567') => post('forgot-password/verify-otp', { email, code });
const reset = resetToken => post('forgot-password/reset', { resetToken, newPassword, confirmPassword: newPassword });

beforeEach(() => { vi.useFakeTimers(); sessionStorage.clear(); });
afterEach(() => { sessionStorage.clear(); vi.useRealTimers(); });

describe('Mock password recovery', () => {
  it('rejects unknown email and returns no OTP in success payload', async () => {
    await expect(send('missing-reset@example.com')).rejects.toMatchObject({ status: 404, code: 'USER_NOT_FOUND' });
    const email = 'recovery-a@example.com';
    await account(email);
    const response = await send(email);
    expect(response).toMatchObject({ email, expiresIn: 900, resendAfter: 60 });
    expect(response).not.toHaveProperty('code');
    expect(response).not.toHaveProperty('resetToken');
  });
  it('requires OTP, changes password, consumes token and revokes mock session', async () => {
    const email = 'recovery-b@example.com';
    await account(email);
    await post('login', { email, password: oldPassword });
    await send(email);
    await expect(reset('fake-token')).rejects.toMatchObject({ code: 'INVALID_RESET_TOKEN' });
    const response = await verify(email);
    expect(response).toMatchObject({ expiresIn: 600 });
    await expect(verify(email)).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_CODE' });
    await reset(response.resetToken);
    await expect(reset(response.resetToken)).rejects.toMatchObject({ code: 'INVALID_RESET_TOKEN' });
    await expect(post('refresh')).rejects.toMatchObject({ status: 401 });
    await expect(post('login', { email, password: oldPassword })).rejects.toMatchObject({ status: 401 });
    await expect(post('login', { email, password: newPassword })).resolves.toHaveProperty('accessToken');
  });
  it('respects resend cooldown and invalidates previous OTP', async () => {
    const email = 'recovery-c@example.com';
    await account(email);
    await send(email);
    await expect(send(email)).rejects.toMatchObject({ status: 429 });
    await vi.advanceTimersByTimeAsync(60000);
    await send(email);
    await expect(verify(email)).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_CODE' });
    await expect(verify(email, '234568')).resolves.toHaveProperty('resetToken');
  });
  it('expires OTP and reset token independently', async () => {
    const email = 'recovery-d@example.com';
    await account(email);
    await send(email);
    await vi.advanceTimersByTimeAsync(900000);
    await expect(verify(email)).rejects.toMatchObject({ code: 'VERIFICATION_EXPIRED' });
    await send(email);
    const response = await verify(email, '234568');
    await vi.advanceTimersByTimeAsync(600000);
    await expect(reset(response.resetToken)).rejects.toMatchObject({ code: 'RESET_TOKEN_EXPIRED' });
  });
  it('limits wrong OTP attempts and resets on resend', async () => {
    const email = 'recovery-e@example.com';
    await account(email);
    await send(email);
    for (let i = 0; i < 4; i++) await expect(verify(email, '000000')).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_CODE' });
    await expect(verify(email, '000000')).rejects.toMatchObject({ code: 'VERIFICATION_MAX_ATTEMPTS' });
    await expect(verify(email)).rejects.toMatchObject({ code: 'VERIFICATION_MAX_ATTEMPTS' });
    await vi.advanceTimersByTimeAsync(60000);
    await send(email);
    await expect(verify(email, '234568')).resolves.toHaveProperty('resetToken');
  });
  it('rejects mismatched passwords without consuming token', async () => {
    const email = 'recovery-f@example.com';
    await account(email);
    await send(email);
    const { resetToken } = await verify(email);
    await expect(post('forgot-password/reset', { resetToken, newPassword, confirmPassword: 'wrong' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(reset(resetToken)).resolves.toHaveProperty('message');
  });
  it('resend invalidates a previously issued reset token', async () => {
    const email = 'recovery-g@example.com';
    await account(email);
    await send(email);
    const { resetToken } = await verify(email);
    await vi.advanceTimersByTimeAsync(60000);
    await send(email);
    await expect(reset(resetToken)).rejects.toMatchObject({ code: 'INVALID_RESET_TOKEN' });
  });
});
