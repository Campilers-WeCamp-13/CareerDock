const cron = require('node-cron');
const env = require('../../shared/config/env');
const prisma = require('../../shared/config/prisma');
const {
  formatDateOnly,
  getTodayInVietnam,
  parseCalendarDate,
  VIETNAM_TIMEZONE,
} = require('../../shared/utils/date');
const logger = require('../../shared/utils/logger');
const { sendInterviewReminderEmail } = require('../../shared/utils/mailer');

const EVERY_MINUTE = '* * * * *';
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
// The longest reminder option is 2880 minutes.
const MAX_REMINDER_DAYS = 2;

let isRunning = false;

/**
 * Interview dates and times are stored as Vietnam wall-clock time (UTC+7, no DST).
 */
function getInterviewStart({ interviewDate, startTime }) {
  const time = startTime.toISOString().slice(11, 16);
  return new Date(`${formatDateOnly(interviewDate)}T${time}:00+07:00`);
}

function isReminderDue(interview, now) {
  const start = getInterviewStart(interview).getTime();
  const remindAt = start - interview.reminderMinutes * MINUTE_MS;
  return remindAt <= now.getTime() && now.getTime() < start;
}

async function findDueInterviews(now) {
  const today = parseCalendarDate(getTodayInVietnam(now));

  const rows = await prisma.interview.findMany({
    where: {
      status: 'SCHEDULED',
      reminderMinutes: { gt: 0 },
      reminderSentAt: null,
      interviewDate: {
        gte: today,
        lte: new Date(today.getTime() + MAX_REMINDER_DAYS * DAY_MS),
      },
      application: { user: { interviewEmailEnabled: true } },
    },
    select: {
      id: true,
      round: true,
      interviewType: true,
      interviewDate: true,
      startTime: true,
      durationMinutes: true,
      reminderMinutes: true,
      application: {
        select: {
          companyName: true,
          jobTitle: true,
          user: { select: { email: true, fullName: true } },
        },
      },
    },
    orderBy: [{ interviewDate: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
  });

  return rows.filter((row) => isReminderDue(row, now));
}

/**
 * Mark the reminder as sent before sending, so two runs never send the same one.
 * Returns false when it was already claimed or the interview changed since it was read.
 */
async function claimReminder(interview, claimedAt) {
  const { count } = await prisma.interview.updateMany({
    where: {
      id: interview.id,
      status: 'SCHEDULED',
      reminderSentAt: null,
      interviewDate: interview.interviewDate,
      startTime: interview.startTime,
      reminderMinutes: interview.reminderMinutes,
      application: { user: { interviewEmailEnabled: true } },
    },
    data: { reminderSentAt: claimedAt },
  });

  return count === 1;
}

/**
 * Undo our own claim so the next run retries.
 */
async function releaseReminder(interviewId, claimedAt) {
  await prisma.interview.updateMany({
    where: { id: interviewId, reminderSentAt: claimedAt },
    data: { reminderSentAt: null },
  });
}

async function sendReminder(interview) {
  // Earlier emails in this run take time, so check again with the current time.
  const claimedAt = new Date();
  if (!isReminderDue(interview, claimedAt)) return false;
  if (!(await claimReminder(interview, claimedAt))) return false;

  const { application } = interview;

  try {
    await sendInterviewReminderEmail({
      to: application.user.email,
      fullName: application.user.fullName,
      companyName: application.companyName,
      jobTitle: application.jobTitle,
      round: interview.round,
      interviewType: interview.interviewType,
      startsAt: getInterviewStart(interview),
      durationMinutes: interview.durationMinutes,
      reminderMinutes: interview.reminderMinutes,
    });
    return true;
  } catch (err) {
    await releaseReminder(interview.id, claimedAt);
    throw err;
  }
}

/**
 * Email every reminder that is due. One failed email does not stop the others.
 */
async function sendDueInterviewReminders() {
  const interviews = await findDueInterviews(new Date());
  let sent = 0;
  let failed = 0;

  for (const interview of interviews) {
    try {
      if (await sendReminder(interview)) sent += 1;
    } catch (err) {
      failed += 1;
      logger.error('Interview reminder email failed', { interviewId: interview.id, err });
    }
  }

  if (sent > 0 || failed > 0) {
    logger.info('Interview reminder run finished', { sent, failed });
  }

  return { sent, failed };
}

/**
 * Run once, skipping when the previous run is still going. Never throws.
 */
async function runInterviewReminderJob() {
  if (isRunning) return;
  isRunning = true;

  try {
    await sendDueInterviewReminders();
  } catch (err) {
    logger.error('Interview reminder run failed', { err });
  } finally {
    isRunning = false;
  }
}

/**
 * Check now (to catch up after a restart), then at the start of every minute.
 */
function startInterviewReminderJob() {
  if (!env.databaseUrl || env.emailProvider !== 'brevo' || !env.emailApiKey || !env.emailFrom) {
    logger.warn('Interview reminder emails are off (database or email settings are missing)');
    return null;
  }

  const task = cron.schedule(EVERY_MINUTE, runInterviewReminderJob, {
    timezone: VIETNAM_TIMEZONE,
  });
  runInterviewReminderJob();
  logger.info('Interview reminder emails are on (checked every minute)');
  return task;
}

module.exports = {
  sendDueInterviewReminders,
  runInterviewReminderJob,
  startInterviewReminderJob,
};
