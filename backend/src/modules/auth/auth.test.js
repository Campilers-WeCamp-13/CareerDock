import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../../app');
const env = require('../../shared/config/env');
const prisma = require('../../shared/config/prisma');
const authValidation = require('./auth.validation');
const authService = require('./auth.service');

describe('auth.validation', () => {
  it('normalizes username and fullName while preserving password whitespace', () => {
    const result = authValidation.validateRegisterBody({
      fullName: '  Nguyen Minh Anh  ',
      username: '  Thao_Nguyen ',
      password: '  CareerDock#26  ',
    });

    expect(result).toEqual({
      fullName: 'Nguyen Minh Anh',
      username: 'thao_nguyen',
      password: '  CareerDock#26  ',
    });
  });

  it('throws 400 VALIDATION_ERROR when register fields are invalid', () => {
    expect(() =>
      authValidation.validateRegisterBody({
        fullName: 'A',
        username: 'bad name!',
        password: '123',
      })
    ).toThrowError('Some fields are invalid');
  });

  it('throws 400 VALIDATION_ERROR when register payload is null or exceeds max lengths', () => {
    expect(() => authValidation.validateRegisterBody(null)).toThrowError(
      'Some fields are invalid'
    );

    try {
      authValidation.validateRegisterBody({
        fullName: 'a'.repeat(101),
        username: 'b'.repeat(31),
        password: 'c'.repeat(73),
      });
      expect.unreachable('Expected validation to throw');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
      expect(err.errors.map((item) => item.field)).toEqual([
        'fullName',
        'username',
        'password',
      ]);
    }
  });

  it('normalizes login username and throws 400 VALIDATION_ERROR for null or missing fields', () => {
    expect(
      authValidation.validateLoginBody({
        username: '  Thao_Nguyen ',
        password: '  CareerDock#26  ',
      })
    ).toEqual({
      username: 'thao_nguyen',
      password: '  CareerDock#26  ',
    });

    for (const badBody of [null, [], {}]) {
      try {
        authValidation.validateLoginBody(badBody);
        expect.unreachable('Expected validation to throw');
      } catch (err) {
        expect(err.status).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
        expect(err.errors.map((item) => item.field)).toEqual(['username', 'password']);
      }
    }
  });
});

describe('auth routes & service', () => {
  const originalSecret = env.jwtSecret;
  const originalNodeEnv = env.nodeEnv;

  beforeEach(() => {
    vi.clearAllMocks();
    env.jwtSecret = 'unit-test-jwt-secret';
    env.nodeEnv = 'test';
  });

  afterEach(() => {
    env.jwtSecret = originalSecret;
    env.nodeEnv = originalNodeEnv;
  });

  it('POST /api/auth/register returns 201 and public user without passwordHash', async () => {
    const createdAt = new Date('2026-12-12T00:00:00Z');
    const createSpy = vi.spyOn(prisma.user, 'create').mockResolvedValueOnce({
      id: 1,
      fullName: 'Nguyen Minh Anh',
      username: 'thao_nguyen',
      createdAt,
    });

    const res = await request(app).post('/api/auth/register').send({
      fullName: '  Nguyen Minh Anh  ',
      username: '  Thao_Nguyen ',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: 1,
      fullName: 'Nguyen Minh Anh',
      username: 'thao_nguyen',
      createdAt: createdAt.toISOString(),
    });
    expect(res.body).not.toHaveProperty('password');
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(res.body).not.toHaveProperty('accessToken');

    expect(createSpy).toHaveBeenCalledTimes(1);
    const callArg = createSpy.mock.calls[0][0];
    expect(callArg.data.fullName).toBe('Nguyen Minh Anh');
    expect(callArg.data.username).toBe('thao_nguyen');
    expect(callArg.data.passwordHash).not.toBe('CareerDock#26');
    expect(await bcrypt.compare('CareerDock#26', callArg.data.passwordHash)).toBe(true);
    expect(callArg.select).toEqual({
      id: true,
      fullName: true,
      username: true,
      createdAt: true,
    });
  });

  it('POST /api/auth/register returns 400 with field errors for invalid body', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'A',
      username: '!!',
      password: 'short',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors).toHaveLength(3);
  });

  it('POST /api/auth/register returns 409 USERNAME_TAKEN when username already exists', async () => {
    const duplicateError = new Error('Unique constraint failed on username');
    duplicateError.code = 'P2002';
    vi.spyOn(prisma.user, 'create').mockRejectedValueOnce(duplicateError);

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Nguyen Minh Anh',
      username: 'Thao_Nguyen',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'USERNAME_TAKEN',
      message: 'This username is already registered',
    });
  });

  it('POST /api/auth/register returns 500 when database throws an unexpected error', async () => {
    vi.spyOn(prisma.user, 'create').mockRejectedValueOnce(new Error('Connection lost'));

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Nguyen Minh Anh',
      username: 'thao_nguyen',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(500);
    expect(res.body.code).toBe('INTERNAL_ERROR');
  });

  it('GET /api/auth/me returns 401 without Authorization header', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });

  it('POST /api/auth/login returns 200, sets HttpOnly refreshToken cookie, and stores hashed token', async () => {
    const passwordHash = await bcrypt.hash('CareerDock#26', 10);
    const findUniqueSpy = vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 1,
      passwordHash,
    });
    const refreshCreateSpy = vi.spyOn(prisma.refreshToken, 'create').mockResolvedValueOnce({
      id: 10,
    });

    const beforeMs = Date.now();
    const res = await request(app).post('/api/auth/login').send({
      username: '  Thao_Nguyen ',
      password: 'CareerDock#26',
    });

    expect(findUniqueSpy).toHaveBeenCalledWith({
      where: { username: 'thao_nguyen' },
      select: { id: true, passwordHash: true },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'Login successful',
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    expect(res.body).not.toHaveProperty('password');
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(res.body).not.toHaveProperty('refreshToken');

    const verified = jwt.verify(res.body.accessToken, env.jwtSecret);
    expect(verified.sub).toBe(1);
    expect(verified.exp - verified.iat).toBe(900);

    const setCookies = res.headers['set-cookie'];
    expect(Array.isArray(setCookies)).toBe(true);
    const refreshCookie = setCookies.find((cookie) => cookie.startsWith('refreshToken='));
    expect(refreshCookie).toBeTruthy();
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Path=/api/auth');
    expect(refreshCookie).toContain('SameSite=Lax');
    expect(refreshCookie).not.toContain('Secure');

    const rawRefreshToken = refreshCookie.split(';')[0].slice('refreshToken='.length);
    expect(rawRefreshToken).toMatch(/^[a-f0-9]{96}$/);

    expect(refreshCreateSpy).toHaveBeenCalledTimes(1);
    const createArg = refreshCreateSpy.mock.calls[0][0];
    expect(createArg.data.userId).toBe(1);
    expect(createArg.data.tokenHash).toBe(authService.hashRefreshToken(rawRefreshToken));
    expect(createArg.data.tokenHash).not.toBe(rawRefreshToken);

    const expectedMinExpiry = beforeMs + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000 - 5000;
    expect(createArg.data.expiresAt).toBeInstanceOf(Date);
    expect(createArg.data.expiresAt.getTime()).toBeGreaterThanOrEqual(expectedMinExpiry);
  });

  it('POST /api/auth/login marks refreshToken cookie Secure in production', async () => {
    env.nodeEnv = 'production';
    const passwordHash = await bcrypt.hash('CareerDock#26', 10);
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 1,
      passwordHash,
    });
    vi.spyOn(prisma.refreshToken, 'create').mockResolvedValueOnce({ id: 11 });

    const res = await request(app).post('/api/auth/login').send({
      username: 'thao_nguyen',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(200);
    const refreshCookie = res.headers['set-cookie'].find((cookie) =>
      cookie.startsWith('refreshToken=')
    );
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Secure');
  });

  it('POST /api/auth/login returns 400 VALIDATION_ERROR when credentials are missing', async () => {
    const refreshCreateSpy = vi.spyOn(prisma.refreshToken, 'create');

    const res = await request(app).post('/api/auth/login').send({ username: '' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors.map((item) => item.field)).toEqual(['username', 'password']);
    expect(refreshCreateSpy).not.toHaveBeenCalled();
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('POST /api/auth/login returns 401 INVALID_CREDENTIALS when username does not exist', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(null);
    const refreshCreateSpy = vi.spyOn(prisma.refreshToken, 'create');

    const res = await request(app).post('/api/auth/login').send({
      username: 'unknown_user',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid username or password',
    });
    expect(refreshCreateSpy).not.toHaveBeenCalled();
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('POST /api/auth/login returns 401 INVALID_CREDENTIALS when password is wrong', async () => {
    const passwordHash = await bcrypt.hash('CareerDock#26', 10);
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 1,
      passwordHash,
    });
    const refreshCreateSpy = vi.spyOn(prisma.refreshToken, 'create');

    const res = await request(app).post('/api/auth/login').send({
      username: 'thao_nguyen',
      password: 'WrongPassword#99',
    });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid username or password',
    });
    expect(refreshCreateSpy).not.toHaveBeenCalled();
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('GET /api/auth/me returns 200 and public user when Bearer token is valid', async () => {
    const createdAt = new Date('2026-12-12T00:00:00Z');
    const findUniqueSpy = vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 1,
      fullName: 'Nguyen Minh Anh',
      username: 'thao_nguyen',
      createdAt,
    });
    const token = jwt.sign({ sub: 1 }, env.jwtSecret, { expiresIn: 900 });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 1,
      fullName: 'Nguyen Minh Anh',
      username: 'thao_nguyen',
      createdAt: createdAt.toISOString(),
    });
    expect(findUniqueSpy).toHaveBeenCalledWith({
      where: { id: 1 },
      select: {
        id: true,
        fullName: true,
        username: true,
        createdAt: true,
      },
    });
  });

  it('GET /api/auth/me returns 401 TOKEN_EXPIRED when Bearer token is expired', async () => {
    const expiredToken = jwt.sign({ sub: 1 }, env.jwtSecret, { expiresIn: -1 });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'TOKEN_EXPIRED',
      message: 'Your session has expired. Please log in again',
    });
  });

  it('GET /api/auth/me returns 401 INVALID_TOKEN when Bearer token signature is invalid', async () => {
    const badToken = jwt.sign({ sub: 1 }, 'wrong-secret', { expiresIn: 900 });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${badToken}`);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_TOKEN',
      message: 'Invalid access token',
    });
  });

  it('GET /api/auth/me returns 404 NOT_FOUND when authenticated user does not exist', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(null);
    const token = jwt.sign({ sub: 999 }, env.jwtSecret, { expiresIn: 900 });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      code: 'NOT_FOUND',
      message: 'User not found',
    });
  });

  it('getCurrentUser queries prisma.user.findUnique without passwordHash', async () => {
    const mockUser = {
      id: 1,
      fullName: 'Nguyen Minh Anh',
      username: 'thao_nguyen',
      createdAt: new Date('2026-12-12T00:00:00Z'),
    };
    const findUniqueSpy = vi
      .spyOn(prisma.user, 'findUnique')
      .mockResolvedValueOnce(mockUser);

    const user = await authService.getCurrentUser(1);

    expect(findUniqueSpy).toHaveBeenCalledWith({
      where: { id: 1 },
      select: {
        id: true,
        fullName: true,
        username: true,
        createdAt: true,
      },
    });
    expect(user).toEqual(mockUser);
  });

  it('POST /api/auth/refresh rotates refreshToken cookie and returns a new accessToken', async () => {
    const oldRawToken = 'a'.repeat(96);
    const oldTokenHash = authService.hashRefreshToken(oldRawToken);
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000);

    const findUniqueSpy = vi.spyOn(prisma.refreshToken, 'findUnique').mockResolvedValueOnce({
      id: 10,
      userId: 1,
      expiresAt: futureExpiry,
      revokedAt: null,
    });
    const txSpy = vi
      .spyOn(prisma, '$transaction')
      .mockImplementationOnce(async (callback) => callback(prisma));
    const updateManySpy = vi
      .spyOn(prisma.refreshToken, 'updateMany')
      .mockResolvedValueOnce({ count: 1 });
    const createSpy = vi.spyOn(prisma.refreshToken, 'create').mockResolvedValueOnce({ id: 11 });

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`theme=dark`, `refreshToken=${encodeURIComponent(oldRawToken)}`]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'Token refreshed',
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 900,
    });

    const verified = jwt.verify(res.body.accessToken, env.jwtSecret);
    expect(verified.sub).toBe(1);

    expect(findUniqueSpy).toHaveBeenCalledWith({
      where: { tokenHash: oldTokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        revokedAt: true,
      },
    });
    expect(txSpy).toHaveBeenCalledTimes(1);
    expect(updateManySpy).toHaveBeenCalledWith({
      where: {
        id: 10,
        revokedAt: null,
        expiresAt: { gt: expect.any(Date) },
      },
      data: { revokedAt: expect.any(Date) },
    });

    const refreshCookie = res.headers['set-cookie'].find((cookie) =>
      cookie.startsWith('refreshToken=')
    );
    expect(refreshCookie).toBeTruthy();
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Path=/api/auth');
    expect(refreshCookie).toContain('SameSite=Lax');

    const rotatedRawToken = refreshCookie.split(';')[0].slice('refreshToken='.length);
    expect(rotatedRawToken).toMatch(/^[a-f0-9]{96}$/);
    expect(rotatedRawToken).not.toBe(oldRawToken);
    expect(createSpy).toHaveBeenCalledWith({
      data: {
        userId: 1,
        tokenHash: authService.hashRefreshToken(rotatedRawToken),
        expiresAt: expect.any(Date),
      },
    });
  });

  it('POST /api/auth/refresh returns 401 AUTHENTICATION_REQUIRED when cookie is missing', async () => {
    const findUniqueSpy = vi.spyOn(prisma.refreshToken, 'findUnique');

    const res = await request(app).post('/api/auth/refresh');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Authentication required',
    });
    expect(findUniqueSpy).not.toHaveBeenCalled();

    const clearedCookie = res.headers['set-cookie'].find((cookie) =>
      cookie.startsWith('refreshToken=;')
    );
    expect(clearedCookie).toBeTruthy();
  });

  it('POST /api/auth/refresh returns 401 INVALID_TOKEN when token does not exist', async () => {
    vi.spyOn(prisma.refreshToken, 'findUnique').mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=unknown-token']);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_TOKEN',
      message: 'Invalid refresh token',
    });
    expect(
      res.headers['set-cookie'].some((cookie) => cookie.startsWith('refreshToken=;'))
    ).toBe(true);
  });

  it('POST /api/auth/refresh revokes all active user tokens on revoked token reuse', async () => {
    vi.spyOn(prisma.refreshToken, 'findUnique').mockResolvedValueOnce({
      id: 10,
      userId: 7,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      revokedAt: new Date('2026-12-14T00:00:00Z'),
    });
    const updateManySpy = vi
      .spyOn(prisma.refreshToken, 'updateMany')
      .mockResolvedValueOnce({ count: 2 });

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=reused-token']);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_TOKEN',
      message: 'Invalid refresh token',
    });
    expect(updateManySpy).toHaveBeenCalledWith({
      where: { userId: 7, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('POST /api/auth/refresh returns 401 TOKEN_EXPIRED when refresh token is expired', async () => {
    vi.spyOn(prisma.refreshToken, 'findUnique').mockResolvedValueOnce({
      id: 10,
      userId: 1,
      expiresAt: new Date(Date.now() - 1000),
      revokedAt: null,
    });
    const updateManySpy = vi
      .spyOn(prisma.refreshToken, 'updateMany')
      .mockResolvedValueOnce({ count: 1 });

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=expired-token']);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'TOKEN_EXPIRED',
      message: 'Your session has expired. Please log in again',
    });
    expect(updateManySpy).toHaveBeenCalledWith({
      where: { id: 10, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('POST /api/auth/refresh handles concurrent rotation race by revoking active sessions', async () => {
    vi.spyOn(prisma.refreshToken, 'findUnique').mockResolvedValueOnce({
      id: 10,
      userId: 5,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      revokedAt: null,
    });
    vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (callback) => callback(prisma));
    const updateManySpy = vi
      .spyOn(prisma.refreshToken, 'updateMany')
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=raced-token']);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_TOKEN',
      message: 'Invalid refresh token',
    });
    expect(updateManySpy).toHaveBeenNthCalledWith(2, {
      where: { userId: 5, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('POST /api/auth/logout revokes refresh token in DB and clears HttpOnly cookie', async () => {
    const rawToken = 'b'.repeat(96);
    const updateManySpy = vi
      .spyOn(prisma.refreshToken, 'updateMany')
      .mockResolvedValueOnce({ count: 1 });

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [`refreshToken=${rawToken}`]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Logout successful' });
    expect(updateManySpy).toHaveBeenCalledWith({
      where: {
        tokenHash: authService.hashRefreshToken(rawToken),
        revokedAt: null,
      },
      data: { revokedAt: expect.any(Date) },
    });

    const clearedCookie = res.headers['set-cookie'].find((cookie) =>
      cookie.startsWith('refreshToken=;')
    );
    expect(clearedCookie).toBeTruthy();
    expect(clearedCookie).toContain('HttpOnly');
    expect(clearedCookie).toContain('Path=/api/auth');
    expect(clearedCookie).toContain('SameSite=Lax');
  });

  it('POST /api/auth/logout is idempotent when refreshToken cookie is missing', async () => {
    const updateManySpy = vi.spyOn(prisma.refreshToken, 'updateMany');

    const res = await request(app).post('/api/auth/logout');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Logout successful' });
    expect(updateManySpy).not.toHaveBeenCalled();
    expect(
      res.headers['set-cookie'].some((cookie) => cookie.startsWith('refreshToken=;'))
    ).toBe(true);
  });
});
