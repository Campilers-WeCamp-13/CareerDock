import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../../app');
const env = require('../../shared/config/env');
const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');
const mailer = require('../../shared/utils/mailer');
const authValidation = require('./auth.validation');
const authService = require('./auth.service');

describe('auth.validation', () => {
  it('normalizes email and fullName while preserving password whitespace', () => {
    const result = authValidation.validateRegisterBody({
      fullName: '  Nguyen Minh Anh  ',
      email: '  Anh.Nguyen@Example.COM ',
      password: '  CareerDock#26  ',
    });

    expect(result).toEqual({
      fullName: 'Nguyen Minh Anh',
      email: 'anh.nguyen@example.com',
      password: '  CareerDock#26  ',
    });
  });

  it('throws 400 VALIDATION_ERROR when register fields are invalid', () => {
    expect(() =>
      authValidation.validateRegisterBody({
        fullName: 'A',
        email: 'not-an-email',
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
        email: `${'b'.repeat(250)}@example.com`,
        password: 'c'.repeat(73),
      });
      expect.unreachable('Expected validation to throw');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
      expect(err.errors.map((item) => item.field)).toEqual([
        'fullName',
        'email',
        'password',
      ]);
    }
  });

  it('normalizes verify-email input and rejects invalid OTP codes', () => {
    expect(
      authValidation.validateVerifyEmailBody({
        email: '  Anh@Example.com ',
        code: ' 123456 ',
      })
    ).toEqual({
      email: 'anh@example.com',
      code: '123456',
    });

    for (const badCode of ['', '12345', '1234567', '12ab56', null]) {
      try {
        authValidation.validateVerifyEmailBody({ email: 'anh@example.com', code: badCode });
        expect.unreachable('Expected validation to throw');
      } catch (err) {
        expect(err.status).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
        expect(err.errors.map((item) => item.field)).toEqual(['code']);
      }
    }
  });

  it('normalizes resend-verification email and rejects invalid values', () => {
    expect(
      authValidation.validateResendVerificationBody({ email: '  Anh@Example.COM ' })
    ).toEqual({ email: 'anh@example.com' });

    try {
      authValidation.validateResendVerificationBody({ email: 'bad' });
      expect.unreachable('Expected validation to throw');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
      expect(err.errors.map((item) => item.field)).toEqual(['email']);
    }
  });

  it('validates forgot-password, verify-otp, and reset payloads', () => {
    expect(authValidation.validateForgotPasswordBody({ email: '  Anh@Example.COM ' })).toEqual({
      email: 'anh@example.com',
    });

    expect(
      authValidation.validateVerifyResetOtpBody({ email: '  Anh@Example.COM ', code: ' 654321 ' })
    ).toEqual({
      email: 'anh@example.com',
      code: '654321',
    });

    expect(
      authValidation.validateResetPasswordBody({
        resetToken: '  abc123  ',
        newPassword: '  NewPass#26  ',
        confirmPassword: '  NewPass#26  ',
      })
    ).toEqual({
      resetToken: 'abc123',
      newPassword: '  NewPass#26  ',
      confirmPassword: '  NewPass#26  ',
    });

    try {
      authValidation.validateResetPasswordBody({
        resetToken: ' ',
        newPassword: 'short',
        confirmPassword: 'other',
      });
      expect.unreachable('Expected validation to throw');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
      expect(err.errors.map((item) => item.field)).toEqual([
        'resetToken',
        'newPassword',
        'confirmPassword',
      ]);
    }
  });

  it('throws 400 VALIDATION_ERROR when register password fails complexity policy', () => {
    for (const weakPassword of [
      'alllowercase1!',
      'ALLUPPERCASE1!',
      'NoNumbersHere!',
      'NoSpecialChar1',
      'SpaceIsNotSpec1 ',
    ]) {
      try {
        authValidation.validateRegisterBody({
          fullName: 'Nguyen Minh Anh',
          email: 'anh@example.com',
          password: weakPassword,
        });
        expect.unreachable('Expected validation to throw');
      } catch (err) {
        expect(err.status).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
        expect(err.errors.map((item) => item.field)).toEqual(['password']);
      }
    }
  });

  it('validates update-me payloads for fullName, password rules, and NO_CHANGES', () => {
    for (const emptyBody of [null, [], {}, { fullName: undefined, newPassword: '' }]) {
      try {
        authValidation.validateUpdateMeBody(emptyBody);
        expect.unreachable('Expected validation to throw');
      } catch (err) {
        expect(err.status).toBe(400);
        expect(err.code).toBe('NO_CHANGES');
      }
    }

    expect(
      authValidation.validateUpdateMeBody({
        fullName: '  Tran Gia Bao  ',
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      })
    ).toEqual({
      fullName: 'Tran Gia Bao',
    });

    expect(
      authValidation.validateUpdateMeBody({
        fullName: '  Tran Gia Bao  ',
        currentPassword: '  OldPass#26  ',
        newPassword: '  NewPass#27  ',
        confirmPassword: '  NewPass#27  ',
      })
    ).toEqual({
      fullName: 'Tran Gia Bao',
      currentPassword: '  OldPass#26  ',
      newPassword: '  NewPass#27  ',
      confirmPassword: '  NewPass#27  ',
    });

    try {
      authValidation.validateUpdateMeBody({
        fullName: 'A',
        newPassword: 'weak',
        confirmPassword: 'other',
      });
      expect.unreachable('Expected validation to throw');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
      expect(err.errors.map((item) => item.field)).toEqual([
        'fullName',
        'currentPassword',
        'newPassword',
        'confirmPassword',
      ]);
    }
  });

  it('normalizes login email and throws 400 VALIDATION_ERROR for null or missing fields', () => {
    expect(
      authValidation.validateLoginBody({
        email: '  Anh.Nguyen@Example.COM ',
        password: '  CareerDock#26  ',
      })
    ).toEqual({
      email: 'anh.nguyen@example.com',
      password: '  CareerDock#26  ',
    });

    for (const badBody of [null, [], {}]) {
      try {
        authValidation.validateLoginBody(badBody);
        expect.unreachable('Expected validation to throw');
      } catch (err) {
        expect(err.status).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
        expect(err.errors.map((item) => item.field)).toEqual(['email', 'password']);
      }
    }
  });
});

describe('auth routes & service', () => {
  const originalSecret = env.jwtSecret;
  const originalNodeEnv = env.nodeEnv;
  const originalOtpTtl = env.emailOtpTtlMinutes;
  const originalResendCooldown = env.emailResendCooldownSeconds;
  const originalMaxAttempts = env.emailOtpMaxAttempts;

  beforeEach(() => {
    vi.clearAllMocks();
    env.jwtSecret = 'unit-test-jwt-secret';
    env.nodeEnv = 'test';
    env.emailOtpTtlMinutes = 10;
    env.emailResendCooldownSeconds = 60;
    env.emailOtpMaxAttempts = 5;
  });

  afterEach(() => {
    env.jwtSecret = originalSecret;
    env.nodeEnv = originalNodeEnv;
    env.emailOtpTtlMinutes = originalOtpTtl;
    env.emailResendCooldownSeconds = originalResendCooldown;
    env.emailOtpMaxAttempts = originalMaxAttempts;
  });

  it('POST /api/auth/register sends OTP, upserts pending registration, and returns 202', async () => {
    const userFindSpy = vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(null);
    const pendingFindSpy = vi
      .spyOn(prisma.pendingRegistration, 'findUnique')
      .mockResolvedValueOnce(null);
    const sendOtpSpy = vi.spyOn(mailer, 'sendVerificationOtpEmail').mockResolvedValueOnce();
    const upsertSpy = vi.spyOn(prisma.pendingRegistration, 'upsert').mockResolvedValueOnce({
      id: 1,
    });
    const userCreateSpy = vi.spyOn(prisma.user, 'create');

    const res = await request(app).post('/api/auth/register').send({
      fullName: '  Nguyen Minh Anh  ',
      email: '  Anh@Example.COM ',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(202);
    expect(res.body).toEqual({
      message: 'Verification code sent to your email',
      email: 'anh@example.com',
      expiresIn: 600,
      resendAfter: 60,
    });
    expect(userFindSpy).toHaveBeenCalledWith({
      where: { email: 'anh@example.com' },
      select: { id: true },
    });
    expect(pendingFindSpy).toHaveBeenCalledWith({
      where: { email: 'anh@example.com' },
      select: { id: true, lastSentAt: true },
    });
    expect(userCreateSpy).not.toHaveBeenCalled();

    expect(sendOtpSpy).toHaveBeenCalledTimes(1);
    const mailArg = sendOtpSpy.mock.calls[0][0];
    expect(mailArg.to).toBe('anh@example.com');
    expect(mailArg.fullName).toBe('Nguyen Minh Anh');
    expect(mailArg.otp).toMatch(/^\d{6}$/);
    expect(mailArg.expiresInMinutes).toBe(10);

    expect(upsertSpy).toHaveBeenCalledTimes(1);
    const upsertArg = upsertSpy.mock.calls[0][0];
    expect(upsertArg.where).toEqual({ email: 'anh@example.com' });
    expect(upsertArg.create.codeHash).toBe(
      authService.hashVerificationCode('anh@example.com', mailArg.otp)
    );
    expect(upsertArg.create.codeHash).not.toBe(mailArg.otp);
    expect(upsertArg.create.passwordHash).not.toBe('CareerDock#26');
    expect(await bcrypt.compare('CareerDock#26', upsertArg.create.passwordHash)).toBe(true);
    expect(upsertArg.create.attempts).toBe(0);
  });

  it('POST /api/auth/register returns 400 with field errors for invalid body', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'A',
      email: 'bad-email',
      password: 'short',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors).toHaveLength(3);
  });

  it('POST /api/auth/register returns 409 EMAIL_TAKEN when email already exists in users', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({ id: 5 });
    const sendOtpSpy = vi.spyOn(mailer, 'sendVerificationOtpEmail');

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Nguyen Minh Anh',
      email: 'Anh@Example.com',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'EMAIL_TAKEN',
      message: 'This email is already registered',
    });
    expect(sendOtpSpy).not.toHaveBeenCalled();
  });

  it('POST /api/auth/register returns 429 TOO_MANY_REQUESTS inside resend cooldown window', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce({
      id: 1,
      lastSentAt: new Date(Date.now() - 10 * 1000),
    });
    const sendOtpSpy = vi.spyOn(mailer, 'sendVerificationOtpEmail');

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Nguyen Minh Anh',
      email: 'anh@example.com',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(429);
    expect(res.body.code).toBe('TOO_MANY_REQUESTS');
    expect(sendOtpSpy).not.toHaveBeenCalled();
  });

  it('POST /api/auth/register returns 502 and does not upsert when email provider fails', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(mailer, 'sendVerificationOtpEmail').mockRejectedValueOnce(
      new AppError(502, 'EMAIL_SEND_FAILED', 'Unable to send verification email. Please try again')
    );
    const upsertSpy = vi.spyOn(prisma.pendingRegistration, 'upsert');

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Nguyen Minh Anh',
      email: 'anh@example.com',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(502);
    expect(res.body.code).toBe('EMAIL_SEND_FAILED');
    expect(upsertSpy).not.toHaveBeenCalled();
  });

  it('POST /api/auth/verify-email creates user, deletes pending record, and returns 201', async () => {
    const email = 'anh@example.com';
    const otp = '482913';
    const codeHash = authService.hashVerificationCode(email, otp);
    const createdAt = new Date('2026-12-19T13:00:00Z');
    const pendingRecord = {
      id: 9,
      email,
      fullName: 'Nguyen Minh Anh',
      passwordHash: 'hashed-password',
      codeHash,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      attempts: 0,
      lastSentAt: new Date(Date.now() - 10 * 1000),
    };

    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce(pendingRecord);
    vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (callback) => callback(prisma));
    const deleteManySpy = vi
      .spyOn(prisma.pendingRegistration, 'deleteMany')
      .mockResolvedValueOnce({ count: 1 });
    const createSpy = vi.spyOn(prisma.user, 'create').mockResolvedValueOnce({
      id: 1,
      fullName: 'Nguyen Minh Anh',
      email,
      createdAt,
    });

    const res = await request(app).post('/api/auth/verify-email').send({
      email: '  Anh@Example.COM ',
      code: ' 482913 ',
    });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: 1,
      fullName: 'Nguyen Minh Anh',
      email,
      createdAt: createdAt.toISOString(),
    });
    expect(deleteManySpy).toHaveBeenCalledWith({
      where: { id: 9, codeHash },
    });
    expect(createSpy).toHaveBeenCalledWith({
      data: {
        fullName: 'Nguyen Minh Anh',
        email,
        passwordHash: 'hashed-password',
        emailVerifiedAt: expect.any(Date),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        createdAt: true,
      },
    });
  });

  it('POST /api/auth/verify-email returns 400 and increments attempts on wrong code', async () => {
    const email = 'anh@example.com';
    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce({
      id: 9,
      email,
      fullName: 'Nguyen Minh Anh',
      passwordHash: 'hashed-password',
      codeHash: authService.hashVerificationCode(email, '111111'),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      attempts: 1,
    });
    const updateSpy = vi
      .spyOn(prisma.pendingRegistration, 'update')
      .mockResolvedValueOnce({ id: 9, attempts: 2 });

    const res = await request(app).post('/api/auth/verify-email').send({
      email,
      code: '999999',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_VERIFICATION_CODE');
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: 9 },
      data: { attempts: { increment: 1 } },
    });
  });

  it('POST /api/auth/verify-email returns 400 VERIFICATION_EXPIRED when OTP expired', async () => {
    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce({
      id: 9,
      email: 'anh@example.com',
      codeHash: authService.hashVerificationCode('anh@example.com', '123456'),
      expiresAt: new Date(Date.now() - 1000),
      attempts: 0,
    });

    const res = await request(app).post('/api/auth/verify-email').send({
      email: 'anh@example.com',
      code: '123456',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VERIFICATION_EXPIRED');
  });

  it('POST /api/auth/verify-email returns 400 VERIFICATION_MAX_ATTEMPTS when limit reached', async () => {
    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce({
      id: 9,
      email: 'anh@example.com',
      codeHash: authService.hashVerificationCode('anh@example.com', '123456'),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      attempts: 5,
    });

    const res = await request(app).post('/api/auth/verify-email').send({
      email: 'anh@example.com',
      code: '123456',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VERIFICATION_MAX_ATTEMPTS');
  });

  it('POST /api/auth/verify-email returns 400 INVALID_VERIFICATION_CODE when no pending record exists', async () => {
    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce(null);

    const res = await request(app).post('/api/auth/verify-email').send({
      email: 'missing@example.com',
      code: '123456',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_VERIFICATION_CODE');
  });

  it('POST /api/auth/verify-email returns 409 EMAIL_TAKEN and deletes pending on unique race', async () => {
    const email = 'anh@example.com';
    const codeHash = authService.hashVerificationCode(email, '123456');
    const duplicateError = new Error('Unique constraint failed on email');
    duplicateError.code = 'P2002';

    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce({
      id: 9,
      email,
      fullName: 'Nguyen Minh Anh',
      passwordHash: 'hashed-password',
      codeHash,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      attempts: 0,
    });
    vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (callback) => callback(prisma));
    const deleteManySpy = vi
      .spyOn(prisma.pendingRegistration, 'deleteMany')
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 });
    vi.spyOn(prisma.user, 'create').mockRejectedValueOnce(duplicateError);

    const res = await request(app).post('/api/auth/verify-email').send({
      email,
      code: '123456',
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_TAKEN');
    expect(deleteManySpy).toHaveBeenCalledTimes(2);
  });

  it('POST /api/auth/resend-verification sends new OTP, resets attempts, and returns 200', async () => {
    const email = 'anh@example.com';
    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce({
      id: 9,
      email,
      fullName: 'Nguyen Minh Anh',
      attempts: 3,
      lastSentAt: new Date(Date.now() - 120 * 1000),
    });
    const sendOtpSpy = vi.spyOn(mailer, 'sendVerificationOtpEmail').mockResolvedValueOnce();
    const updateSpy = vi
      .spyOn(prisma.pendingRegistration, 'update')
      .mockResolvedValueOnce({ id: 9 });

    const res = await request(app).post('/api/auth/resend-verification').send({
      email: '  Anh@Example.COM ',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'Verification code resent to your email',
      email,
      expiresIn: 600,
      resendAfter: 60,
    });
    expect(sendOtpSpy).toHaveBeenCalledTimes(1);
    const otp = sendOtpSpy.mock.calls[0][0].otp;
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: 9 },
      data: {
        codeHash: authService.hashVerificationCode(email, otp),
        expiresAt: expect.any(Date),
        attempts: 0,
        lastSentAt: expect.any(Date),
      },
    });
  });

  it('POST /api/auth/resend-verification returns 404 when no pending registration exists', async () => {
    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce(null);
    const sendOtpSpy = vi.spyOn(mailer, 'sendVerificationOtpEmail');

    const res = await request(app).post('/api/auth/resend-verification').send({
      email: 'missing@example.com',
    });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      code: 'NOT_FOUND',
      message: 'No pending registration found for this email',
    });
    expect(sendOtpSpy).not.toHaveBeenCalled();
  });

  it('POST /api/auth/resend-verification returns 429 inside cooldown window', async () => {
    vi.spyOn(prisma.pendingRegistration, 'findUnique').mockResolvedValueOnce({
      id: 9,
      email: 'anh@example.com',
      fullName: 'Nguyen Minh Anh',
      lastSentAt: new Date(Date.now() - 15 * 1000),
    });
    const sendOtpSpy = vi.spyOn(mailer, 'sendVerificationOtpEmail');

    const res = await request(app).post('/api/auth/resend-verification').send({
      email: 'anh@example.com',
    });

    expect(res.status).toBe(429);
    expect(res.body.code).toBe('TOO_MANY_REQUESTS');
    expect(sendOtpSpy).not.toHaveBeenCalled();
  });

  it('POST /api/auth/resend-verification returns 400 when email is invalid', async () => {
    const res = await request(app).post('/api/auth/resend-verification').send({ email: 'bad' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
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
      email: '  Anh@Example.COM ',
      password: 'CareerDock#26',
    });

    expect(findUniqueSpy).toHaveBeenCalledWith({
      where: { email: 'anh@example.com' },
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
      email: 'anh@example.com',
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

    const res = await request(app).post('/api/auth/login').send({ email: '' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors.map((item) => item.field)).toEqual(['email', 'password']);
    expect(refreshCreateSpy).not.toHaveBeenCalled();
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('POST /api/auth/login returns 401 INVALID_CREDENTIALS when email does not exist', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(null);
    const refreshCreateSpy = vi.spyOn(prisma.refreshToken, 'create');

    const res = await request(app).post('/api/auth/login').send({
      email: 'unknown@example.com',
      password: 'CareerDock#26',
    });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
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
      email: 'anh@example.com',
      password: 'WrongPassword#99',
    });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    });
    expect(refreshCreateSpy).not.toHaveBeenCalled();
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('GET /api/auth/me returns 200 and public user when Bearer token is valid', async () => {
    const createdAt = new Date('2026-12-12T00:00:00Z');
    const findUniqueSpy = vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 1,
      fullName: 'Nguyen Minh Anh',
      email: 'anh@example.com',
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
      email: 'anh@example.com',
      createdAt: createdAt.toISOString(),
    });
    expect(findUniqueSpy).toHaveBeenCalledWith({
      where: { id: 1 },
      select: {
        id: true,
        fullName: true,
        email: true,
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
      email: 'anh@example.com',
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
        email: true,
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

  it('POST /api/auth/forgot-password sends OTP, upserts passwordReset, and returns 200', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 7,
      fullName: 'Nguyen Minh Anh',
      email: 'anh@example.com',
    });
    vi.spyOn(prisma.passwordReset, 'findUnique').mockResolvedValueOnce(null);
    const sendOtpSpy = vi.spyOn(mailer, 'sendPasswordResetOtpEmail').mockResolvedValueOnce();
    const upsertSpy = vi.spyOn(prisma.passwordReset, 'upsert').mockResolvedValueOnce({ id: 3 });

    const res = await request(app).post('/api/auth/forgot-password').send({
      email: '  Anh@Example.COM ',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'Password reset code sent to your email',
      email: 'anh@example.com',
      expiresIn: 600,
      resendAfter: 60,
    });
    expect(sendOtpSpy).toHaveBeenCalledTimes(1);
    const otp = sendOtpSpy.mock.calls[0][0].otp;
    expect(otp).toMatch(/^\d{6}$/);

    expect(upsertSpy).toHaveBeenCalledTimes(1);
    const arg = upsertSpy.mock.calls[0][0];
    expect(arg.where).toEqual({ userId: 7 });
    expect(arg.create.codeHash).toBe(authService.hashResetCode('anh@example.com', otp));
    expect(arg.create.verifiedAt).toBeNull();
    expect(arg.create.resetTokenHash).toBeNull();
    expect(arg.update.verifiedAt).toBeNull();
    expect(arg.update.resetTokenHash).toBeNull();
  });

  it('POST /api/auth/forgot-password returns 404 USER_NOT_FOUND when email does not exist', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(null);
    const sendOtpSpy = vi.spyOn(mailer, 'sendPasswordResetOtpEmail');

    const res = await request(app).post('/api/auth/forgot-password').send({
      email: 'missing@example.com',
    });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      code: 'USER_NOT_FOUND',
      message: 'No account was found with this email.',
    });
    expect(sendOtpSpy).not.toHaveBeenCalled();
  });

  it('POST /api/auth/forgot-password returns 429 inside resend cooldown', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 7,
      fullName: 'Nguyen Minh Anh',
      email: 'anh@example.com',
    });
    vi.spyOn(prisma.passwordReset, 'findUnique').mockResolvedValueOnce({
      id: 3,
      lastSentAt: new Date(Date.now() - 10 * 1000),
    });
    const sendOtpSpy = vi.spyOn(mailer, 'sendPasswordResetOtpEmail');

    const res = await request(app).post('/api/auth/forgot-password').send({
      email: 'anh@example.com',
    });

    expect(res.status).toBe(429);
    expect(res.body.code).toBe('TOO_MANY_REQUESTS');
    expect(sendOtpSpy).not.toHaveBeenCalled();
  });

  it('POST /api/auth/forgot-password returns 502 and does not upsert when email send fails', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 7,
      fullName: 'Nguyen Minh Anh',
      email: 'anh@example.com',
    });
    vi.spyOn(prisma.passwordReset, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(mailer, 'sendPasswordResetOtpEmail').mockRejectedValueOnce(
      new AppError(502, 'EMAIL_SEND_FAILED', 'Unable to send verification email. Please try again')
    );
    const upsertSpy = vi.spyOn(prisma.passwordReset, 'upsert');

    const res = await request(app).post('/api/auth/forgot-password').send({
      email: 'anh@example.com',
    });

    expect(res.status).toBe(502);
    expect(res.body.code).toBe('EMAIL_SEND_FAILED');
    expect(upsertSpy).not.toHaveBeenCalled();
  });

  it('POST /api/auth/forgot-password/verify-otp confirms OTP and returns one-time resetToken', async () => {
    const email = 'anh@example.com';
    const otp = '654321';
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({ id: 7 });
    vi.spyOn(prisma.passwordReset, 'findUnique').mockResolvedValueOnce({
      id: 3,
      userId: 7,
      codeHash: authService.hashResetCode(email, otp),
      attempts: 0,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      verifiedAt: null,
      resetTokenHash: null,
    });
    const updateSpy = vi.spyOn(prisma.passwordReset, 'update').mockResolvedValueOnce({ id: 3 });

    const res = await request(app).post('/api/auth/forgot-password/verify-otp').send({
      email: '  Anh@Example.COM ',
      code: ' 654321 ',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'Verification code confirmed',
      resetToken: expect.stringMatching(/^[a-f0-9]{64}$/),
      expiresIn: 600,
    });
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: 3 },
      data: {
        verifiedAt: expect.any(Date),
        resetTokenHash: authService.hashResetToken(res.body.resetToken),
        expiresAt: expect.any(Date),
      },
    });
  });

  it('POST /api/auth/forgot-password/verify-otp rejects wrong code and increments attempts', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({ id: 7 });
    vi.spyOn(prisma.passwordReset, 'findUnique').mockResolvedValueOnce({
      id: 3,
      userId: 7,
      codeHash: authService.hashResetCode('anh@example.com', '111111'),
      attempts: 2,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      verifiedAt: null,
    });
    const updateSpy = vi.spyOn(prisma.passwordReset, 'update').mockResolvedValueOnce({ id: 3 });

    const res = await request(app).post('/api/auth/forgot-password/verify-otp').send({
      email: 'anh@example.com',
      code: '999999',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_VERIFICATION_CODE');
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { attempts: { increment: 1 } },
    });
  });

  it('POST /api/auth/forgot-password/verify-otp rejects expired, max-attempt, and already-verified OTP', async () => {
    vi.spyOn(prisma.user, 'findUnique')
      .mockResolvedValueOnce({ id: 7 })
      .mockResolvedValueOnce({ id: 7 })
      .mockResolvedValueOnce({ id: 7 });
    vi.spyOn(prisma.passwordReset, 'findUnique')
      .mockResolvedValueOnce({
        id: 3,
        expiresAt: new Date(Date.now() - 1000),
        attempts: 0,
        verifiedAt: null,
      })
      .mockResolvedValueOnce({
        id: 3,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        attempts: 5,
        verifiedAt: null,
      })
      .mockResolvedValueOnce({
        id: 3,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        attempts: 0,
        verifiedAt: new Date(),
      });

    const expiredRes = await request(app)
      .post('/api/auth/forgot-password/verify-otp')
      .send({ email: 'anh@example.com', code: '123456' });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.code).toBe('VERIFICATION_EXPIRED');

    const maxRes = await request(app)
      .post('/api/auth/forgot-password/verify-otp')
      .send({ email: 'anh@example.com', code: '123456' });
    expect(maxRes.status).toBe(400);
    expect(maxRes.body.code).toBe('VERIFICATION_MAX_ATTEMPTS');

    const replayedRes = await request(app)
      .post('/api/auth/forgot-password/verify-otp')
      .send({ email: 'anh@example.com', code: '123456' });
    expect(replayedRes.status).toBe(400);
    expect(replayedRes.body.code).toBe('INVALID_VERIFICATION_CODE');
  });

  it('POST /api/auth/forgot-password/reset updates password, deletes reset row, and revokes all refresh tokens', async () => {
    const rawToken = 'f'.repeat(64);
    const tokenHash = authService.hashResetToken(rawToken);
    vi.spyOn(prisma.passwordReset, 'findUnique').mockResolvedValueOnce({
      id: 3,
      userId: 7,
      verifiedAt: new Date(),
      resetTokenHash: tokenHash,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });
    vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (callback) => callback(prisma));
    const deleteManySpy = vi
      .spyOn(prisma.passwordReset, 'deleteMany')
      .mockResolvedValueOnce({ count: 1 });
    const userUpdateSpy = vi.spyOn(prisma.user, 'update').mockResolvedValueOnce({ id: 7 });
    const revokeSpy = vi
      .spyOn(prisma.refreshToken, 'updateMany')
      .mockResolvedValueOnce({ count: 2 });

    const res = await request(app).post('/api/auth/forgot-password/reset').send({
      resetToken: rawToken,
      newPassword: 'NewPassword#26',
      confirmPassword: 'NewPassword#26',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'Password reset successfully. Please sign in.',
    });
    expect(deleteManySpy).toHaveBeenCalledWith({
      where: { id: 3, resetTokenHash: tokenHash },
    });
    const updatedHash = userUpdateSpy.mock.calls[0][0].data.passwordHash;
    expect(updatedHash).not.toBe('NewPassword#26');
    expect(await bcrypt.compare('NewPassword#26', updatedHash)).toBe(true);
    expect(revokeSpy).toHaveBeenCalledWith({
      where: { userId: 7, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('POST /api/auth/forgot-password/reset rejects invalid, expired, unverified, and raced reset tokens', async () => {
    const rawToken = 'e'.repeat(64);
    const tokenHash = authService.hashResetToken(rawToken);

    vi.spyOn(prisma.passwordReset, 'findUnique')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 3,
        userId: 7,
        verifiedAt: null,
        resetTokenHash: tokenHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      })
      .mockResolvedValueOnce({
        id: 3,
        userId: 7,
        verifiedAt: new Date(),
        resetTokenHash: tokenHash,
        expiresAt: new Date(Date.now() - 1000),
      })
      .mockResolvedValueOnce({
        id: 3,
        userId: 7,
        verifiedAt: new Date(),
        resetTokenHash: tokenHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      });
    const deleteManySpy = vi
      .spyOn(prisma.passwordReset, 'deleteMany')
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (callback) => callback(prisma));
    const userUpdateSpy = vi.spyOn(prisma.user, 'update');
    const revokeSpy = vi.spyOn(prisma.refreshToken, 'updateMany');

    const missingRes = await request(app).post('/api/auth/forgot-password/reset').send({
      resetToken: rawToken,
      newPassword: 'NewPassword#26',
      confirmPassword: 'NewPassword#26',
    });
    expect(missingRes.status).toBe(400);
    expect(missingRes.body.code).toBe('INVALID_RESET_TOKEN');

    const unverifiedRes = await request(app).post('/api/auth/forgot-password/reset').send({
      resetToken: rawToken,
      newPassword: 'NewPassword#26',
      confirmPassword: 'NewPassword#26',
    });
    expect(unverifiedRes.status).toBe(400);
    expect(unverifiedRes.body.code).toBe('INVALID_RESET_TOKEN');

    const expiredRes = await request(app).post('/api/auth/forgot-password/reset').send({
      resetToken: rawToken,
      newPassword: 'NewPassword#26',
      confirmPassword: 'NewPassword#26',
    });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.code).toBe('RESET_TOKEN_EXPIRED');

    const raceRes = await request(app).post('/api/auth/forgot-password/reset').send({
      resetToken: rawToken,
      newPassword: 'NewPassword#26',
      confirmPassword: 'NewPassword#26',
    });
    expect(raceRes.status).toBe(400);
    expect(raceRes.body.code).toBe('INVALID_RESET_TOKEN');

    expect(deleteManySpy).toHaveBeenCalledTimes(2);
    expect(userUpdateSpy).not.toHaveBeenCalled();
    expect(revokeSpy).not.toHaveBeenCalled();
  });

  it('PATCH /api/auth/me returns 401 when Authorization header is missing', async () => {
    const res = await request(app).patch('/api/auth/me').send({ fullName: 'Updated Name' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });

  it('PATCH /api/auth/me returns 400 NO_CHANGES for empty body or unchanged fullName', async () => {
    const token = jwt.sign({ sub: 7 }, env.jwtSecret, { expiresIn: 900 });
    const updateSpy = vi.spyOn(prisma.user, 'update');

    const emptyRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(emptyRes.status).toBe(400);
    expect(emptyRes.body.code).toBe('NO_CHANGES');

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 7,
      fullName: 'Nguyen Minh Anh',
      passwordHash: 'hashed-password',
    });

    const unchangedRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: '  Nguyen Minh Anh  ' });

    expect(unchangedRes.status).toBe(400);
    expect(unchangedRes.body.code).toBe('NO_CHANGES');
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('PATCH /api/auth/me returns 404 when authenticated user does not exist', async () => {
    const token = jwt.sign({ sub: 999 }, env.jwtSecret, { expiresIn: 900 });
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(null);

    const res = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: 'Updated Name' });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('PATCH /api/auth/me updates fullName only and ignores email', async () => {
    const token = jwt.sign({ sub: 7 }, env.jwtSecret, { expiresIn: 900 });
    const createdAt = new Date('2026-12-11T02:00:00.000Z');
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 7,
      fullName: 'Nguyen Minh Anh',
      passwordHash: 'hashed-password',
    });
    const updateSpy = vi.spyOn(prisma.user, 'update').mockResolvedValueOnce({
      id: 7,
      fullName: 'Tran Gia Bao',
      email: 'anh@example.com',
      createdAt,
    });
    const revokeSpy = vi.spyOn(prisma.refreshToken, 'updateMany');

    const res = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: '  Tran Gia Bao  ', email: 'hacker@example.com' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 7,
      fullName: 'Tran Gia Bao',
      email: 'anh@example.com',
      createdAt: createdAt.toISOString(),
    });
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { fullName: 'Tran Gia Bao' },
      select: { id: true, fullName: true, email: true, createdAt: true },
    });
    expect(revokeSpy).not.toHaveBeenCalled();
  });

  it('PATCH /api/auth/me rejects wrong currentPassword and identical newPassword', async () => {
    const token = jwt.sign({ sub: 7 }, env.jwtSecret, { expiresIn: 900 });
    const passwordHash = await bcrypt.hash('CareerDock#26', 10);
    vi.spyOn(prisma.user, 'findUnique')
      .mockResolvedValueOnce({ id: 7, fullName: 'Nguyen Minh Anh', passwordHash })
      .mockResolvedValueOnce({ id: 7, fullName: 'Nguyen Minh Anh', passwordHash });
    const updateSpy = vi.spyOn(prisma.user, 'update');

    const wrongCurrentRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'WrongPassword#99',
        newPassword: 'NewPassword#27',
        confirmPassword: 'NewPassword#27',
      });

    expect(wrongCurrentRes.status).toBe(400);
    expect(wrongCurrentRes.body).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Current password is incorrect',
      errors: [{ field: 'currentPassword', message: 'Current password is incorrect' }],
    });

    const samePasswordRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'CareerDock#26',
        newPassword: 'CareerDock#26',
        confirmPassword: 'CareerDock#26',
      });

    expect(samePasswordRes.status).toBe(400);
    expect(samePasswordRes.body).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'New password must be different from your current password',
      errors: [
        {
          field: 'newPassword',
          message: 'New password must be different from your current password',
        },
      ],
    });
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('PATCH /api/auth/me updates password and fullName without revoking refresh tokens', async () => {
    const token = jwt.sign({ sub: 7 }, env.jwtSecret, { expiresIn: 900 });
    const currentHash = await bcrypt.hash('CareerDock#26', 10);
    const createdAt = new Date('2026-12-11T02:00:00.000Z');
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 7,
      fullName: 'Nguyen Minh Anh',
      passwordHash: currentHash,
    });
    const updateSpy = vi.spyOn(prisma.user, 'update').mockResolvedValueOnce({
      id: 7,
      fullName: 'Tran Gia Bao',
      email: 'anh@example.com',
      createdAt,
    });
    const revokeSpy = vi.spyOn(prisma.refreshToken, 'updateMany');

    const res = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Tran Gia Bao',
        currentPassword: 'CareerDock#26',
        newPassword: 'NewPassword#27',
        confirmPassword: 'NewPassword#27',
      });

    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(updateSpy).toHaveBeenCalledTimes(1);
    const updateData = updateSpy.mock.calls[0][0].data;
    expect(updateData.fullName).toBe('Tran Gia Bao');
    expect(updateData.passwordHash).not.toBe('NewPassword#27');
    expect(await bcrypt.compare('NewPassword#27', updateData.passwordHash)).toBe(true);
    expect(revokeSpy).not.toHaveBeenCalled();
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
