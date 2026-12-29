import { createRequire } from 'module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');
const prisma = require('../../shared/config/prisma');
const { signAccessToken } = require('../../shared/utils/jwt');

const USER_ID = 10;
const INTERVIEW_ID = 5;
const URL = '/api/interviews';
const DETAIL_URL = `${URL}/${INTERVIEW_ID}`;

const APPLICATION = {
  id: 1,
  companyName: 'Acme Vietnam',
  jobTitle: 'Backend Intern',
};

const VALID_BODY = {
  applicationId: APPLICATION.id,
  round: 'Technical Interview',
  interviewType: 'ONLINE',
  interviewDate: '2026-12-22',
  startTime: '14:00',
  durationMinutes: 60,
  locationOrMeetingUrl: 'https://meet.example.com/interview',
};

function makeInterviewRow(overrides = {}) {
  return {
    ...VALID_BODY,
    id: INTERVIEW_ID,
    application: APPLICATION,
    interviewDate: new Date('2026-12-22T00:00:00Z'),
    startTime: new Date('1970-01-01T14:00:00Z'),
    status: 'SCHEDULED',
    reminderMinutes: 15,
    color: 'BLUE',
    skills: ['SQL'],
    notes: null,
    lessonsLearned: null,
    createdAt: new Date('2026-12-20T03:00:00Z'),
    updatedAt: new Date('2026-12-20T03:00:00Z'),
    ...overrides,
  };
}

describe('interviews API routes', () => {
  let token;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-20T10:00:00+07:00'));
    token = signAccessToken(USER_ID);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function authenticated(method, path = URL) {
    return request(app)[method](path).set('Authorization', `Bearer ${token}`);
  }

  function mockWriteTransaction() {
    const tx = {
      application: {
        findFirst: vi.fn().mockResolvedValue({ id: APPLICATION.id }),
        update: vi.fn(),
      },
      interview: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(makeInterviewRow()),
        create: vi.fn().mockResolvedValue(makeInterviewRow()),
        update: vi.fn().mockResolvedValue(makeInterviewRow()),
      },
    };

    const transaction = vi.spyOn(prisma, '$transaction')
      .mockImplementation((operation) => operation(tx));

    return { tx, transaction };
  }

  function expectFieldError(res, field) {
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: expect.arrayContaining([expect.objectContaining({ field })]),
    });
  }

  it.each([
    ['get', URL],
    ['get', '/api/applications/1/interviews'],
    ['post', URL],
    ['patch', DETAIL_URL],
    ['delete', DETAIL_URL],
  ])('requires authentication for %s %s', async (method, path) => {
    const res = await request(app)[method](path);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });

  describe('POST /api/interviews', () => {
    it.each([0, 30])('creates an interview and preserves reminderMinutes=%s', async (reminderMinutes) => {
      const { tx } = mockWriteTransaction();
      tx.interview.create.mockResolvedValue(makeInterviewRow({ reminderMinutes }));

      const res = await authenticated('post').send({ ...VALID_BODY, reminderMinutes });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        id: INTERVIEW_ID,
        interviewDate: '2026-12-22',
        startTime: '14:00',
        endTime: '15:00',
        reminderMinutes,
      });
      expect(tx.application.findFirst).toHaveBeenCalledWith({
        where: { id: APPLICATION.id, userId: USER_ID },
        select: { id: true },
      });
      expect(tx.application.update).not.toHaveBeenCalled();
      expect(tx.interview.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          applicationId: APPLICATION.id,
          interviewDate: new Date('2026-12-22T00:00:00Z'),
          startTime: new Date('1970-01-01T14:00:00Z'),
          reminderMinutes,
        }),
      }));
    });

    it.each([
      ['round', ' '],
      ['interviewDate', '2026-02-30'],
      ['durationMinutes', 35],
      ['reminderMinutes', 20],
      ['locationOrMeetingUrl', 'ftp://meet.example.com'],
    ])('returns a field error for invalid %s', async (field, value) => {
      const { transaction } = mockWriteTransaction();

      const res = await authenticated('post').send({ ...VALID_BODY, [field]: value });

      expectFieldError(res, field);
      expect(transaction).not.toHaveBeenCalled();
    });

    it('rejects a scheduled interview in the past', async () => {
      const { transaction } = mockWriteTransaction();

      const res = await authenticated('post').send({
        ...VALID_BODY,
        interviewDate: '2026-12-20',
        startTime: '09:59',
      });

      expectFieldError(res, 'startTime');
      expect(transaction).not.toHaveBeenCalled();
    });

    it('returns 404 without creating when the application is outside the user scope', async () => {
      const { tx } = mockWriteTransaction();
      tx.application.findFirst.mockResolvedValue(null);

      const res = await authenticated('post').send(VALID_BODY);

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
      expect(tx.interview.create).not.toHaveBeenCalled();
    });

    it('rejects an overlapping interview across applications owned by the same user', async () => {
      const { tx } = mockWriteTransaction();
      tx.interview.findMany.mockResolvedValue([makeInterviewRow({
        applicationId: 2,
        round: 'HR Round',
        startTime: new Date('1970-01-01T14:30:00Z'),
      })]);

      const res = await authenticated('post').send(VALID_BODY);

      expectFieldError(res, 'startTime');
      expect(tx.interview.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: {
          application: { userId: USER_ID },
          interviewDate: new Date('2026-12-22T00:00:00Z'),
          status: { not: 'CANCELLED' },
        },
      }));
      expect(tx.interview.create).not.toHaveBeenCalled();
    });

    it('allows an interview that begins when the previous interview ends', async () => {
      const { tx } = mockWriteTransaction();
      tx.interview.findMany.mockResolvedValue([makeInterviewRow({
        startTime: new Date('1970-01-01T13:00:00Z'),
        durationMinutes: 60,
      })]);

      const res = await authenticated('post').send(VALID_BODY);

      expect(res.status).toBe(201);
      expect(tx.interview.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /api/interviews', () => {
    it('filters by keyword and returns the items wrapper', async () => {
      const findMany = vi.spyOn(prisma.interview, 'findMany').mockResolvedValue([
        makeInterviewRow(),
        makeInterviewRow({ id: 6, skills: ['Java'] }),
      ]);

      const res = await authenticated('get').query({
        keyword: 'sqL',
        status: 'SCHEDULED',
      });

      expect(res.status).toBe(200);
      expect(res.body.items.map((item) => item.id)).toEqual([INTERVIEW_ID]);
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { application: { userId: USER_ID }, status: 'SCHEDULED' },
      }));
    });

    it('rejects a reversed date range', async () => {
      const res = await authenticated('get').query({
        from: '2026-12-23',
        to: '2026-12-22',
      });

      expectFieldError(res, 'to');
    });

    it('routes summary to its own handler', async () => {
      vi.spyOn(prisma.interview, 'count')
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(1);
      vi.spyOn(prisma.interview, 'groupBy').mockResolvedValue([
        { applicationId: 1 },
        { applicationId: 2 },
      ]);
      vi.spyOn(prisma, '$transaction').mockImplementation(
        (operations) => Promise.all(operations),
      );

      const res = await authenticated('get', `${URL}/summary`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        total: 4,
        upcoming: 2,
        completed: 1,
        applications: 2,
      });
    });

    it('returns 404 when the interview is outside the user scope', async () => {
      const findFirst = vi.spyOn(prisma.interview, 'findFirst').mockResolvedValue(null);

      const res = await authenticated('get', DETAIL_URL);

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
      expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: INTERVIEW_ID, application: { userId: USER_ID } },
      }));
    });
  });

  describe('PATCH /api/interviews/:id', () => {
    it('allows editing only the notes of a past interview', async () => {
      const { tx } = mockWriteTransaction();
      const past = makeInterviewRow({ interviewDate: new Date('2026-12-19T00:00:00Z') });
      tx.interview.findFirst.mockResolvedValue(past);
      tx.interview.update.mockResolvedValue({ ...past, notes: 'Review SQL joins.' });

      const res = await authenticated('patch', DETAIL_URL).send({
        notes: 'Review SQL joins.',
      });

      expect(res.status).toBe(200);
      expect(res.body.notes).toBe('Review SQL joins.');
      expect(tx.interview.findMany).not.toHaveBeenCalled();
      expect(tx.interview.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: INTERVIEW_ID, application: { userId: USER_ID } },
        data: { notes: 'Review SQL joins.' },
      }));
    });

    it('excludes the edited interview when checking a new start time', async () => {
      const { tx } = mockWriteTransaction();
      tx.interview.update.mockResolvedValue(makeInterviewRow({
        startTime: new Date('1970-01-01T15:00:00Z'),
      }));

      const res = await authenticated('patch', DETAIL_URL).send({ startTime: '15:00' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ startTime: '15:00', endTime: '16:00' });
      expect(tx.interview.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: { not: INTERVIEW_ID } }),
      }));
    });

    it.each([
      ['interviewDate', '2026-12-23'],
      ['startTime', '15:00'],
      ['reminderMinutes', 30],
    ])('schedules the reminder email again when %s changes', async (field, value) => {
      const { tx } = mockWriteTransaction();

      const res = await authenticated('patch', DETAIL_URL).send({ [field]: value });

      expect(res.status).toBe(200);
      expect(tx.interview.update.mock.calls[0][0].data).toHaveProperty('reminderSentAt', null);
    });

    it('keeps the reminder as sent when the same schedule is saved again', async () => {
      const { tx } = mockWriteTransaction();
      const sent = makeInterviewRow({ reminderSentAt: new Date('2026-12-20T02:00:00Z') });
      tx.interview.findFirst.mockResolvedValue(sent);
      tx.interview.update.mockResolvedValue(sent);

      const res = await authenticated('patch', DETAIL_URL).send({
        interviewDate: '2026-12-22',
        startTime: '14:00',
        reminderMinutes: 15,
        notes: 'Bring a laptop.',
      });

      expect(res.status).toBe(200);
      expect(res.body).not.toHaveProperty('reminderSentAt');
      expect(tx.interview.update.mock.calls[0][0].data).not.toHaveProperty('reminderSentAt');
    });

    it('returns 404 without updating an interview outside the user scope', async () => {
      const { tx } = mockWriteTransaction();
      tx.interview.findFirst.mockResolvedValue(null);

      const res = await authenticated('patch', DETAIL_URL).send({ reminderMinutes: 0 });

      expect(res.status).toBe(404);
      expect(tx.interview.update).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/interviews/:id', () => {
    it.each([[1, 204], [0, 404]])('returns the expected status when %s row is deleted', async (count, status) => {
      const deleteMany = vi.spyOn(prisma.interview, 'deleteMany')
        .mockResolvedValue({ count });

      const res = await authenticated('delete', DETAIL_URL);

      expect(res.status).toBe(status);
      expect(deleteMany).toHaveBeenCalledWith({
        where: { id: INTERVIEW_ID, application: { userId: USER_ID } },
      });
    });
  });
});
