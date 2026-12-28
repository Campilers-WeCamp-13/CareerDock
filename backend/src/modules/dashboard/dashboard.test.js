import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');
const prisma = require('../../shared/config/prisma');
const { signAccessToken } = require('../../shared/utils/jwt');
const { validateInsightsQuery } = require('./dashboard.validation');
const { resolveRangeStart, calcPercent } = require('./dashboard.service');

const USER_ID = 42;

function authHeader(userId = USER_ID) {
  return `Bearer ${signAccessToken(userId)}`;
}

function mockInsightsQueries({
  user = { inactivityThresholdDays: 14 },
  applications = [],
  interviews = [],
  followUps = [],
  momentum = [],
} = {}) {
  vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce(user);
  vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce(applications);
  vi.spyOn(prisma.interview, 'findMany').mockResolvedValueOnce(interviews);
  vi.spyOn(prisma.followUp, 'findMany').mockResolvedValueOnce(followUps);
  vi.spyOn(prisma.application, 'groupBy').mockResolvedValueOnce(momentum);
}

describe('dashboard insights validation & helpers', () => {
  it('defaults range to 60 when omitted or empty', () => {
    expect(validateInsightsQuery({})).toEqual({ range: '60' });
    expect(validateInsightsQuery({ range: '' })).toEqual({ range: '60' });
  });

  it.each(['30', '60', '90', 'all'])('accepts valid range %s', (range) => {
    expect(validateInsightsQuery({ range })).toEqual({ range });
  });

  it.each(['15', '365', 'invalid', ['30', '60']])('rejects invalid range %j', (range) => {
    expect(() => validateInsightsQuery({ range })).toThrowError(/Invalid query parameters/);
  });

  it('computes inclusive range start dates and null for all', () => {
    expect(resolveRangeStart('30', '2026-12-17')).toBe('2026-11-18');
    expect(resolveRangeStart('60', '2026-12-17')).toBe('2026-10-19');
    expect(resolveRangeStart('90', '2026-12-17')).toBe('2026-09-19');
    expect(resolveRangeStart('all', '2026-12-17')).toBeNull();
  });

  it('calculates rounded percentages and returns null for zero denominator', () => {
    expect(calcPercent(1, 3)).toBe(33);
    expect(calcPercent(1, 5)).toBe(20);
    expect(calcPercent(0, 0)).toBeNull();
  });
});

describe('dashboard routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    // 2026-12-17T08:00:00+07:00
    vi.setSystemTime(new Date('2026-12-17T01:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('GET /api/dashboard requires authentication (401)', async () => {
    const res = await request(app).get('/api/dashboard');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });

  it('GET /api/dashboard/insights requires authentication (401)', async () => {
    const res = await request(app).get('/api/dashboard/insights');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });

  it('returns 400 VALIDATION_ERROR for unsupported range', async () => {
    const res = await request(app)
      .get('/api/dashboard/insights?range=15')
      .set('Authorization', authHeader());

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'range' })])
    );
  });

  it('returns zeroed metrics and null percentages for empty datasets', async () => {
    mockInsightsQueries();

    const res = await request(app)
      .get('/api/dashboard/insights')
      .set('Authorization', authHeader());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      range: '60',
      from: '2026-10-19',
      to: '2026-12-17',
      applications: 0,
      interviews: { count: 0, applications: 0 },
      offers: { count: 0, percent: null },
      followUpCompletion: { completed: 0, tracked: 0, percent: null },
      breakdown: {
        pipeline: {
          APPLIED: 0,
          IN_PROGRESS: 0,
          INTERVIEW: 0,
          REJECTED: 0,
          OFFER: 0,
        },
        platforms: [],
        positions: [],
        platformsTotal: 0,
        positionsTotal: 0,
        interviewStatus: {
          SCHEDULED: 0,
          COMPLETED: 0,
          CANCELLED: 0,
        },
        followUpStatus: {
          COMPLETED: 0,
          OVERDUE: 0,
          OPEN: 0,
        },
      },
      awaiting: { thresholdDays: 14, count: 0 },
      momentum: [],
    });
  });

  it('aggregates cohort metrics, avoids duplicate interview app counting, groups custom platforms as OTHER, and excludes cancelled follow-ups', async () => {
    mockInsightsQueries({
      user: { inactivityThresholdDays: 14 },
      applications: [
        {
          id: 1,
          platform: 'LINKEDIN',
          jobTitle: 'Junior Business Analyst',
          status: 'APPLIED',
          appliedDate: new Date('2026-12-01T00:00:00.000Z'),
          statusUpdatedAt: null, // 16 days ago -> awaiting
        },
        {
          id: 2,
          platform: 'LINKEDIN',
          jobTitle: 'Backend Intern',
          status: 'IN_PROGRESS',
          appliedDate: new Date('2026-11-20T00:00:00.000Z'),
          statusUpdatedAt: new Date('2026-12-10T03:00:00.000Z'), // 7 days ago -> not awaiting
        },
        {
          id: 3,
          platform: 'OTHER',
          jobTitle: 'QA Intern',
          status: 'INTERVIEW',
          appliedDate: new Date('2026-12-05T00:00:00.000Z'),
          statusUpdatedAt: null, // 12 days ago -> not awaiting
        },
        {
          id: 4,
          platform: 'OTHER',
          jobTitle: 'Data Analyst',
          status: 'REJECTED',
          appliedDate: new Date('2026-11-28T00:00:00.000Z'),
          statusUpdatedAt: null, // inactive status -> never awaiting
        },
        {
          id: 5,
          platform: 'ITVIEC',
          jobTitle: 'Junior Developer',
          status: 'OFFER',
          appliedDate: new Date('2026-12-09T00:00:00.000Z'),
          statusUpdatedAt: null, // inactive status -> never awaiting
        },
      ],
      interviews: [
        {
          applicationId: 3,
          status: 'SCHEDULED',
          interviewDate: new Date('2026-12-20T00:00:00.000Z'),
          application: { appliedDate: new Date('2026-12-05T00:00:00.000Z') },
        },
        {
          applicationId: 3, // same app -> should count 1 distinct app, 2 interviews
          status: 'COMPLETED',
          interviewDate: new Date('2026-12-10T00:00:00.000Z'),
          application: { appliedDate: new Date('2026-12-05T00:00:00.000Z') },
        },
        {
          applicationId: 2,
          status: 'SCHEDULED',
          interviewDate: new Date('2026-11-19T00:00:00.000Z'), // before appliedDate 2026-11-20 -> excluded from interviews metric
          application: { appliedDate: new Date('2026-11-20T00:00:00.000Z') },
        },
        {
          applicationId: 4,
          status: 'CANCELLED',
          interviewDate: new Date('2026-12-01T00:00:00.000Z'),
          application: { appliedDate: new Date('2026-11-28T00:00:00.000Z') },
        },
      ],
      followUps: [
        { status: 'COMPLETED', dueDate: new Date('2026-12-10T00:00:00.000Z') },
        { status: 'PENDING', dueDate: new Date('2026-12-16T00:00:00.000Z') }, // overdue
        { status: 'PENDING', dueDate: new Date('2026-12-17T00:00:00.000Z') }, // today -> open
        { status: 'CANCELLED', dueDate: new Date('2026-12-15T00:00:00.000Z') }, // ignored in tracked
      ],
      momentum: [
        { appliedDate: new Date('2026-01-10T00:00:00.000Z'), _count: { _all: 2 } }, // outside range -> still included
        { appliedDate: new Date('2026-11-20T00:00:00.000Z'), _count: { _all: 1 } },
      ],
    });

    const res = await request(app)
      .get('/api/dashboard/insights?range=60')
      .set('Authorization', authHeader());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      range: '60',
      from: '2026-10-19',
      to: '2026-12-17',
      applications: 5,
      interviews: { count: 2, applications: 1 },
      offers: { count: 1, percent: 20 },
      followUpCompletion: { completed: 1, tracked: 3, percent: 33 },
      breakdown: {
        pipeline: {
          APPLIED: 1,
          IN_PROGRESS: 1,
          INTERVIEW: 1,
          REJECTED: 1,
          OFFER: 1,
        },
        platforms: [
          { label: 'LINKEDIN', count: 2 },
          { label: 'OTHER', count: 2 },
          { label: 'ITVIEC', count: 1 },
        ],
        positions: [
          { label: 'Backend Intern', count: 1 },
          { label: 'Data Analyst', count: 1 },
          { label: 'Junior Business Analyst', count: 1 },
          { label: 'Junior Developer', count: 1 },
          { label: 'QA Intern', count: 1 },
        ],
        platformsTotal: 3,
        positionsTotal: 5,
        interviewStatus: {
          SCHEDULED: 2,
          COMPLETED: 1,
          CANCELLED: 1,
        },
        followUpStatus: {
          COMPLETED: 1,
          OVERDUE: 1,
          OPEN: 1,
        },
      },
      awaiting: { thresholdDays: 14, count: 1 },
      momentum: [
        { date: '2026-01-10', count: 2 },
        { date: '2026-11-20', count: 1 },
      ],
    });
  });

  it('caps positions breakdown to top 8 while reporting positionsTotal before truncation', async () => {
    const applications = Array.from({ length: 10 }, (_, idx) => ({
      id: idx + 1,
      platform: 'TOPCV',
      jobTitle: `Role ${String(idx + 1).padStart(2, '0')}`,
      status: 'APPLIED',
      appliedDate: new Date('2026-12-10T00:00:00.000Z'),
      statusUpdatedAt: null,
    }));

    mockInsightsQueries({ applications });

    const res = await request(app)
      .get('/api/dashboard/insights?range=30')
      .set('Authorization', authHeader());

    expect(res.status).toBe(200);
    expect(res.body.breakdown.positions).toHaveLength(8);
    expect(res.body.breakdown.positionsTotal).toBe(10);
    expect(res.body.breakdown.positions[0]).toEqual({ label: 'Role 01', count: 1 });
    expect(res.body.breakdown.positions[7]).toEqual({ label: 'Role 08', count: 1 });
  });

  it('scopes all Prisma queries to authenticated user id and supports range=all with from=null', async () => {
    mockInsightsQueries({ user: null });

    const res = await request(app)
      .get('/api/dashboard/insights?range=all')
      .set('Authorization', authHeader(99));

    expect(res.status).toBe(200);
    expect(res.body.range).toBe('all');
    expect(res.body.from).toBeNull();
    expect(res.body.awaiting.thresholdDays).toBe(14);

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 99 },
      select: { inactivityThresholdDays: true },
    });
    expect(prisma.application.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 99,
          appliedDate: { lte: new Date('2026-12-17T00:00:00.000Z') },
        },
      })
    );
    expect(prisma.interview.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          application: {
            userId: 99,
            appliedDate: { lte: new Date('2026-12-17T00:00:00.000Z') },
          },
        },
      })
    );
    expect(prisma.followUp.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          application: {
            userId: 99,
            appliedDate: { lte: new Date('2026-12-17T00:00:00.000Z') },
          },
        },
      })
    );
    expect(prisma.application.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 99,
          appliedDate: { lte: new Date('2026-12-17T00:00:00.000Z') },
        },
      })
    );
  });

  it('uses Asia/Ho_Chi_Minh timezone boundary for today, range start, and statusUpdatedAt', async () => {
    // 2026-12-16T18:00:00.000Z === 2026-12-17T01:00:00+07:00
    vi.setSystemTime(new Date('2026-12-16T18:00:00.000Z'));

    mockInsightsQueries({
      user: { inactivityThresholdDays: 5 },
      applications: [
        {
          id: 1,
          platform: 'LINKEDIN',
          jobTitle: 'Backend Dev',
          status: 'APPLIED',
          appliedDate: new Date('2026-12-01T00:00:00.000Z'),
          // 2026-12-11T17:30:00.000Z === 2026-12-12T00:30:00+07:00 -> 5 days before 2026-12-17
          statusUpdatedAt: new Date('2026-12-11T17:30:00.000Z'),
        },
      ],
    });

    const res = await request(app)
      .get('/api/dashboard/insights?range=90')
      .set('Authorization', authHeader());

    expect(res.status).toBe(200);
    expect(res.body.to).toBe('2026-12-17');
    expect(res.body.from).toBe('2026-09-19');
    expect(res.body.awaiting).toEqual({ thresholdDays: 5, count: 1 });
  });

  it('does not count active application as awaiting at thresholdDays - 1 or when statusUpdatedAt is recent', async () => {
    mockInsightsQueries({
      user: { inactivityThresholdDays: 14 },
      applications: [
        {
          id: 1,
          platform: 'LINKEDIN',
          jobTitle: 'Frontend Dev',
          status: 'APPLIED',
          // 13 days before 2026-12-17 -> just below threshold (14)
          appliedDate: new Date('2026-12-04T00:00:00.000Z'),
          statusUpdatedAt: null,
        },
        {
          id: 2,
          platform: 'TOPCV',
          jobTitle: 'QA Engineer',
          status: 'IN_PROGRESS',
          // Applied 20 days ago, but CDK-124 recorded a status change 3 days ago
          appliedDate: new Date('2026-11-27T00:00:00.000Z'),
          statusUpdatedAt: new Date('2026-12-14T03:00:00.000Z'),
        },
      ],
    });

    const res = await request(app)
      .get('/api/dashboard/insights?range=60')
      .set('Authorization', authHeader());

    expect(res.status).toBe(200);
    expect(res.body.awaiting).toEqual({ thresholdDays: 14, count: 0 });
  });

  it('returns null followUpCompletion percent and zero followUpStatus when only CANCELLED follow-ups exist', async () => {
    mockInsightsQueries({
      followUps: [
        { status: 'CANCELLED', dueDate: new Date('2026-12-10T00:00:00.000Z') },
        { status: 'CANCELLED', dueDate: new Date('2026-12-20T00:00:00.000Z') },
      ],
    });

    const res = await request(app)
      .get('/api/dashboard/insights?range=60')
      .set('Authorization', authHeader());

    expect(res.status).toBe(200);
    expect(res.body.followUpCompletion).toEqual({ completed: 0, tracked: 0, percent: null });
    expect(res.body.breakdown.followUpStatus).toEqual({ COMPLETED: 0, OVERDUE: 0, OPEN: 0 });
  });
});
