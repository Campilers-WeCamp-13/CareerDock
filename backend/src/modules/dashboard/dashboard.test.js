import { createRequire } from 'module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');
const prisma = require('../../shared/config/prisma');
const env = require('../../shared/config/env');
const { signAccessToken } = require('../../shared/utils/jwt');
const { validateInsightsQuery } = require('./dashboard.validation');
const { resolveRangeStart, calcPercent } = require('./dashboard.service');

const USER_ID = 42;
const TODAY = '2026-12-17';
const TODAY_DATE = new Date(`${TODAY}T00:00:00.000Z`);
const CREATED_AT = new Date('2026-12-16T10:00:00.000Z');
const ORIGINAL_JWT_SECRET = env.jwtSecret;
const asDate = date => new Date(`${date}T00:00:00.000Z`);

function authHeader(userId = USER_ID) {
  return `Bearer ${signAccessToken(userId)}`;
}

function interviewRow(id, date, time) {
  return {
    id,
    applicationId: 3,
    round: `Round ${id}`,
    interviewType: 'ONLINE',
    interviewDate: asDate(date),
    startTime: new Date(`1970-01-01T${time}:00.000Z`),
    durationMinutes: 60,
    reminderMinutes: 15,
    color: 'BLUE',
    locationOrMeetingUrl: 'https://meet.example.com/interview',
    skills: ['Communication'],
    notes: null,
    lessonsLearned: null,
    status: 'SCHEDULED',
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    application: { id: 3, companyName: 'Acme Vietnam', jobTitle: 'Backend Intern' },
  };
}

function followUpRow(id, dueDate) {
  return {
    id,
    applicationId: 3,
    title: `Task ${id}`,
    description: null,
    dueDate: asDate(dueDate),
    status: 'PENDING',
    reminderMinutes: 1440,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    application: { id: 3, companyName: 'Acme Vietnam', jobTitle: 'Backend Intern' },
  };
}

function mockWorkspace({
  activeApplications = 0,
  upcomingInterviews = 0,
  pendingFollowUps = 0,
  overdueFollowUps = 0,
  weekInterviews = [],
  weekFollowUps = [],
  interviewPreview = [],
  followUpPreview = [],
} = {}) {
  vi.spyOn(prisma.application, 'count').mockResolvedValueOnce(activeApplications);
  vi.spyOn(prisma.interview, 'count').mockResolvedValueOnce(upcomingInterviews);
  vi.spyOn(prisma.followUp, 'count')
    .mockResolvedValueOnce(pendingFollowUps)
    .mockResolvedValueOnce(overdueFollowUps);
  vi.spyOn(prisma.interview, 'findMany')
    .mockResolvedValueOnce(weekInterviews)
    .mockResolvedValueOnce(interviewPreview);
  vi.spyOn(prisma.followUp, 'findMany')
    .mockResolvedValueOnce(weekFollowUps)
    .mockResolvedValueOnce(followUpPreview);
}

function mockInsights({ user = { inactivityThresholdDays: 14 }, apps = [], interviews = [], followUps = [], momentum = [] } = {}) {
  vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(user);
  vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce(apps);
  vi.spyOn(prisma.interview, 'findMany').mockResolvedValueOnce(interviews);
  vi.spyOn(prisma.followUp, 'findMany').mockResolvedValueOnce(followUps);
  vi.spyOn(prisma.application, 'groupBy').mockResolvedValueOnce(momentum);
}

describe('dashboard module', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    env.jwtSecret = 'dashboard-test-secret';
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-17T01:00:00.000Z')); // 08:00 GMT+7
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    env.jwtSecret = ORIGINAL_JWT_SECRET;
  });

  describe('My Workspace (F07)', () => {
    it('requires authentication', async () => {
      const res = await request(app).get('/api/dashboard/workspace');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
    });

    it('returns zero counts and seven days for the current week when empty', async () => {
      mockWorkspace();
      const res = await request(app)
        .get('/api/dashboard/workspace')
        .set('Authorization', authHeader());

      expect(res.status).toBe(200);
      expect(res.body.counts).toEqual({
        upcomingInterviews: 0, pendingFollowUps: 0, activeApplications: 0, overdueFollowUps: 0,
      });
      expect(res.body.week.days.map(day => day.date)).toEqual([
        '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17',
        '2026-12-18', '2026-12-19', '2026-12-20',
      ]);
      expect(res.body.week.days.every(day => day.interviews === 0 && day.followUps === 0)).toBe(true);
      expect(res.body.upcomingInterviews).toEqual([]);
      expect(res.body.upcomingFollowUps).toEqual([]);
    });

    it('aggregates user data, applies upcoming filters, and caps the previews at three', async () => {
      mockWorkspace({
        activeApplications: 4,
        upcomingInterviews: 5,
        pendingFollowUps: 6,
        overdueFollowUps: 2,
        weekInterviews: [
          { interviewDate: asDate('2026-12-17') },
          { interviewDate: asDate('2026-12-18') },
        ],
        weekFollowUps: [
          { dueDate: asDate('2026-12-17') },
          { dueDate: asDate('2026-12-20') },
        ],
        interviewPreview: [
          interviewRow(1, '2026-12-17', '08:30'),
          interviewRow(2, '2026-12-18', '09:30'),
          interviewRow(3, '2026-12-20', '10:00'),
        ],
        followUpPreview: [
          followUpRow(11, '2026-12-17'),
          followUpRow(12, '2026-12-18'),
          followUpRow(13, '2026-12-20'),
        ],
      });

      const res = await request(app)
        .get('/api/dashboard/workspace')
        .set('Authorization', authHeader());

      expect(res.status).toBe(200);
      expect(res.body.counts).toEqual({
        upcomingInterviews: 5, pendingFollowUps: 6, activeApplications: 4, overdueFollowUps: 2,
      });
      expect(res.body.week.days.find(day => day.date === '2026-12-17')).toMatchObject({ interviews: 1, followUps: 1 });
      expect(res.body.week.days.find(day => day.date === '2026-12-18')).toMatchObject({ interviews: 1, followUps: 0 });
      expect(res.body.week.days.find(day => day.date === '2026-12-20')).toMatchObject({ interviews: 0, followUps: 1 });
      expect(res.body.upcomingInterviews).toHaveLength(3);
      expect(res.body.upcomingInterviews[0]).toMatchObject({
        id: 1, interviewDate: '2026-12-17', startTime: '08:30', endTime: '09:30',
        application: { id: 3, companyName: 'Acme Vietnam', jobTitle: 'Backend Intern' },
      });
      expect(res.body.upcomingFollowUps).toHaveLength(3);
      expect(res.body.upcomingFollowUps.every(item => !item.overdue)).toBe(true);

      expect(prisma.application.count).toHaveBeenCalledWith({
        where: { userId: USER_ID, status: { in: ['APPLIED', 'IN_PROGRESS', 'INTERVIEW'] } },
      });
      expect(prisma.interview.count).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({
          application: { userId: USER_ID },
          status: 'SCHEDULED',
          OR: [
            { interviewDate: { gt: TODAY_DATE } },
            { interviewDate: TODAY_DATE, startTime: { gte: new Date('1970-01-01T08:00:00.000Z') } },
          ],
        }),
      }));
      expect(prisma.interview.findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
        where: expect.objectContaining({
          application: { userId: USER_ID },
          interviewDate: { gte: TODAY_DATE, lte: asDate('2026-12-20') },
        }),
        select: { interviewDate: true },
      }));
      expect(prisma.followUp.count).toHaveBeenNthCalledWith(2, {
        where: { application: { userId: USER_ID }, status: 'PENDING', dueDate: { lt: TODAY_DATE } },
      });
      expect(prisma.followUp.findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
        where: {
          application: { userId: USER_ID },
          status: 'PENDING',
          dueDate: { gte: TODAY_DATE, lte: asDate('2026-12-20') },
        },
      }));
      expect(prisma.interview.findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
        where: expect.objectContaining({ application: { userId: USER_ID }, status: 'SCHEDULED' }),
        orderBy: [{ interviewDate: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
        take: 3,
      }));
      expect(prisma.followUp.findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
        where: {
          application: { userId: USER_ID }, status: 'PENDING', dueDate: { gte: TODAY_DATE },
        },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        take: 3,
      }));
    });
  });

  describe('Job Search Insights (F09)', () => {
    it('requires authentication', async () => {
      const res = await request(app).get('/api/dashboard/insights');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
    });

    it('defaults and validates the cohort range', () => {
      expect(validateInsightsQuery({})).toEqual({ range: '60' });
      for (const range of ['30', '60', '90', 'all']) {
        expect(validateInsightsQuery({ range })).toEqual({ range });
      }
      for (const range of ['15', ['30', '60']]) {
        expect(() => validateInsightsQuery({ range })).toThrow(/Invalid query parameters/);
      }
      expect(resolveRangeStart('30', TODAY)).toBe('2026-11-18');
      expect(resolveRangeStart('60', TODAY)).toBe('2026-10-19');
      expect(resolveRangeStart('90', TODAY)).toBe('2026-09-19');
      expect(resolveRangeStart('all', TODAY)).toBeNull();
      expect(calcPercent(1, 3)).toBe(33);
      expect(calcPercent(0, 0)).toBeNull();
    });

    it('returns 400 for an unsupported API range', async () => {
      const res = await request(app)
        .get('/api/dashboard/insights?range=15')
        .set('Authorization', authHeader());

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.errors).toEqual(expect.arrayContaining([
        expect.objectContaining({ field: 'range' }),
      ]));
    });

    it('returns empty values and null rates when there is no cohort data', async () => {
      mockInsights();
      const res = await request(app)
        .get('/api/dashboard/insights')
        .set('Authorization', authHeader());

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        range: '60', from: '2026-10-19', to: TODAY, applications: 0,
        interviews: { count: 0, applications: 0 },
        offers: { count: 0, percent: null },
        followUpCompletion: { completed: 0, tracked: 0, percent: null },
        awaiting: { thresholdDays: 14, count: 0 }, momentum: [],
      });
    });

    it('aggregates pipeline, valid interviews, awaiting and follow-up completion', async () => {
      mockInsights({
        apps: [
          { id: 1, platform: 'LINKEDIN', jobTitle: 'Junior BA', status: 'APPLIED', appliedDate: asDate('2026-12-01'), statusUpdatedAt: null },
          { id: 2, platform: 'LINKEDIN', jobTitle: 'Backend Intern', status: 'OFFER', appliedDate: asDate('2026-11-20'), statusUpdatedAt: new Date('2026-12-14T03:00:00.000Z') },
          { id: 3, platform: 'OTHER', jobTitle: 'Data Analyst', status: 'REJECTED', appliedDate: asDate('2026-11-28'), statusUpdatedAt: null },
          { id: 4, platform: 'TOPCV', jobTitle: 'QA Engineer', status: 'IN_PROGRESS', appliedDate: asDate('2026-11-01'), statusUpdatedAt: new Date('2026-12-14T03:00:00.000Z') },
        ],
        interviews: [
          { applicationId: 1, status: 'SCHEDULED', interviewDate: asDate('2026-12-20'), application: { appliedDate: asDate('2026-12-01') } },
          { applicationId: 1, status: 'COMPLETED', interviewDate: asDate('2026-12-10'), application: { appliedDate: asDate('2026-12-01') } },
          { applicationId: 2, status: 'CANCELLED', interviewDate: asDate('2026-12-01'), application: { appliedDate: asDate('2026-11-20') } },
        ],
        followUps: [
          { status: 'COMPLETED', dueDate: asDate('2026-12-10') },
          { status: 'PENDING', dueDate: asDate('2026-12-16') },
          { status: 'PENDING', dueDate: TODAY_DATE },
          { status: 'CANCELLED', dueDate: asDate('2026-12-15') },
        ],
        momentum: [
          { appliedDate: asDate('2026-01-10'), _count: { _all: 2 } },
          { appliedDate: asDate('2026-11-20'), _count: { _all: 1 } },
        ],
      });

      const res = await request(app)
        .get('/api/dashboard/insights?range=60')
        .set('Authorization', authHeader());

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        applications: 4,
        interviews: { count: 2, applications: 1 },
        offers: { count: 1, percent: 25 },
        followUpCompletion: { completed: 1, tracked: 3, percent: 33 },
        breakdown: {
          pipeline: { APPLIED: 1, IN_PROGRESS: 1, INTERVIEW: 0, REJECTED: 1, OFFER: 1 },
          platforms: [{ label: 'LINKEDIN', count: 2 }, { label: 'OTHER', count: 1 }, { label: 'TOPCV', count: 1 }],
          interviewStatus: { SCHEDULED: 1, COMPLETED: 1, CANCELLED: 1 },
          followUpStatus: { COMPLETED: 1, OVERDUE: 1, OPEN: 1 },
        },
        awaiting: { thresholdDays: 14, count: 1 },
        momentum: [{ date: '2026-01-10', count: 2 }, { date: '2026-11-20', count: 1 }],
      });
    });

    it('caps platform and position breakdowns at eight and isolates queries by user', async () => {
      mockInsights({
        user: null,
        apps: Array.from({ length: 10 }, (_, index) => ({
          id: index + 1,
          platform: `P${String(index + 1).padStart(2, '0')}`,
          jobTitle: `Role ${String(index + 1).padStart(2, '0')}`,
          status: 'APPLIED',
          appliedDate: TODAY_DATE,
          statusUpdatedAt: null,
        })),
      });

      const res = await request(app)
        .get('/api/dashboard/insights?range=all')
        .set('Authorization', authHeader(99));

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ range: 'all', from: null, to: TODAY });
      expect(res.body.breakdown.platforms).toHaveLength(8);
      expect(res.body.breakdown.positions).toHaveLength(8);
      expect(res.body.breakdown.platformsTotal).toBe(10);
      expect(res.body.breakdown.positionsTotal).toBe(10);
      expect(prisma.application.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { userId: 99, appliedDate: { lte: TODAY_DATE } },
      }));
      expect(prisma.interview.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { application: { userId: 99, appliedDate: { lte: TODAY_DATE } } },
      }));
      expect(prisma.followUp.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { application: { userId: 99, appliedDate: { lte: TODAY_DATE } } },
      }));
    });

    it('excludes cancelled follow-ups from completion rates and breakdowns', async () => {
      mockInsights({ followUps: [{ status: 'CANCELLED', dueDate: asDate('2026-12-10') }] });
      const res = await request(app)
        .get('/api/dashboard/insights')
        .set('Authorization', authHeader());

      expect(res.status).toBe(200);
      expect(res.body.followUpCompletion).toEqual({ completed: 0, tracked: 0, percent: null });
      expect(res.body.breakdown.followUpStatus).toEqual({ COMPLETED: 0, OVERDUE: 0, OPEN: 0 });
    });
  });
});
