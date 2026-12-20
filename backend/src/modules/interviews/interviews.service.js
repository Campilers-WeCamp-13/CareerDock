const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');
const {
  formatDateOnly,
  getTodayInVietnam,
  parseCalendarDate,
  VIETNAM_TIMEZONE,
} = require('../../shared/utils/date');
const { parsePositiveInt } = require('../../shared/utils/pagination');
const {
  toMinutes,
  validateInterviewSchedule,
} = require('./interviews.validation');

const STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED'];
const SCHEDULE_FIELDS = ['interviewDate', 'startTime', 'durationMinutes', 'status'];

const includeApplication = {
  application: {
    select: { id: true, companyName: true, jobTitle: true },
  },
};

const orderBy = [
  { interviewDate: 'asc' },
  { startTime: 'asc' },
  { id: 'asc' },
];

function formatInterview(row) {
  const startTime = row.startTime.toISOString().slice(11, 16);
  const endMinutes = toMinutes(startTime) + row.durationMinutes;
  const hours = String(Math.floor(endMinutes / 60)).padStart(2, '0');
  const minutes = String(endMinutes % 60).padStart(2, '0');

  return {
    ...row,
    interviewDate: formatDateOnly(row.interviewDate),
    startTime,
    endTime: `${hours}:${minutes}`,
  };
}

function toDatabaseInput(input) {
  const data = { ...input };

  if (input.interviewDate !== undefined) {
    data.interviewDate = parseCalendarDate(input.interviewDate);
  }

  if (input.startTime !== undefined) {
    data.startTime = new Date(`1970-01-01T${input.startTime}:00.000Z`);
  }

  return data;
}

function notFound() {
  return new AppError(404, 'NOT_FOUND', 'Interview not found');
}

function getUpcomingWhere(now = new Date()) {
  const today = parseCalendarDate(getTodayInVietnam(now));
  const time = now.toLocaleTimeString('en-GB', {
    timeZone: VIETNAM_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const startTime = new Date(`1970-01-01T${time}:00.000Z`);

  return {
    status: 'SCHEDULED',
    OR: [
      { interviewDate: { gt: today } },
      { interviewDate: today, startTime: { gte: startTime } },
    ],
  };
}

function parseListQuery(query) {
  const errors = [];
  const addError = (field, message) => errors.push({ field, message });

  const keyword = typeof query.keyword === 'string' ? query.keyword.trim() : '';
  if (
    (query.keyword !== undefined && typeof query.keyword !== 'string') ||
    keyword.length > 100
  ) {
    addError('keyword', 'Enter a keyword of at most 100 characters.');
  }

  if (query.status !== undefined && !STATUSES.includes(query.status)) {
    addError('status', 'Select a valid interview status.');
  }

  if (
    query.upcoming !== undefined &&
    query.upcoming !== 'true' &&
    query.upcoming !== 'false'
  ) {
    addError('upcoming', 'Upcoming must be true or false.');
  }

  const applicationId = query.applicationId;
  const idResult = parsePositiveInt(
    typeof applicationId === 'string' || applicationId === undefined
      ? applicationId
      : 'invalid',
    'applicationId',
    undefined,
    2147483647,
  );

  if (idResult.error) errors.push(idResult.error);

  const from = parseCalendarDate(query.from);
  const to = parseCalendarDate(query.to);

  if (query.from !== undefined && !from) addError('from', 'Enter a valid start date.');
  if (query.to !== undefined && !to) addError('to', 'Enter a valid end date.');
  if (from && to && from > to) addError('to', 'End date must be on or after the start date.');

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', errors);
  }

  return {
    keyword: keyword.toLowerCase(),
    status: query.status,
    applicationId: idResult.value,
    upcoming: query.upcoming === 'true',
    from,
    to,
  };
}

async function assertOwnedApplication(db, userId, applicationId) {
  const application = await db.application.findFirst({
    where: { id: applicationId, userId },
    select: { id: true, status: true, interviewDate: true },
  });

  if (!application) {
    throw new AppError(404, 'NOT_FOUND', 'Application not found');
  }

  return application;
}

async function assertNoOverlap(db, userId, interview, excludedId) {
  if (interview.status === 'CANCELLED') return;

  const rows = await db.interview.findMany({
    where: {
      application: { userId },
      interviewDate: parseCalendarDate(interview.interviewDate),
      status: { not: 'CANCELLED' },
      ...(excludedId === undefined ? {} : { id: { not: excludedId } }),
    },
    select: { round: true, startTime: true, durationMinutes: true },
  });

  const start = toMinutes(interview.startTime);
  const end = start + interview.durationMinutes;

  const overlap = rows.find((row) => {
    const otherStart = toMinutes(row.startTime.toISOString().slice(11, 16));
    return start < otherStart + row.durationMinutes && otherStart < end;
  });

  if (overlap) {
    const time = overlap.startTime.toISOString().slice(11, 16);
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid interview data', [
      {
        field: 'startTime',
        message: `This time overlaps with "${overlap.round}" at ${time}. Choose another time.`,
      },
    ]);
  }
}

async function runWriteTransaction(operation) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: 'Serializable',
      });
    } catch (error) {
      if (error.code === 'P2025') throw notFound();
      if (error.code !== 'P2034') throw error;

      if (attempt === maxAttempts) {
        throw new AppError(409, 'CONFLICT', 'Interview schedule changed. Please retry.');
      }
    }
  }
}

/**
 * List interviews for an application owned by userId.
 */
async function listByApplication(userId, applicationId) {
  await assertOwnedApplication(prisma, userId, applicationId);

  const rows = await prisma.interview.findMany({
    where: { applicationId, application: { userId } },
    include: includeApplication,
    orderBy,
  });

  return rows.map(formatInterview);
}

/**
 * Add an interview to an application owned by userId.
 */
async function createForApplication(userId, applicationId, input) {
  const interview = { status: 'SCHEDULED', ...input, applicationId };
  validateInterviewSchedule(interview);

  return runWriteTransaction(async (tx) => {
    const application = await assertOwnedApplication(tx, userId, applicationId);
    await assertNoOverlap(tx, userId, interview);

    const row = await tx.interview.create({
      data: toDatabaseInput(interview),
      include: includeApplication,
    });

    if (application.status !== 'INTERVIEW') {
      const data = { status: 'INTERVIEW' };

      if (application.interviewDate === null) {
        data.interviewDate = parseCalendarDate(getTodayInVietnam());
      }

      await tx.application.update({
        where: { id: applicationId, userId },
        data,
      });
    }

    return formatInterview(row);
  });
}

/**
 * Update an interview owned by userId through its application.
 */
async function updateInterview(userId, interviewId, input) {
  return runWriteTransaction(async (tx) => {
    const where = { id: interviewId, application: { userId } };
    const current = await tx.interview.findFirst({ where });
    if (!current) throw notFound();

    if (input.applicationId !== undefined && input.applicationId !== current.applicationId) {
      await assertOwnedApplication(tx, userId, input.applicationId);
    }

    const interview = { ...formatInterview(current), ...input };
    const checksSchedule = SCHEDULE_FIELDS.some((field) => Object.hasOwn(input, field));

    if (checksSchedule) {
      validateInterviewSchedule(interview);
      await assertNoOverlap(tx, userId, interview, interviewId);
    } else if (Object.hasOwn(input, 'interviewType') || Object.hasOwn(input, 'locationOrMeetingUrl')) {
      // Skip the past-time check when only the type or location changes.
      validateInterviewSchedule({ ...interview, status: 'COMPLETED' });
    }

    const row = await tx.interview.update({
      where,
      data: toDatabaseInput(input),
      include: includeApplication,
    });

    return formatInterview(row);
  });
}

/**
 * Delete an interview owned by userId through its application.
 */
async function deleteInterview(userId, interviewId) {
  const result = await prisma.interview.deleteMany({
    where: { id: interviewId, application: { userId } },
  });

  if (result.count === 0) throw notFound();
}

/**
 * List the user's interviews for the schedule page and calendar.
 */
async function listInterviews(userId, query = {}) {
  const { keyword, status, applicationId, from, to, upcoming } = parseListQuery(query);
  const where = { application: { userId } };

  if (applicationId !== undefined) where.applicationId = applicationId;
  if (status) where.status = status;
  if (from || to) {
    where.interviewDate = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }

  if (upcoming) where.AND = [getUpcomingWhere()];

  const rows = await prisma.interview.findMany({
    where,
    include: includeApplication,
    orderBy,
  });

  const matching = keyword
    ? rows.filter((row) => [
        row.round,
        row.interviewType,
        row.application.companyName,
        row.application.jobTitle,
        ...row.skills,
      ].some((value) => value.toLowerCase().includes(keyword)))
    : rows;

  return matching.map(formatInterview);
}

async function getInterviewSummary(userId) {
  const where = { application: { userId } };

  const [total, upcoming, completed, applications] = await prisma.$transaction([
    prisma.interview.count({ where }),
    prisma.interview.count({ where: { ...where, ...getUpcomingWhere() } }),
    prisma.interview.count({ where: { ...where, status: 'COMPLETED' } }),
    prisma.interview.groupBy({ by: ['applicationId'], where }),
  ]);

  return { total, upcoming, completed, applications: applications.length };
}

async function getInterviewById(userId, interviewId) {
  const row = await prisma.interview.findFirst({
    where: { id: interviewId, application: { userId } },
    include: includeApplication,
  });

  if (!row) throw notFound();
  return formatInterview(row);
}

module.exports = {
  listByApplication,
  createForApplication,
  updateInterview,
  deleteInterview,
  listInterviews,
  getInterviewSummary,
  getInterviewById,
};