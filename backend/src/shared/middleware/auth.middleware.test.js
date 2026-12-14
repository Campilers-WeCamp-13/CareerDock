import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const requireAuth = require('./auth.middleware');
const AppError = require('../utils/AppError');

describe('auth.middleware', () => {
  const originalSecret = env.jwtSecret;

  beforeEach(() => {
    vi.clearAllMocks();
    env.jwtSecret = 'unit-test-jwt-secret';
  });

  afterEach(() => {
    env.jwtSecret = originalSecret;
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

  it('attaches req.user and calls next() when Bearer token is valid', () => {
    const token = jwt.sign({ sub: 7 }, env.jwtSecret, { expiresIn: 900 });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const next = vi.fn();

    requireAuth(req, {}, next);

    expect(req.user).toEqual({ id: 7 });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('passes TOKEN_EXPIRED AppError when Bearer token is expired', () => {
    const token = jwt.sign({ sub: 7 }, env.jwtSecret, { expiresIn: -5 });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const next = vi.fn();

    requireAuth(req, {}, next);

    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(401);
    expect(err.code).toBe('TOKEN_EXPIRED');
  });

  it('passes INVALID_TOKEN AppError when Bearer token has invalid signature', () => {
    const token = jwt.sign({ sub: 7 }, 'wrong-secret', { expiresIn: 900 });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const next = vi.fn();

    requireAuth(req, {}, next);

    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(401);
    expect(err.code).toBe('INVALID_TOKEN');
  });
});
