import { createRequire } from 'module';
import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');
const prisma = require('../../shared/config/prisma');
const applicationsValidation = require('./applications.validation');
const applicationsService = require('./applications.service');
const express = require('express');
const controller = require('./applications.controller');
const errorHandler = require('../../shared/middleware/errorHandler');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('applications.validation', () => {
  it('returns trimmed defaults for empty list query', () => {
    const query = applicationsValidation.validateListQuery({});

    expect(query).toEqual({
      keyword: '',
      status: undefined,
      page: 1,
      pageSize: 10,
    });
  });

  it('throws 400 VALIDATION_ERROR for unsupported status or invalid pageSize', () => {
    expect(() =>
      applicationsValidation.validateListQuery({
        status: 'UNKNOWN',
        pageSize: '999',
      })
    ).toThrowError('Invalid query parameters');
  });

  it('parses valid positive id param and rejects invalid id', () => {
    expect(applicationsValidation.validateIdParam('15')).toBe(15);
    expect(() => applicationsValidation.validateIdParam('abc')).toThrowError(
      'Invalid application id'
    );
  });
});

describe('applications service & routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/applications returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/applications');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });

  it('listApplications filters by userId, formats appliedDate and salary, and returns total', async () => {
    const mockRows = [
      {
        id: 1,
        userId: 7,
        companyName: 'Acme Vietnam',
        jobTitle: 'Backend Intern',
        platform: 'ITVIEC',
        platformOtherName: null,
        jobUrl: 'https://example.com/jobs/1',
        appliedDate: new Date('2026-12-09T00:00:00.000Z'),
        status: 'APPLIED',
        location: 'Ho Chi Minh City',
        salary: '25000000.00',
        salaryCurrency: 'VND',
        notes: null,
        createdAt: new Date('2026-12-09T08:00:00.000Z'),
        updatedAt: new Date('2026-12-09T08:00:00.000Z'),
      },
    ];

    const findManySpy = vi
      .spyOn(prisma.application, 'findMany')
      .mockResolvedValueOnce(mockRows);
    const countSpy = vi
      .spyOn(prisma.application, 'count')
      .mockResolvedValueOnce(1);

    const result = await applicationsService.listApplications(7, {
      keyword: 'acme',
      status: 'APPLIED',
      page: 1,
      pageSize: 10,
    });

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 7, status: 'APPLIED' }),
        skip: 0,
        take: 10,
      })
    );
    expect(countSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      items: [
        expect.objectContaining({
          id: 1,
          companyName: 'Acme Vietnam',
          appliedDate: '2026-12-09',
          salary: 25000000,
        }),
      ],
      page: 1,
      pageSize: 10,
      total: 1,
    });
  });

  it('getApplicationById throws 404 NOT_FOUND when record does not belong to user', async () => {
    const findFirst = vi.spyOn(prisma.application, 'findFirst').mockResolvedValueOnce(null);

    await expect(applicationsService.getApplicationById(7, 999)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    expect(findFirst).toHaveBeenCalledWith({ where: { id: 999, userId: 7 } });
  });
});

describe('application CRUD HTTP responses', () => {
  const testApp = express();
  testApp.use(express.json(), (req, _res, next) => {
    req.user = { id: 7 };
    next();
  });
  testApp.get('/api/applications', controller.list);
  testApp.get('/api/applications/:id', controller.getById);
  testApp.post('/api/applications', controller.create);
  testApp.patch('/api/applications/:id', controller.update);
  testApp.delete('/api/applications/:id', controller.remove);
  testApp.use(errorHandler);

  const path = '/api/applications';
  const validBody = {
    companyName: 'Acme Vietnam',
    jobTitle: 'Backend Intern',
    platform: 'TOPCV',
    appliedDate: '2026-01-01',
  };
  const current = { id: 12, userId: 7, ...validBody, status: 'APPLIED' };
  const where = { id: 12, userId: 7 };

  function mockTransaction(row = current) {
    const tx = {
      application: {
        findUnique: vi.fn().mockResolvedValue(row),
        update: vi.fn().mockResolvedValue(row),
      },
    };
    const transaction = vi.spyOn(prisma, '$transaction')
      .mockImplementation((callback) => callback(tx));
    return { tx, transaction };
  }

  it('returns 200 and an empty page when the user has no applications', async () => {
    vi.spyOn(prisma.application, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.application, 'count').mockResolvedValue(0);

    const res = await request(testApp).get(path);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], page: 1, pageSize: 10, total: 0 });
  });

  it('returns 200 for an owned application without exposing userId', async () => {
    const find = vi.spyOn(prisma.application, 'findFirst').mockResolvedValue(current);
    const res = await request(testApp).get(`${path}/12`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 12, companyName: validBody.companyName });
    expect(res.body).not.toHaveProperty('userId');
    expect(find).toHaveBeenCalledWith({ where });
  });

  it('returns 201 when creating an application for the authenticated user', async () => {
    const create = vi.spyOn(prisma.application, 'create').mockResolvedValue(current);
    const res = await request(testApp).post(path).send({ ...validBody, userId: 99 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 12, status: 'APPLIED' });
    expect(create).toHaveBeenCalledWith({
      data: { ...validBody, appliedDate: new Date('2026-01-01'), userId: 7 },
    });
  });

  it.each([
    ['companyName', '  '],
    ['platform', 'UNKNOWN'],
    ['appliedDate', '2026-02-30'],
    ['appliedDate', '9999-12-31'],
    ['jobUrl', 'ftp://example.com/job'],
    ['salary', -1],
    ['salary', 1.234],
    ['salary', 0, 'salaryCurrency'],
    ['salaryCurrency', 'XYZ'],
    ['salaryCurrency', 'EUR'],
  ])('rejects invalid create input %s=%s before calling Prisma', async (field, value, errorField = field) => {
    const create = vi.spyOn(prisma.application, 'create').mockResolvedValue(current);
    const res = await request(testApp).post(path).send({ ...validBody, [field]: value });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: expect.arrayContaining([expect.objectContaining({ field: errorField })]),
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('returns 200 for a partial update and sends only the supplied fields to Prisma', async () => {
    const { tx } = mockTransaction();
    tx.application.update.mockResolvedValue({ ...current, status: 'INTERVIEW', notes: null });
    const res = await request(testApp).patch(`${path}/12`).send({ status: 'INTERVIEW', notes: null });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 12, jobTitle: validBody.jobTitle, status: 'INTERVIEW' });
    expect(tx.application.update).toHaveBeenCalledWith({
      where,
      data: { status: 'INTERVIEW', notes: null },
    });
  });

  it('returns 400 for an empty patch without starting a transaction', async () => {
    const { transaction } = mockTransaction();
    const res = await request(testApp).patch(`${path}/12`).send({});

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each(['XYZ', 'EUR'])('rejects %s on PATCH before starting a transaction', async (currency) => {
    const { transaction } = mockTransaction();
    const res = await request(testApp).patch(`${path}/12`).send({ salaryCurrency: currency });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: [expect.objectContaining({ field: 'salaryCurrency' })],
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each(['USD', 'VND'])('accepts and normalizes %s', (currency) => {
    const input = applicationsValidation.validateApplicationBody({
      ...validBody,
      salary: 1000,
      salaryCurrency: ` ${currency.toLowerCase()} `,
    });

    expect(input.salaryCurrency).toBe(currency);
  });

  it.each([
    [{}, { platform: 'OTHER' }, 'platformOtherName'],
    [{ salary: 100, salaryCurrency: 'USD' }, { salaryCurrency: null }, 'salaryCurrency'],
  ])('validates dependent PATCH fields against the saved record %#', async (saved, patch, field) => {
    const { tx } = mockTransaction({ ...current, ...saved });
    const res = await request(testApp).patch(`${path}/12`).send(patch);

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field })]));
    expect(tx.application.update).not.toHaveBeenCalled();
  });

  it('returns 404 without updating when no owned application matches', async () => {
    const { tx } = mockTransaction(null);
    const res = await request(testApp).patch(`${path}/12`).send({ status: 'INTERVIEW' });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
    expect(tx.application.findUnique).toHaveBeenCalledWith({ where });
    expect(tx.application.update).not.toHaveBeenCalled();
  });

  it('maps a missing Prisma update target to HTTP 404', async () => {
    const { tx } = mockTransaction();
    tx.application.update.mockRejectedValue({ code: 'P2025' });
    const res = await request(testApp).patch(`${path}/12`).send({ status: 'INTERVIEW' });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('retries a transaction conflict and returns the successful update', async () => {
    const { transaction, tx } = mockTransaction();
    transaction.mockRejectedValueOnce({ code: 'P2034' });
    tx.application.update.mockResolvedValue({ ...current, status: 'INTERVIEW' });
    const res = await request(testApp).patch(`${path}/12`).send({ status: 'INTERVIEW' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('INTERVIEW');
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it('returns 409 when all update attempts conflict', async () => {
    const { transaction } = mockTransaction();
    transaction.mockRejectedValue({ code: 'P2034' });
    const res = await request(testApp).patch(`${path}/12`).send({ status: 'INTERVIEW' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CONFLICT');
    expect(transaction).toHaveBeenCalledTimes(3);
  });

  it('returns 204 with no body when deleting an owned application', async () => {
    const remove = vi.spyOn(prisma.application, 'deleteMany').mockResolvedValue({ count: 1 });
    const res = await request(testApp).delete(`${path}/12`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(remove).toHaveBeenCalledWith({ where });
  });

  it('returns 400 for an invalid delete ID without calling Prisma', async () => {
    const remove = vi.spyOn(prisma.application, 'deleteMany').mockResolvedValue({ count: 1 });
    const res = await request(testApp).delete(`${path}/invalid`);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(remove).not.toHaveBeenCalled();
  });

  it.each(['post', 'patch', 'delete'])('rejects unauthenticated %s on the real app', async (method) => {
    const url = method === 'post' ? path : `${path}/12`;
    const res = await request(app)[method](url);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });
});
describe('application writes', () => {
  const validBody = {
    companyName: ' Acme Vietnam ',
    jobTitle: 'Backend Intern',
    platform: 'TOPCV',
    appliedDate: '2026-01-01',
  };

  it('rejects missing required fields before writing to the database', () => {
    expect(() => applicationsValidation.validateApplicationBody({}))
      .toThrow('Invalid application body');
  });

  it('accepts a status-only patch', () => {
    expect(
      applicationsValidation.validateApplicationBody(
        { status: 'INTERVIEW' },
        { partial: true },
      ),
    ).toEqual({ status: 'INTERVIEW' });
  });

  it('requires a platform name when creating an application on OTHER', async () => {
    const input = applicationsValidation.validateApplicationBody({
      ...validBody,
      platform: 'OTHER',
    });

    await expect(applicationsService.createApplication(7, input))
      .rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });

  it('creates an application owned by the authenticated user', async () => {
    const input = applicationsValidation.validateApplicationBody({
      ...validBody,
      userId: 99,
    });
    const create = vi.spyOn(prisma.application, 'create').mockResolvedValue({
      id: 12,
      ...input,
      status: 'APPLIED',
    });

    try {
      await expect(applicationsService.createApplication(7, input)).resolves.toMatchObject({
        id: 12,
        companyName: 'Acme Vietnam',
        appliedDate: '2026-01-01',
      });
      expect(create).toHaveBeenCalledWith({
        data: { ...input, userId: 7 },
      });
    } finally {
      create.mockRestore();
    }
  });

  it('scopes a status update to the authenticated user', async () => {
    const where = { id: 12, userId: 7 };
    const current = { id: 12, userId: 7, platform: 'TOPCV', status: 'APPLIED' };
    const tx = {
      application: {
        findUnique: vi.fn().mockResolvedValue(current),
        update: vi.fn().mockResolvedValue({ ...current, status: 'INTERVIEW' }),
      },
    };
    const transaction = vi.spyOn(prisma, '$transaction')
      .mockImplementation((callback) => callback(tx));

    try {
      await expect(
        applicationsService.updateApplication(7, 12, { status: 'INTERVIEW' }),
      ).resolves.toMatchObject({ id: 12, status: 'INTERVIEW' });

      expect(tx.application.findUnique).toHaveBeenCalledWith({ where });
      expect(tx.application.update).toHaveBeenCalledWith({
        where,
        data: { status: 'INTERVIEW' },
      });
    } finally {
      transaction.mockRestore();
    }
  });

  it('returns 404 when there is no application the user can delete', async () => {
    const deleteMany = vi.spyOn(prisma.application, 'deleteMany')
      .mockResolvedValue({ count: 0 });

    try {
      await expect(applicationsService.deleteApplication(7, 12))
        .rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
      expect(deleteMany).toHaveBeenCalledWith({ where: { id: 12, userId: 7 } });
    } finally {
      deleteMany.mockRestore();
    }
  });
});
