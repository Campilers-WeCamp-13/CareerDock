import { createRequire } from 'module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const cron = require('node-cron');
const env = require('../../shared/config/env');
const prisma = require('../../shared/config/prisma');
const {
  sendDueInterviewReminders,
  runInterviewReminderJob,
  startInterviewReminderJob,
} = require('./interviews.reminders');

const NOW = new Date('2026-12-22T13:45:00+07:00');

function makeRow(overrides = {}) {
  return {
    id: 5,
    round: 'Technical Interview',
    interviewType: 'ONLINE',
    interviewDate: new Date('2026-12-22T00:00:00Z'),
    startTime: new Date('1970-01-01T14:00:00Z'),
    durationMinutes: 60,
    reminderMinutes: 15,
    application: {
      companyName: 'Acme Vietnam',
      jobTitle: 'Backend Intern',
      user: { email: 'anh@example.com', fullName: 'Nguyen Anh' },
    },
    ...overrides,
  };
}

describe('interview reminder emails', () => {
  const originalEnv = { ...env };
  let findMany;
  let updateMany;
  let fetchMock;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    Object.assign(env, {
      databaseUrl: 'postgresql://localhost:5432/test',
      emailProvider: 'brevo',
      emailApiKey: 'test-key',
      emailFrom: 'no-reply@careerdock.example',
    });
    findMany = vi.spyOn(prisma.interview, 'findMany').mockResolvedValue([makeRow()]);
    updateMany = vi.spyOn(prisma.interview, 'updateMany').mockResolvedValue({ count: 1 });
    fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    Object.assign(env, originalEnv);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('claims the reminder, then sends one email', async () => {
    await expect(sendDueInterviewReminders()).resolves.toEqual({ sent: 1, failed: 0 });

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: 5, status: 'SCHEDULED', reminderSentAt: null }),
      data: { reminderSentAt: NOW },
    });
    expect(updateMany.mock.invocationCallOrder[0])
      .toBeLessThan(fetchMock.mock.invocationCallOrder[0]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).to).toEqual([{ email: 'anh@example.com' }]);
  });

  it('only reads scheduled, unsent interviews of users who want emails', async () => {
    await sendDueInterviewReminders();

    expect(findMany.mock.calls[0][0].where).toEqual({
      status: 'SCHEDULED',
      reminderMinutes: { gt: 0 },
      reminderSentAt: null,
      interviewDate: {
        gte: new Date('2026-12-22T00:00:00Z'),
        lte: new Date('2026-12-24T00:00:00Z'),
      },
      application: { user: { interviewEmailEnabled: true } },
    });
  });

  it.each([
    ['one second before the reminder time', '2026-12-22T13:44:59+07:00', 0],
    ['at the reminder time', '2026-12-22T13:45:00+07:00', 1],
    ['late but before the start', '2026-12-22T13:59:59+07:00', 1],
    ['when the interview starts', '2026-12-22T14:00:00+07:00', 0],
  ])('checks the reminder window %s', async (_name, now, sent) => {
    vi.setSystemTime(new Date(now));

    await expect(sendDueInterviewReminders()).resolves.toEqual({ sent, failed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(sent);
  });

  it('sends a 2-day reminder across midnight in Vietnam', async () => {
    vi.setSystemTime(new Date('2026-12-21T00:30:00+07:00'));
    findMany.mockResolvedValue([makeRow({
      interviewDate: new Date('2026-12-23T00:00:00Z'),
      startTime: new Date('1970-01-01T00:30:00Z'),
      reminderMinutes: 2880,
    })]);

    await expect(sendDueInterviewReminders()).resolves.toEqual({ sent: 1, failed: 0 });
    expect(findMany.mock.calls[0][0].where.interviewDate.lte)
      .toEqual(new Date('2026-12-23T00:00:00Z'));
  });

  it('does not send when another run already claimed the reminder', async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await expect(sendDueInterviewReminders()).resolves.toEqual({ sent: 0, failed: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('releases a failed reminder and still sends the next one', async () => {
    findMany.mockResolvedValue([makeRow(), makeRow({ id: 6 })]);
    fetchMock.mockRejectedValueOnce(new Error('Network down'));

    await expect(sendDueInterviewReminders()).resolves.toEqual({ sent: 1, failed: 1 });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 5, reminderSentAt: NOW },
      data: { reminderSentAt: null },
    });
    expect(updateMany).toHaveBeenCalledTimes(3);
  });

  it('skips a run while the previous one is still going, and recovers after an error', async () => {
    let fail;
    findMany.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));

    const first = runInterviewReminderJob();
    await runInterviewReminderJob();
    expect(findMany).toHaveBeenCalledTimes(1);

    fail(new Error('Connection refused'));
    await expect(first).resolves.toBeUndefined();

    await runInterviewReminderJob();
    expect(findMany).toHaveBeenCalledTimes(2);
  });

  it('checks once at startup and schedules a run every minute', async () => {
    const task = {};
    const schedule = vi.spyOn(cron, 'schedule').mockReturnValue(task);

    expect(startInterviewReminderJob()).toBe(task);
    expect(schedule).toHaveBeenCalledWith('* * * * *', runInterviewReminderJob, expect.any(Object));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it('stays off when email is not configured', () => {
    env.emailApiKey = '';
    const schedule = vi.spyOn(cron, 'schedule');

    expect(startInterviewReminderJob()).toBeNull();
    expect(schedule).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });
});
