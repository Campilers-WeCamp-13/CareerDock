import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');
const prisma = require('../../shared/config/prisma');
const { signAccessToken } = require('../../shared/utils/jwt');
const {
  validateIdParam,
  validateFollowUpBody,
  validateListQuery,
  validateSummaryQuery,
} = require('./follow-ups.validation');

const USER_ID = 10;
const APP_SUMMARY = {
  id: 1,
  companyName: 'Acme Vietnam',
  jobTitle: 'Junior Business Analyst',
};

function makeFollowUpRow(overrides = {}) {
  return {
    id: 1,
    applicationId: 1,
    application: APP_SUMMARY,
    title: 'Follow up with recruiter',
    description: 'Send an email to ask about the recruitment process.',
    dueDate: new Date('2026-12-18T00:00:00.000Z'),
    reminderMinutes: 0,
    status: 'PENDING',
    createdAt: new Date('2026-12-17T02:00:00.000Z'),
    updatedAt: new Date('2026-12-17T02:00:00.000Z'),
    ...overrides,
  };
}

describe('follow-ups validation', () => {
  it('accepts valid create body and trims title and description', () => {
    const result = validateFollowUpBody({
      applicationId: 1,
      title: '  Follow up with recruiter  ',
      description: '  Send thank-you email  ',
      dueDate: '2026-12-18',
    });

    expect(result.applicationId).toBe(1);
    expect(result.title).toBe('Follow up with recruiter');
    expect(result.description).toBe('Send thank-you email');
    expect(result.dueDate.toISOString()).toBe('2026-12-18T00:00:00.000Z');
    expect(result.reminderMinutes).toBe(1440);
    expect(result.status).toBe('PENDING');
  });

  it('rejects invalid id params', () => {
    expect(() => validateIdParam('abc')).toThrow();
    expect(() => validateIdParam('0')).toThrow();
    expect(validateIdParam('5')).toBe(5);
  });

  it('rejects invalid query params and from > to', () => {
    expect(() => validateListQuery({ from: '2026-12-20', to: '2026-12-14' })).toThrow();
    expect(() => validateListQuery({ overdue: 'yes' })).toThrow();
    expect(() => validateSummaryQuery({ from: '2026-12-20', to: '2026-12-14' })).toThrow();
  });

  it.each([0, 1440, 2880, 4320, 5760, 11520])('accepts reminderMinutes=%i', (minutes) => {
    const result = validateFollowUpBody({
      applicationId: 1, title: 'Reminder check', dueDate: '2026-12-24', reminderMinutes: minutes,
    });
    expect(result.reminderMinutes).toBe(minutes);
  });

  it.each([5, 10, 15, 30, 60, 999])('rejects reminderMinutes=%i', (minutes) => {
    expect(() => validateFollowUpBody({
      applicationId: 1, title: 'Reminder check', dueDate: '2026-12-24', reminderMinutes: minutes,
    })).toThrow();
  });

  it('ignores dueTime and timeFormat from older clients', () => {
    const result = validateFollowUpBody({
      applicationId: 1, title: 'Old client', dueDate: '2026-12-24', dueTime: '25:99', timeFormat: 'military',
    });
    expect(result).not.toHaveProperty('dueTime');
    expect(result).not.toHaveProperty('timeFormat');
  });
});

describe('follow-ups API routes', () => {
  let token;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T10:00:00+07:00'));
    token = signAccessToken(USER_ID);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('Authentication', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(app).get('/api/follow-ups');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
    });
  });

  describe('POST /api/follow-ups', () => {
    it('creates a valid follow-up with default PENDING status and reminderMinutes=1440', async () => {
      vi.spyOn(prisma.application, 'findFirst').mockResolvedValueOnce(APP_SUMMARY);
      const createSpy = vi.spyOn(prisma.followUp, 'create').mockResolvedValueOnce(
        makeFollowUpRow({
          reminderMinutes: 1440,
        })
      );

      const res = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .send({
          applicationId: 1,
          title: '  Follow up with recruiter  ',
          description: '  Send an email to ask about the recruitment process.  ',
          dueDate: '2026-12-18',
        });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        id: 1,
        applicationId: 1,
        application: APP_SUMMARY,
        title: 'Follow up with recruiter',
        description: 'Send an email to ask about the recruitment process.',
        dueDate: '2026-12-18',
        reminderMinutes: 1440,
        status: 'PENDING',
        overdue: false,
      });
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            applicationId: 1,
            title: 'Follow up with recruiter',
            description: 'Send an email to ask about the recruitment process.',
            dueDate: new Date('2026-12-18T00:00:00.000Z'),
            reminderMinutes: 1440,
            status: 'PENDING',
          },
        })
      );
    });

    it('accepts past dueDate and sets overdue=true when PENDING', async () => {
      vi.spyOn(prisma.application, 'findFirst').mockResolvedValueOnce(APP_SUMMARY);
      vi.spyOn(prisma.followUp, 'create').mockResolvedValueOnce(
        makeFollowUpRow({ dueDate: new Date('2026-12-16T00:00:00.000Z') })
      );

      const res = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .send({
          applicationId: 1,
          title: 'Follow up with recruiter',
          dueDate: '2026-12-16',
        });

      expect(res.status).toBe(201);
      expect(res.body.dueDate).toBe('2026-12-16');
      expect(res.body.overdue).toBe(true);
    });

    it('accepts explicit COMPLETED or CANCELLED status', async () => {
      vi.spyOn(prisma.application, 'findFirst').mockResolvedValueOnce(APP_SUMMARY);
      vi.spyOn(prisma.followUp, 'create').mockResolvedValueOnce(
        makeFollowUpRow({
          dueDate: new Date('2026-12-16T00:00:00.000Z'),
          status: 'COMPLETED',
        })
      );

      const res = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .send({
          applicationId: 1,
          title: 'Follow up with recruiter',
          dueDate: '2026-12-16',
          status: 'COMPLETED',
        });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe('COMPLETED');
      expect(res.body.overdue).toBe(false);
    });

    it('returns 404 when application does not exist or belongs to another user', async () => {
      const findAppSpy = vi.spyOn(prisma.application, 'findFirst').mockResolvedValueOnce(null);

      const res = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .send({
          applicationId: 999,
          title: 'Follow up with recruiter',
          dueDate: '2026-12-18',
        });

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
      expect(findAppSpy).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 999, userId: USER_ID } })
      );
    });

    it.each([
      [
        'missing applicationId',
        { title: 'Follow up', dueDate: '2026-12-18' },
        'applicationId',
        'Select an existing application for this follow-up.',
      ],
      [
        'missing title',
        { applicationId: 1, dueDate: '2026-12-18' },
        'title',
        'Enter a task title, for example "Follow up with recruiter".',
      ],
      [
        'title shorter than 3 characters',
        { applicationId: 1, title: 'Hi', dueDate: '2026-12-18' },
        'title',
        'Task title must be at least 3 characters.',
      ],
      [
        'title longer than 120 characters',
        { applicationId: 1, title: 'a'.repeat(121), dueDate: '2026-12-18' },
        'title',
        'Task title cannot exceed 120 characters.',
      ],
      [
        'description exceeds 1000 characters',
        { applicationId: 1, title: 'Follow up', description: 'a'.repeat(1001), dueDate: '2026-12-18' },
        'description',
        'Description cannot exceed 1,000 characters.',
      ],
      [
        'missing dueDate',
        { applicationId: 1, title: 'Follow up' },
        'dueDate',
        'Choose a due date for this task.',
      ],
      [
        'invalid date format',
        { applicationId: 1, title: 'Follow up', dueDate: '18-12-2026' },
        'dueDate',
        'Enter a valid date.',
      ],
      [
        'invalid calendar date',
        { applicationId: 1, title: 'Follow up', dueDate: '2026-02-30' },
        'dueDate',
        'Enter a valid calendar date.',
      ],
      [
        'unsupported status',
        { applicationId: 1, title: 'Follow up', dueDate: '2026-12-18', status: 'OVERDUE' },
        'status',
        'Choose a valid follow-up status.',
      ],
      [
        'unsupported reminderMinutes',
        { applicationId: 1, title: 'Follow up', dueDate: '2026-12-18', reminderMinutes: 123 },
        'reminderMinutes',
        'Select a valid reminder option.',
      ],
    ])('returns 400 VALIDATION_ERROR for %s', async (_label, payload, field, message) => {
      const createSpy = vi.spyOn(prisma.followUp, 'create');

      const res = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field, message })])
      );
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/follow-ups', () => {
    it('retrieves all user follow-ups sorted by dueDate asc, id asc', async () => {
      const findManySpy = vi.spyOn(prisma.followUp, 'findMany').mockResolvedValueOnce([
        makeFollowUpRow({ id: 3, dueDate: new Date('2026-12-14T00:00:00.000Z'), status: 'COMPLETED' }),
        makeFollowUpRow({ id: 1, dueDate: new Date('2026-12-16T00:00:00.000Z'), status: 'PENDING' }),
      ]);

      const res = await request(app)
        .get('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.items[0].overdue).toBe(false);
      expect(res.body.items[1].overdue).toBe(true);
      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [{ application: { userId: USER_ID } }] },
          orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        })
      );
    });

    it('returns empty list when no follow-ups match', async () => {
      vi.spyOn(prisma.followUp, 'findMany').mockResolvedValueOnce([]);

      const res = await request(app)
        .get('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ items: [] });
    });

    it('combines keyword, status, applicationId, from, to, and overdue filters with AND', async () => {
      const findManySpy = vi.spyOn(prisma.followUp, 'findMany').mockResolvedValueOnce([]);

      const res = await request(app)
        .get('/api/follow-ups')
        .query({
          keyword: 'recruiter',
          status: 'PENDING',
          applicationId: '2',
          from: '2026-12-14',
          to: '2026-12-20',
          overdue: 'true',
        })
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { application: { userId: USER_ID } },
              { status: 'PENDING' },
              { applicationId: 2 },
              { dueDate: { gte: new Date('2026-12-14T00:00:00.000Z') } },
              { dueDate: { lte: new Date('2026-12-20T00:00:00.000Z') } },
              { status: 'PENDING', dueDate: { lt: new Date('2026-12-18T00:00:00.000Z') } },
              {
                OR: [
                  { title: { contains: 'recruiter', mode: 'insensitive' } },
                  { description: { contains: 'recruiter', mode: 'insensitive' } },
                  { application: { companyName: { contains: 'recruiter', mode: 'insensitive' } } },
                  { application: { jobTitle: { contains: 'recruiter', mode: 'insensitive' } } },
                ],
              },
            ],
          },
        })
      );
    });
  });

  describe('GET /api/follow-ups/summary', () => {
    it('returns open, overdue, inPeriod, and completed counts ignoring keyword and status', async () => {
      const countSpy = vi
        .spyOn(prisma.followUp, 'count')
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(3);

      const res = await request(app)
        .get('/api/follow-ups/summary')
        .query({
          from: '2026-12-14',
          to: '2026-12-20',
          keyword: 'ignored',
          status: 'CANCELLED',
        })
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        open: 5,
        overdue: 2,
        inPeriod: 4,
        completed: 3,
      });
      expect(countSpy).toHaveBeenNthCalledWith(1, {
        where: { application: { userId: USER_ID }, status: 'PENDING' },
      });
      expect(countSpy).toHaveBeenNthCalledWith(2, {
        where: {
          application: { userId: USER_ID },
          status: 'PENDING',
          dueDate: { lt: new Date('2026-12-18T00:00:00.000Z') },
        },
      });
      expect(countSpy).toHaveBeenNthCalledWith(3, {
        where: {
          application: { userId: USER_ID },
          dueDate: {
            gte: new Date('2026-12-14T00:00:00.000Z'),
            lte: new Date('2026-12-20T00:00:00.000Z'),
          },
        },
      });
      expect(countSpy).toHaveBeenNthCalledWith(4, {
        where: { application: { userId: USER_ID }, status: 'COMPLETED' },
      });
    });

    it('counts all user follow-ups in inPeriod when from and to are omitted', async () => {
      const countSpy = vi
        .spyOn(prisma.followUp, 'count')
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(6)
        .mockResolvedValueOnce(2);

      const res = await request(app)
        .get('/api/follow-ups/summary')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        open: 3,
        overdue: 1,
        inPeriod: 6,
        completed: 2,
      });
      expect(countSpy).toHaveBeenNthCalledWith(1, {
        where: { application: { userId: USER_ID }, status: 'PENDING' },
      });
      expect(countSpy).toHaveBeenNthCalledWith(2, {
        where: {
          application: { userId: USER_ID },
          status: 'PENDING',
          dueDate: { lt: new Date('2026-12-18T00:00:00.000Z') },
        },
      });
      expect(countSpy).toHaveBeenNthCalledWith(3, {
        where: { application: { userId: USER_ID } },
      });
      expect(countSpy).toHaveBeenNthCalledWith(4, {
        where: { application: { userId: USER_ID }, status: 'COMPLETED' },
      });
    });

    it('returns 400 VALIDATION_ERROR when from is later than to', async () => {
      const res = await request(app)
        .get('/api/follow-ups/summary?from=2026-12-20&to=2026-12-14')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/follow-ups/:id', () => {
    it('returns 200 with follow-up detail for owner', async () => {
      vi.spyOn(prisma.followUp, 'findFirst').mockResolvedValueOnce(
        makeFollowUpRow({ dueDate: new Date('2026-12-17T00:00:00.000Z') })
      );

      const res = await request(app)
        .get('/api/follow-ups/1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(1);
      expect(res.body.overdue).toBe(true);
    });

    it('returns 404 when follow-up does not exist or belongs to another user', async () => {
      vi.spyOn(prisma.followUp, 'findFirst').mockResolvedValueOnce(null);

      const res = await request(app)
        .get('/api/follow-ups/999')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  describe('PATCH /api/follow-ups/:id', () => {
    it('updates partial fields, clears description with null, and recalculates overdue', async () => {
      const existing = makeFollowUpRow({
        dueDate: new Date('2026-12-17T00:00:00.000Z'),
        status: 'PENDING',
      });
      const updated = makeFollowUpRow({
        title: 'Follow up with HR',
        description: null,
        dueDate: new Date('2026-12-17T00:00:00.000Z'),
        status: 'COMPLETED',
        updatedAt: new Date('2026-12-18T03:00:00.000Z'),
      });

      const txMock = {
        followUp: {
          findFirst: vi.fn().mockResolvedValueOnce(existing),
          update: vi.fn().mockResolvedValueOnce(updated),
        },
        application: {
          findFirst: vi.fn(),
        },
      };
      vi.spyOn(prisma, '$transaction').mockImplementationOnce((cb) => cb(txMock));

      const res = await request(app)
        .patch('/api/follow-ups/1')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Follow up with HR',
          description: null,
          status: 'COMPLETED',
          userId: 999,
        });

      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Follow up with HR');
      expect(res.body.description).toBeNull();
      expect(res.body.status).toBe('COMPLETED');
      expect(res.body.overdue).toBe(false);
      expect(txMock.followUp.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 1 },
          data: {
            title: 'Follow up with HR',
            description: null,
            status: 'COMPLETED',
          },
        })
      );
    });

    it('allows changing status from COMPLETED back to PENDING', async () => {
      const existing = makeFollowUpRow({
        dueDate: new Date('2026-12-17T00:00:00.000Z'),
        status: 'COMPLETED',
      });
      const updated = makeFollowUpRow({
        dueDate: new Date('2026-12-17T00:00:00.000Z'),
        status: 'PENDING',
      });

      const txMock = {
        followUp: {
          findFirst: vi.fn().mockResolvedValueOnce(existing),
          update: vi.fn().mockResolvedValueOnce(updated),
        },
        application: {
          findFirst: vi.fn(),
        },
      };
      vi.spyOn(prisma, '$transaction').mockImplementationOnce((cb) => cb(txMock));

      const res = await request(app)
        .patch('/api/follow-ups/1')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'PENDING' });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('PENDING');
      expect(res.body.overdue).toBe(true);
    });

    it('rejects changing applicationId to another user application with 404', async () => {
      const existing = makeFollowUpRow({ applicationId: 1 });
      const txMock = {
        followUp: {
          findFirst: vi.fn().mockResolvedValueOnce(existing),
          update: vi.fn(),
        },
        application: {
          findFirst: vi.fn().mockResolvedValueOnce(null),
        },
      };
      vi.spyOn(prisma, '$transaction').mockImplementationOnce((cb) => cb(txMock));

      const res = await request(app)
        .patch('/api/follow-ups/1')
        .set('Authorization', `Bearer ${token}`)
        .send({ applicationId: 999 });

      expect(res.status).toBe(404);
      expect(txMock.followUp.update).not.toHaveBeenCalled();
    });

    it('returns 404 when updating a nonexistent follow-up', async () => {
      const txMock = {
        followUp: {
          findFirst: vi.fn().mockResolvedValueOnce(null),
          update: vi.fn(),
        },
      };
      vi.spyOn(prisma, '$transaction').mockImplementationOnce((cb) => cb(txMock));

      const res = await request(app)
        .patch('/api/follow-ups/999')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'CANCELLED' });

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });

    it.each([0, 1440, 5760, 11520])('updates reminderMinutes=%i on PATCH', async (minutes) => {
      const existing = makeFollowUpRow();
      const updated = makeFollowUpRow({ reminderMinutes: minutes });
      const txMock = {
        followUp: {
          findFirst: vi.fn().mockResolvedValueOnce(existing),
          update: vi.fn().mockResolvedValueOnce(updated),
        },
      };
      vi.spyOn(prisma, '$transaction').mockImplementationOnce((cb) => cb(txMock));

      const res = await request(app)
        .patch('/api/follow-ups/1')
        .set('Authorization', `Bearer ${token}`)
        .send({ reminderMinutes: minutes });

      expect(res.status).toBe(200);
      expect(res.body.reminderMinutes).toBe(minutes);
      expect(txMock.followUp.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 1 },
          data: { reminderMinutes: minutes },
        })
      );
    });

    it('returns 400 for unsupported reminderMinutes on PATCH', async () => {
      const txSpy = vi.spyOn(prisma, '$transaction');

      const res = await request(app)
        .patch('/api/follow-ups/1')
        .set('Authorization', `Bearer ${token}`)
        .send({ reminderMinutes: 999 });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'reminderMinutes',
            message: 'Select a valid reminder option.',
          }),
        ])
      );
      expect(txSpy).not.toHaveBeenCalled();
    });

    it('returns 400 for empty PATCH body', async () => {
      const txSpy = vi.spyOn(prisma, '$transaction');

      const res = await request(app)
        .patch('/api/follow-ups/1')
        .set('Authorization', `Bearer ${token}`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.message).toBe('Send at least one follow-up field');
      expect(txSpy).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/follow-ups/:id', () => {
    it('deletes an owned follow-up and returns 204', async () => {
      const deleteSpy = vi
        .spyOn(prisma.followUp, 'deleteMany')
        .mockResolvedValueOnce({ count: 1 });

      const res = await request(app)
        .delete('/api/follow-ups/1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(204);
      expect(res.text).toBe('');
      expect(deleteSpy).toHaveBeenCalledWith({
        where: { id: 1, application: { userId: USER_ID } },
      });
    });

    it('returns 404 when deleting nonexistent or other user follow-up', async () => {
      vi.spyOn(prisma.followUp, 'deleteMany').mockResolvedValueOnce({ count: 0 });

      const res = await request(app)
        .delete('/api/follow-ups/999')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  describe('Timezone and boundary overdue checks (2026-12-18 Asia/Ho_Chi_Minh)', () => {
    it.each([
      ['2026-12-17', 'PENDING', true],
      ['2026-12-18', 'PENDING', false],
      ['2026-12-19', 'PENDING', false],
      ['2026-12-17', 'COMPLETED', false],
      ['2026-12-17', 'CANCELLED', false],
    ])('dueDate=%s status=%s => overdue=%s', async (dueDate, status, expectedOverdue) => {
      vi.spyOn(prisma.followUp, 'findFirst').mockResolvedValueOnce(
        makeFollowUpRow({
          dueDate: new Date(`${dueDate}T00:00:00.000Z`),
          status,
        })
      );

      const res = await request(app)
        .get('/api/follow-ups/1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.overdue).toBe(expectedOverdue);
    });
  });

  describe('Idempotency-Key duplicate submission protection (BR-CF-21)', () => {
    const payload = {
      applicationId: 1,
      title: 'Follow up with recruiter',
      dueDate: '2026-12-20',
      reminderMinutes: 1440,
    };

    it('rejects empty or oversized Idempotency-Key headers with 400', async () => {
      const emptyRes = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', '   ')
        .send(payload);
      expect(emptyRes.status).toBe(400);
      expect(emptyRes.body.code).toBe('VALIDATION_ERROR');

      const longRes = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', 'k'.repeat(129))
        .send(payload);
      expect(longRes.status).toBe(400);
      expect(longRes.body.code).toBe('VALIDATION_ERROR');
    });

    it('creates follow-up and persists idempotency key on first request', async () => {
      vi.spyOn(prisma.followUpIdempotencyKey, 'findUnique').mockResolvedValueOnce(null);
      const createdRow = makeFollowUpRow({
        dueDate: new Date('2026-12-20T00:00:00.000Z'),
        reminderMinutes: 1440,
      });
      const txMock = {
        application: { findFirst: vi.fn().mockResolvedValueOnce(APP_SUMMARY) },
        followUp: { create: vi.fn().mockResolvedValueOnce(createdRow) },
        followUpIdempotencyKey: { create: vi.fn().mockResolvedValueOnce({ id: 1 }) },
      };
      vi.spyOn(prisma, '$transaction').mockImplementationOnce((cb) => cb(txMock));

      const res = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', 'req-123')
        .send(payload);

      expect(res.status).toBe(201);
      expect(res.body.id).toBe(1);
      expect(txMock.followUpIdempotencyKey.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: USER_ID,
            key: 'req-123',
            followUpId: 1,
          }),
        })
      );
    });

    it('returns 409 IDEMPOTENCY_CONFLICT when reusing a key with a different payload', async () => {
      vi.spyOn(prisma.followUpIdempotencyKey, 'findUnique').mockResolvedValueOnce({
        id: 1,
        userId: USER_ID,
        key: 'req-123',
        requestHash: 'different-hash',
        followUpId: 1,
      });

      const res = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', 'req-123')
        .send(payload);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('IDEMPOTENCY_CONFLICT');
    });

    it('handles concurrent P2002 race by returning the winning follow-up record', async () => {
      const crypto = require('crypto');
      const requestHash = crypto
        .createHash('sha256')
        .update(
          JSON.stringify({
            applicationId: 1,
            title: 'Follow up with recruiter',
            description: null,
            dueDate: '2026-12-20',
            reminderMinutes: 1440,
            status: 'PENDING',
          })
        )
        .digest('hex');

      const winnerRow = makeFollowUpRow({
        id: 42,
        dueDate: new Date('2026-12-20T00:00:00.000Z'),
        reminderMinutes: 1440,
      });

      vi.spyOn(prisma.followUpIdempotencyKey, 'findUnique')
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 1,
          userId: USER_ID,
          key: 'race-key',
          requestHash,
          followUpId: 42,
        });
      vi.spyOn(prisma, '$transaction').mockRejectedValueOnce(
        Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
      );
      vi.spyOn(prisma.followUp, 'findFirst').mockResolvedValueOnce(winnerRow);

      const res = await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', 'race-key')
        .send(payload);

      expect(res.status).toBe(201);
      expect(res.body.id).toBe(42);
    });
  });
});
