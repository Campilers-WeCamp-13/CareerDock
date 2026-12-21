import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from '../api/client';
import { saveSession, setLogoutPending } from '../../features/auth/utils/authSession';

const paths = [
  '/auth/verify-email', '/auth/resend-verification',
  '/auth/forgot-password', '/auth/forgot-password/verify-otp',
  '/auth/forgot-password/reset',
];

describe('Email OTP public API paths', () => {
  beforeEach(() => {
    sessionStorage.clear();
    setLogoutPending(false);
    saveSession({ accessToken: 'test-token', tokenType: 'Bearer', expiresIn: 900 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      status: 401, ok: false,
      json: async () => ({ code: 'INVALID_VERIFICATION_CODE' }),
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); sessionStorage.clear(); });
  it.each(paths)('does not attach a bearer token or refresh on %s', async path => {
    await expect(request('POST', path, { email: 'test@example.com' }))
      .rejects.toMatchObject({ status: 401, code: 'INVALID_VERIFICATION_CODE' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/api' + path, expect.objectContaining({
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    }));
  });
});
