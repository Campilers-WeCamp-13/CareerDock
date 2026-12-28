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
      data: { status: 'INTERVIEW', notes: null, interviewDate: expect.any(Date), statusUpdatedAt: expect.any(Date) },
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
        data: { status: 'INTERVIEW', interviewDate: expect.any(Date), statusUpdatedAt: expect.any(Date) },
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

describe('applied date range filter (CDK-41)', () => {
  const testApp = express();
  testApp.use(express.json(), (req, _res, next) => {
    req.user = { id: 7 };
    next();
  });
  testApp.get('/api/applications', controller.list);
  testApp.use(errorHandler);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('validateListQuery date validation', () => {
    it('parses appliedFrom only, appliedTo only, and both inclusive boundaries', () => {
      expect(
        applicationsValidation.validateListQuery({ appliedFrom: '2026-12-01' }),
      ).toMatchObject({
        appliedFrom: new Date('2026-12-01T00:00:00.000Z'),
        appliedTo: undefined,
      });

      expect(
        applicationsValidation.validateListQuery({ appliedTo: '2026-12-14' }),
      ).toMatchObject({
        appliedFrom: undefined,
        appliedTo: new Date('2026-12-14T00:00:00.000Z'),
      });

      expect(
        applicationsValidation.validateListQuery({
          appliedFrom: '2026-12-01',
          appliedTo: '2026-12-01',
        }),
      ).toMatchObject({
        appliedFrom: new Date('2026-12-01T00:00:00.000Z'),
        appliedTo: new Date('2026-12-01T00:00:00.000Z'),
      });
    });

    it.each([
      ['invalid format appliedFrom', { appliedFrom: '2026/12/01' }, 'appliedFrom'],
      ['invalid format appliedTo', { appliedTo: '14-12-2026' }, 'appliedTo'],
      ['impossible calendar appliedFrom', { appliedFrom: '2026-02-30' }, 'appliedFrom'],
      ['impossible calendar appliedTo', { appliedTo: '2026-04-31' }, 'appliedTo'],
      ['zero-year appliedFrom', { appliedFrom: '0000-01-01' }, 'appliedFrom'],
      ['future appliedFrom', { appliedFrom: '9999-12-31' }, 'appliedFrom'],
      ['future appliedTo', { appliedTo: '9999-12-31' }, 'appliedTo'],
      ['duplicate appliedFrom array', { appliedFrom: ['2026-12-01', '2026-12-02'] }, 'appliedFrom'],
      ['duplicate appliedTo array', { appliedTo: ['2026-12-01', '2026-12-02'] }, 'appliedTo'],
    ])('rejects %s with 400 VALIDATION_ERROR', (_label, query, field) => {
      try {
        applicationsValidation.validateListQuery(query);
        expect.unreachable('Expected validation error');
      } catch (err) {
        expect(err.status).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
        expect(err.errors).toEqual(
          expect.arrayContaining([expect.objectContaining({ field })]),
        );
      }
    });

    it('rejects appliedFrom > appliedTo with exact contract message', () => {
      try {
        applicationsValidation.validateListQuery({
          appliedFrom: '2026-12-10',
          appliedTo: '2026-12-01',
        });
        expect.unreachable('Expected validation error');
      } catch (err) {
        expect(err.status).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
        expect(err.errors).toEqual([
          {
            field: 'appliedFrom',
            message: 'Applied From must be on or before Applied To.',
          },
        ]);
      }
    });
  });

  describe('GET /api/applications date range filtering', () => {
    it('DATE-01: applies only gte when appliedFrom is provided without appliedTo', async () => {
      const findMany = vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce([]);
      const count = vi.spyOn(prisma.application, 'count').mockResolvedValueOnce(0);

      const res = await request(testApp).get('/api/applications?appliedFrom=2026-12-01');

      expect(res.status).toBe(200);
      const expectedWhere = {
        userId: 7,
        appliedDate: { gte: new Date('2026-12-01T00:00:00.000Z') },
      };
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expectedWhere,
          orderBy: [{ appliedDate: 'desc' }, { createdAt: 'desc' }],
          skip: 0,
          take: 10,
        }),
      );
      expect(count).toHaveBeenCalledWith({ where: expectedWhere });
    });

    it('DATE-02: applies only lte when appliedTo is provided without appliedFrom', async () => {
      const findMany = vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce([]);
      const count = vi.spyOn(prisma.application, 'count').mockResolvedValueOnce(0);

      const res = await request(testApp).get('/api/applications?appliedTo=2026-12-14');

      expect(res.status).toBe(200);
      const expectedWhere = {
        userId: 7,
        appliedDate: { lte: new Date('2026-12-14T00:00:00.000Z') },
      };
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expectedWhere }),
      );
      expect(count).toHaveBeenCalledWith({ where: expectedWhere });
    });

    it('DATE-03: applies inclusive gte and lte boundaries and returns matching boundary records', async () => {
      const boundaryRows = [
        {
          id: 2,
          userId: 7,
          companyName: 'Upper Boundary Co',
          jobTitle: 'QA Engineer',
          platform: 'LINKEDIN',
          platformOtherName: null,
          jobUrl: null,
          appliedDate: new Date('2026-12-14T00:00:00.000Z'),
          status: 'APPLIED',
          location: null,
          salary: null,
          salaryCurrency: null,
          notes: null,
          createdAt: new Date('2026-12-14T08:00:00.000Z'),
          updatedAt: new Date('2026-12-14T08:00:00.000Z'),
        },
        {
          id: 1,
          userId: 7,
          companyName: 'Lower Boundary Co',
          jobTitle: 'Backend Dev',
          platform: 'TOPCV',
          platformOtherName: null,
          jobUrl: null,
          appliedDate: new Date('2026-12-01T00:00:00.000Z'),
          status: 'APPLIED',
          location: null,
          salary: null,
          salaryCurrency: null,
          notes: null,
          createdAt: new Date('2026-12-01T08:00:00.000Z'),
          updatedAt: new Date('2026-12-01T08:00:00.000Z'),
        },
      ];
      const findMany = vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce(boundaryRows);
      const count = vi.spyOn(prisma.application, 'count').mockResolvedValueOnce(2);

      const res = await request(testApp).get(
        '/api/applications?appliedFrom=2026-12-01&appliedTo=2026-12-14',
      );

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items.map((item) => item.appliedDate)).toEqual([
        '2026-12-14',
        '2026-12-01',
      ]);
      const expectedWhere = {
        userId: 7,
        appliedDate: {
          gte: new Date('2026-12-01T00:00:00.000Z'),
          lte: new Date('2026-12-14T00:00:00.000Z'),
        },
      };
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expectedWhere }));
      expect(count).toHaveBeenCalledWith({ where: expectedWhere });
    });

    it('DATE-04: returns 400 VALIDATION_ERROR without querying Prisma when appliedFrom > appliedTo', async () => {
      const findMany = vi.spyOn(prisma.application, 'findMany');
      const count = vi.spyOn(prisma.application, 'count');

      const res = await request(testApp).get(
        '/api/applications?appliedFrom=2026-12-14&appliedTo=2026-12-01',
      );

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: [
          {
            field: 'appliedFrom',
            message: 'Applied From must be on or before Applied To.',
          },
        ],
      });
      expect(findMany).not.toHaveBeenCalled();
      expect(count).not.toHaveBeenCalled();
    });

    it('DATE-05: combines keyword OR, status, date range, and userId with AND semantics', async () => {
      const findMany = vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce([]);
      const count = vi.spyOn(prisma.application, 'count').mockResolvedValueOnce(0);

      const res = await request(testApp).get(
        '/api/applications?keyword=%20developer%20&status=INTERVIEW&appliedFrom=2026-12-01&appliedTo=2026-12-14&page=2&pageSize=5&userId=999',
      );

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ items: [], page: 2, pageSize: 5, total: 0 });
      const expectedWhere = {
        userId: 7,
        status: 'INTERVIEW',
        appliedDate: {
          gte: new Date('2026-12-01T00:00:00.000Z'),
          lte: new Date('2026-12-14T00:00:00.000Z'),
        },
        OR: [
          { companyName: { contains: 'developer', mode: 'insensitive' } },
          { jobTitle: { contains: 'developer', mode: 'insensitive' } },
        ],
      };
      expect(findMany).toHaveBeenCalledWith({
        where: expectedWhere,
        orderBy: [{ appliedDate: 'desc' }, { createdAt: 'desc' }],
        skip: 5,
        take: 5,
      });
      expect(count).toHaveBeenCalledWith({ where: expectedWhere });
    });

    it('DATE-06: clearing date filters preserves keyword and status without adding appliedDate', async () => {
      const findMany = vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce([]);
      const count = vi.spyOn(prisma.application, 'count').mockResolvedValueOnce(0);

      const res = await request(testApp).get(
        '/api/applications?keyword=acme&status=APPLIED&appliedFrom=&appliedTo=',
      );

      expect(res.status).toBe(200);
      const expectedWhere = {
        userId: 7,
        status: 'APPLIED',
        OR: [
          { companyName: { contains: 'acme', mode: 'insensitive' } },
          { jobTitle: { contains: 'acme', mode: 'insensitive' } },
        ],
      };
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expectedWhere }));
      expect(count).toHaveBeenCalledWith({ where: expectedWhere });
    });

    it('combines keyword + date without status and status + date without keyword', async () => {
      const findMany = vi.spyOn(prisma.application, 'findMany').mockResolvedValue([]);
      const count = vi.spyOn(prisma.application, 'count').mockResolvedValue(0);

      const kwRes = await request(testApp).get(
        '/api/applications?keyword=backend&appliedFrom=2026-12-01',
      );
      expect(kwRes.status).toBe(200);
      const kwWhere = {
        userId: 7,
        appliedDate: { gte: new Date('2026-12-01T00:00:00.000Z') },
        OR: [
          { companyName: { contains: 'backend', mode: 'insensitive' } },
          { jobTitle: { contains: 'backend', mode: 'insensitive' } },
        ],
      };
      expect(findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({ where: kwWhere }));
      expect(count).toHaveBeenNthCalledWith(1, { where: kwWhere });

      const statusRes = await request(testApp).get(
        '/api/applications?status=OFFER&appliedTo=2026-12-14',
      );
      expect(statusRes.status).toBe(200);
      const statusWhere = {
        userId: 7,
        status: 'OFFER',
        appliedDate: { lte: new Date('2026-12-14T00:00:00.000Z') },
      };
      expect(findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: statusWhere }));
      expect(count).toHaveBeenNthCalledWith(2, { where: statusWhere });
    });

    it.each([
      ['invalid format', 'appliedFrom=2026/12/01', 'appliedFrom'],
      ['impossible calendar date', 'appliedTo=2026-02-30', 'appliedTo'],
      ['future date', 'appliedFrom=9999-12-31', 'appliedFrom'],
    ])('returns 400 VALIDATION_ERROR for %s without calling Prisma', async (_label, qs, field) => {
      const findMany = vi.spyOn(prisma.application, 'findMany');
      const count = vi.spyOn(prisma.application, 'count');

      const res = await request(testApp).get(`/api/applications?${qs}`);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: expect.arrayContaining([expect.objectContaining({ field })]),
      });
      expect(findMany).not.toHaveBeenCalled();
      expect(count).not.toHaveBeenCalled();
    });
  });
});

describe('stage date and statusUpdatedAt on status change', () => {
  const where = { id: 12, userId: 7 };
  const base = { id: 12, userId: 7, platform: 'TOPCV', status: 'APPLIED' };
  const TODAY = '2026-12-22';

  function mockUpdate(current) {
    const tx = {
      application: {
        findUnique: vi.fn().mockResolvedValue(current),
        update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ ...current, ...data })),
      },
    };
    vi.spyOn(prisma, '$transaction').mockImplementation((callback) => callback(tx));
    return tx;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    // 2026-12-22 03:00 in Vietnam
    vi.setSystemTime(new Date('2026-12-21T20:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['IN_PROGRESS', 'inProgressDate'],
    ['INTERVIEW', 'interviewDate'],
    ['OFFER', 'offerDate'],
  ])('moving to %s sets %s to today in Vietnam time', async (status, field) => {
    const tx = mockUpdate({ ...base });
    const result = await applicationsService.updateApplication(7, 12, { status });

    const data = tx.application.update.mock.calls[0][0].data;
    expect(tx.application.update.mock.calls[0][0].where).toEqual(where);
    expect(data.status).toBe(status);
    expect(data[field].toISOString().slice(0, 10)).toBe(TODAY);
    expect(Object.keys(data).filter((key) => key.endsWith('Date'))).toEqual([field]);
    expect(result[field]).toBe(TODAY);
  });

  it.each(['APPLIED', 'REJECTED'])('moving to %s sets no stage date', async (status) => {
    const tx = mockUpdate({ ...base, status: 'INTERVIEW' });
    await applicationsService.updateApplication(7, 12, { status });

    expect(tx.application.update.mock.calls[0][0].data).toEqual({ status, statusUpdatedAt: new Date() });
  });

  it('replaces a stage date that is already filled', async () => {
    const tx = mockUpdate({ ...base, interviewDate: new Date('2026-12-10T00:00:00.000Z') });
    const result = await applicationsService.updateApplication(7, 12, { status: 'INTERVIEW' });

    expect(result.interviewDate).toBe(TODAY);
    expect(tx.application.update.mock.calls[0][0].data.statusUpdatedAt).toEqual(new Date());
    expect(result.statusUpdatedAt).toEqual(new Date());
  });

  it('uses the date sent in the same request instead of today', async () => {
    const tx = mockUpdate({ ...base });
    await applicationsService.updateApplication(7, 12, {
      status: 'OFFER',
      offerDate: new Date('2026-12-15T00:00:00.000Z'),
    });

    expect(tx.application.update.mock.calls[0][0].data.offerDate.toISOString().slice(0, 10)).toBe('2026-12-15');
  });

  it('treats an explicit null sent with the status change as not sent and sets today', async () => {
    const tx = mockUpdate({ ...base });
    await applicationsService.updateApplication(7, 12, { status: 'INTERVIEW', interviewDate: null });

    expect(tx.application.update.mock.calls[0][0].data.interviewDate.toISOString().slice(0, 10)).toBe(TODAY);
  });

  it('changes no date or statusUpdatedAt when the status is unchanged', async () => {
    const tx = mockUpdate({ ...base, status: 'INTERVIEW' });
    await applicationsService.updateApplication(7, 12, { status: 'INTERVIEW', notes: 'x' });

    expect(tx.application.update.mock.calls[0][0].data).toEqual({ status: 'INTERVIEW', notes: 'x' });
  });

  it('leaves statusUpdatedAt null on create', async () => {
    vi.spyOn(prisma.application, 'create').mockImplementation(({ data }) => Promise.resolve({ id: 1, ...data }));
    const result = await applicationsService.createApplication(7, {
      companyName: 'A', jobTitle: 'B', platform: 'TOPCV', appliedDate: new Date('2026-12-01T00:00:00.000Z'), status: 'APPLIED',
    });

    expect(result.statusUpdatedAt).toBeNull();
  });

  it.each([
    ['APPLIED', 'IN_PROGRESS'],
    ['IN_PROGRESS', 'INTERVIEW'],
  ])('moving from %s to %s records statusUpdatedAt', async (from, to) => {
    const tx = mockUpdate({ ...base, status: from });
    await applicationsService.updateApplication(7, 12, { status: to });

    expect(tx.application.update.mock.calls[0][0].data.statusUpdatedAt).toEqual(new Date());
  });

  it.each([
    [{ jobTitle: 'New title' }],
    [{ notes: 'New note' }],
  ])('editing only %o leaves statusUpdatedAt alone', async (input) => {
    const tx = mockUpdate({ ...base });
    await applicationsService.updateApplication(7, 12, input);

    expect(tx.application.update.mock.calls[0][0].data).toEqual(input);
  });

  it('records the latest time when the status changes more than once', async () => {
    mockUpdate({ ...base });
    const first = await applicationsService.updateApplication(7, 12, { status: 'IN_PROGRESS' });

    vi.setSystemTime(new Date('2026-12-25T20:00:00.000Z'));
    mockUpdate({ ...base, ...first, status: 'IN_PROGRESS', inProgressDate: null, appliedDate: null });
    const second = await applicationsService.updateApplication(7, 12, { status: 'INTERVIEW' });

    expect(second.statusUpdatedAt).toEqual(new Date('2026-12-25T20:00:00.000Z'));
  });

  it('lets the user clear a stage date without a status change', async () => {
    const tx = mockUpdate({ ...base, status: 'INTERVIEW', interviewDate: new Date('2026-12-10T00:00:00.000Z') });
    const result = await applicationsService.updateApplication(7, 12, { interviewDate: null });

    expect(tx.application.update.mock.calls[0][0].data).toEqual({ interviewDate: null });
    expect(result.interviewDate).toBeNull();
  });

  it('fills the stage date on create when the first status is not APPLIED', async () => {
    const create = vi.spyOn(prisma.application, 'create').mockImplementation(({ data }) => Promise.resolve({ id: 1, ...data }));
    const result = await applicationsService.createApplication(7, {
      companyName: 'A', jobTitle: 'B', platform: 'TOPCV', appliedDate: new Date('2026-12-01T00:00:00.000Z'), status: 'IN_PROGRESS',
    });

    expect(create.mock.calls[0][0].data.inProgressDate.toISOString().slice(0, 10)).toBe(TODAY);
    expect(result.inProgressDate).toBe(TODAY);
    expect(result.offerDate).toBeNull();
  });
});

describe('stage date validation (CDK-97)', () => {
  it('accepts valid dates and null, rejects bad dates', () => {
    const ok = applicationsValidation.validateApplicationBody(
      { inProgressDate: '2026-12-10', offerDate: null },
      { partial: true },
    );
    expect(ok.inProgressDate.toISOString().slice(0, 10)).toBe('2026-12-10');
    expect(ok.offerDate).toBeNull();

    expect(() =>
      applicationsValidation.validateApplicationBody({ interviewDate: '2026-02-30' }, { partial: true }),
    ).toThrowError('Invalid application body');
  });
});

describe('stage date before applied date (CDK-100)', () => {
  const day = (value) => new Date(`${value}T00:00:00.000Z`);
  const current = { appliedDate: day('2026-12-10'), interviewDate: null };
  const check = (input, row = current) => () =>
    applicationsValidation.validateMilestoneDateOrder(input, row);

  it.each([
    ['inProgressDate', 'In Progress date'],
    ['interviewDate', 'Interview date'],
    ['offerDate', 'Offer date'],
  ])('rejects %s earlier than the stored applied date', (field, label) => {
    expect(check({ [field]: day('2026-12-09') })).toThrowError(
      expect.objectContaining({
        status: 400,
        errors: [{ field, message: `${label} cannot be before the applied date.` }],
      }),
    );
  });

  it('accepts the same day, a later day and a cleared date', () => {
    expect(check({ interviewDate: day('2026-12-10') })).not.toThrow();
    expect(check({ offerDate: day('2026-12-11') })).not.toThrow();
    expect(check({ interviewDate: null })).not.toThrow();
  });

  it('rejects moving the applied date past a stored stage date', () => {
    const row = { ...current, interviewDate: day('2026-12-12') };
    expect(check({ appliedDate: day('2026-12-13') }, row)).toThrowError('Invalid application body');
  });

  it('does not block unrelated edits on a row that already has a bad date', () => {
    const row = { ...current, interviewDate: day('2026-12-01') };
    expect(check({ notes: 'x' }, row)).not.toThrow();
    expect(check({ appliedDate: day('2026-12-10') }, row)).not.toThrow();
  });

  it('checks a new application against its own applied date', () => {
    expect(check({ appliedDate: day('2026-12-10'), offerDate: day('2026-12-01') }, null)).toThrowError(
      'Invalid application body',
    );
  });

  it('stops a create without writing', async () => {
    const create = vi.spyOn(prisma.application, 'create');
    await expect(
      applicationsService.createApplication(7, {
        platform: 'TOPCV', appliedDate: day('2026-12-10'), inProgressDate: day('2026-12-09'),
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(create).not.toHaveBeenCalled();
  });

  it('stops an update without writing', async () => {
    const tx = { application: { findUnique: vi.fn().mockResolvedValue({ ...current, platform: 'TOPCV' }), update: vi.fn() } };
    vi.spyOn(prisma, '$transaction').mockImplementation((callback) => callback(tx));

    await expect(
      applicationsService.updateApplication(7, 12, { offerDate: day('2026-12-01') }),
    ).rejects.toMatchObject({ status: 400 });
    expect(tx.application.update).not.toHaveBeenCalled();
  });
});

describe('platform filter (CDK-123)', () => {
  const testApp = express();
  testApp.use(express.json(), (req, _res, next) => {
    req.user = { id: 7 };
    next();
  });
  testApp.get('/api/applications', controller.list);
  testApp.use(errorHandler);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(['LINKEDIN', 'TOPCV', 'ITVIEC', 'OTHER'])(
    'validateListQuery accepts supported platform %s',
    (platform) => {
      expect(applicationsValidation.validateListQuery({ platform }).platform).toBe(platform);
    },
  );

  it('validateListQuery treats omitted or empty platform as undefined', () => {
    expect(applicationsValidation.validateListQuery({}).platform).toBeUndefined();
    expect(applicationsValidation.validateListQuery({ platform: '' }).platform).toBeUndefined();
  });

  it.each(['GLASSDOOR', 'linkedin', '   ', ['LINKEDIN', 'TOPCV']])(
    'validateListQuery rejects invalid platform %j with 400 VALIDATION_ERROR',
    (platform) => {
      expect(() => applicationsValidation.validateListQuery({ platform })).toThrow(
        expect.objectContaining({
          status: 400,
          code: 'VALIDATION_ERROR',
          errors: expect.arrayContaining([expect.objectContaining({ field: 'platform' })]),
        }),
      );
    },
  );

  it('GET /api/applications returns 400 VALIDATION_ERROR for unsupported platform without querying DB', async () => {
    const findMany = vi.spyOn(prisma.application, 'findMany');
    const res = await request(testApp).get('/api/applications?platform=linkedin');

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'platform' })]),
    );
    expect(findMany).not.toHaveBeenCalled();
  });

  it('listApplications filters by exact platform and OTHER without filtering on platformOtherName', async () => {
    const findMany = vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce([]);
    const count = vi.spyOn(prisma.application, 'count').mockResolvedValueOnce(0);

    await applicationsService.listApplications(7, {
      keyword: '',
      platform: 'OTHER',
      page: 1,
      pageSize: 10,
    });

    expect(findMany).toHaveBeenCalledWith({
      where: { userId: 7, platform: 'OTHER' },
      orderBy: [{ appliedDate: 'desc' }, { createdAt: 'desc' }],
      skip: 0,
      take: 10,
    });
    expect(count).toHaveBeenCalledWith({ where: { userId: 7, platform: 'OTHER' } });
  });

  it('GET /api/applications combines platform with keyword, status, date range, pagination, sorting, and userId', async () => {
    const findMany = vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce([]);
    const count = vi.spyOn(prisma.application, 'count').mockResolvedValueOnce(0);

    const res = await request(testApp).get(
      '/api/applications?platform=LINKEDIN&keyword=dev&status=APPLIED&appliedFrom=2026-12-01&appliedTo=2026-12-14&page=2&pageSize=5',
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], page: 2, pageSize: 5, total: 0 });
    expect(findMany).toHaveBeenCalledWith({
      where: {
        userId: 7,
        platform: 'LINKEDIN',
        status: 'APPLIED',
        appliedDate: {
          gte: new Date('2026-12-01T00:00:00.000Z'),
          lte: new Date('2026-12-14T00:00:00.000Z'),
        },
        OR: [
          { companyName: { contains: 'dev', mode: 'insensitive' } },
          { jobTitle: { contains: 'dev', mode: 'insensitive' } },
        ],
      },
      orderBy: [{ appliedDate: 'desc' }, { createdAt: 'desc' }],
      skip: 5,
      take: 5,
    });
    expect(count).toHaveBeenCalledWith({
      where: {
        userId: 7,
        platform: 'LINKEDIN',
        status: 'APPLIED',
        appliedDate: {
          gte: new Date('2026-12-01T00:00:00.000Z'),
          lte: new Date('2026-12-14T00:00:00.000Z'),
        },
        OR: [
          { companyName: { contains: 'dev', mode: 'insensitive' } },
          { jobTitle: { contains: 'dev', mode: 'insensitive' } },
        ],
      },
    });
  });

  it('omits platform from where clause when query param is missing or empty', async () => {
    const findMany = vi.spyOn(prisma.application, 'findMany').mockResolvedValue([]);
    const count = vi.spyOn(prisma.application, 'count').mockResolvedValue(0);

    await request(testApp).get('/api/applications?platform=');

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 7 } }),
    );
    expect(count).toHaveBeenCalledWith({ where: { userId: 7 } });
  });
});
