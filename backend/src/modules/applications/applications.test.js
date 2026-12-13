import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');
const prisma = require('../../shared/config/prisma');
const applicationsValidation = require('./applications.validation');
const applicationsService = require('./applications.service');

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
    vi.spyOn(prisma.application, 'findFirst').mockResolvedValueOnce(null);

    await expect(applicationsService.getApplicationById(7, 999)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });
});
