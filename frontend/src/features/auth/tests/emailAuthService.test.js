import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from '../../../shared/api/client';

vi.mock('../../../shared/api/client', async importOriginal => ({
  ...await importOriginal(),
  request: vi.fn(),
}));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_USE_MOCK', 'false');
  request.mockReset();
  request.mockResolvedValue({ message: 'OK' });
});
afterEach(() => vi.unstubAllEnvs());

describe('Email authentication contract adapter', () => {
  const email = 'test@example.com';
  const code = '001234';
  it.each([
    ['login', { email, password: 'Test123!' }, '/auth/login', { email, password: 'Test123!' }],
    ['verifyEmail', { email, code }, '/auth/verify-email', { email, code }],
    ['resendVerification', email, '/auth/resend-verification', { email }],
    ['requestPasswordReset', email, '/auth/forgot-password', { email }],
    ['verifyResetOtp', { email, code }, '/auth/forgot-password/verify-otp', { email, code }],
    ['resetPassword', { resetToken: 'opaque-token', newPassword: 'Test123!', confirmPassword: 'Test123!' }, '/auth/forgot-password/reset',
      { resetToken: 'opaque-token', newPassword: 'Test123!', confirmPassword: 'Test123!' }],
  ])('maps %s to the contract endpoint', async (method, input, path, expected) => {
    const service = await import('../services/authService');
    await expect(service[method](input)).resolves.toEqual({ message: 'OK' });
    expect(request).toHaveBeenCalledExactlyOnceWith('POST', path, expected);
  });
});
