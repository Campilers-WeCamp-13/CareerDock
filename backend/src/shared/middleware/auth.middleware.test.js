import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const require = createRequire(import.meta.url);
const requireAuth = require('./auth.middleware');
const AppError = require('../utils/AppError');

describe('auth.middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes AUTHENTICATION_REQUIRED AppError when Authorization header is missing', () => {
    const req = { headers: {} };
    const next = vi.fn();

    requireAuth(req, {}, next);

    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(401);
    expect(err.code).toBe('AUTHENTICATION_REQUIRED');
  });

  it('passes INVALID_TOKEN AppError when Bearer token is empty', () => {
    const req = { headers: { authorization: 'Bearer   ' } };
    const next = vi.fn();

    requireAuth(req, {}, next);

    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(401);
    expect(err.code).toBe('INVALID_TOKEN');
  });
});
