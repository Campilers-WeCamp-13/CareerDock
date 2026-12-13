import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');
const app = require('../../app');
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
});

describe('auth routes & service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
