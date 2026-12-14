import { createRequire } from 'module';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('./AppError');
const {
  ACCESS_TOKEN_EXPIRES_IN_SECONDS,
  signAccessToken,
  verifyAccessToken,
} = require('./jwt');

describe('shared/utils/jwt', () => {
  const originalSecret = env.jwtSecret;

  beforeEach(() => {
    env.jwtSecret = 'unit-test-jwt-secret';
  });

  afterEach(() => {
    env.jwtSecret = originalSecret;
  });

  it('signs a 15-minute HS256 token with user id in sub and verifies it', () => {
    const token = signAccessToken(42);
    const decoded = jwt.decode(token);

    expect(decoded.sub).toBe(42);
    expect(decoded.exp - decoded.iat).toBe(ACCESS_TOKEN_EXPIRES_IN_SECONDS);
    expect(verifyAccessToken(token)).toBe(42);
  });

  it('throws 401 TOKEN_EXPIRED when token is expired', () => {
    const expiredToken = jwt.sign({ sub: 1 }, env.jwtSecret, { expiresIn: -1 });

    try {
      verifyAccessToken(expiredToken);
      expect.unreachable('Expected verifyAccessToken to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect(err.status).toBe(401);
      expect(err.code).toBe('TOKEN_EXPIRED');
    }
  });

  it('throws 401 INVALID_TOKEN when token signature is invalid or sub is invalid', () => {
    const wrongSecretToken = jwt.sign({ sub: 1 }, 'wrong-secret', { expiresIn: 900 });
    const invalidSubToken = jwt.sign({ sub: 'abc' }, env.jwtSecret, { expiresIn: 900 });
    const zeroSubToken = jwt.sign({ sub: 0 }, env.jwtSecret, { expiresIn: 900 });

    for (const badToken of [
      'not-a-jwt',
      wrongSecretToken,
      invalidSubToken,
      zeroSubToken,
    ]) {
      try {
        verifyAccessToken(badToken);
        expect.unreachable('Expected verifyAccessToken to throw');
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect(err.status).toBe(401);
        expect(err.code).toBe('INVALID_TOKEN');
      }
    }
  });

  it('throws 500 INTERNAL_ERROR when JWT_SECRET is not configured', () => {
    env.jwtSecret = '';

    expect(() => signAccessToken(1)).toThrowError('JWT_SECRET is not configured');
    expect(() => verifyAccessToken('anything')).toThrowError('JWT_SECRET is not configured');
  });
});
