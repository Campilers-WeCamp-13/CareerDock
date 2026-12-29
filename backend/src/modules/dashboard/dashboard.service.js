const prisma = require('../../shared/config/prisma');
const {
  getTodayInVietnam,
  parseCalendarDate,
  formatDateOnly,
  isFollowUpOverdue,
  VIETNAM_TIMEZONE,
} = require('../../shared/utils/date');

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_INACTIVITY_THRESHOLD_DAYS = 14;
const TOP_BREAKDOWN_LIMIT = 8;
const ACTIVE_STATUSES = new Set(['APPLIED', 'IN_PROGRESS', 'INTERVIEW']);
const ACTIVE_APPLICATION_STATUSES = ['APPLIED', 'IN_PROGRESS', 'INTERVIEW'];

function addCalendarDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function getCurrentWeekStart(todayDate) {
  const dayOfWeek = todayDate.getUTCDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  return addCalendarDays(todayDate, -daysSinceMonday);
}

function getCurrentTimeInVietnam(now) {
  const time = now.toLocaleTimeString('en-GB', {
    timeZone: VIETNAM_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  return new Date(`1970-01-01T${time}.000Z`);
}

function formatTimeOnly(value) {
  return value.toISOString().slice(11, 16);
}

function addMinutesToTime(time, durationMinutes) {
  const [hours, minutes] = time.split(':').map(Number);
  const totalMinutes = hours * 60 + minutes + durationMinutes;
  const endHours = Math.floor(totalMinutes / 60);
  const endMinutes = totalMinutes % 60;

  return `${String(endHours).padStart(2, '0')}:${String(endMinutes).padStart(2, '0')}`;
}

function formatWorkspaceInterview(row) {
  const startTime = formatTimeOnly(row.startTime);

  return {
    id: row.id,
    applicationId: row.applicationId,
    application: row.application
      ? {
          id: row.application.id,
          companyName: row.application.companyName,
          jobTitle: row.application.jobTitle,
        }
      : undefined,
    round: row.round,
    interviewType: row.interviewType,
    interviewDate: formatDateOnly(row.interviewDate),
    startTime,
    durationMinutes: row.durationMinutes,
    endTime: addMinutesToTime(startTime, row.durationMinutes),
    reminderMinutes: row.reminderMinutes,
    color: row.color,
    locationOrMeetingUrl: row.locationOrMeetingUrl,
    skills: row.skills,
    notes: row.notes,
    lessonsLearned: row.lessonsLearned,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function formatWorkspaceFollowUp(row, todayStr) {
  const dueDate = formatDateOnly(row.dueDate);

  return {
    id: row.id,
    applicationId: row.applicationId,
    application: row.application
      ? {
          id: row.application.id,
          companyName: row.application.companyName,
          jobTitle: row.application.jobTitle,
        }
      : undefined,
    title: row.title,
    description: row.description,
    dueDate,
    status: row.status,
    reminderMinutes: row.reminderMinutes ?? 1440,
    overdue: isFollowUpOverdue(row.status, dueDate, todayStr),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Build My Workspace data for the authenticated user.
 * Today, the current time, and the current week use Asia/Ho_Chi_Minh.
 */
async function getWorkspace(userId) {
  const now = new Date();
  const todayStr = getTodayInVietnam(now);
  const todayDate = parseCalendarDate(todayStr);
  const currentTime = getCurrentTimeInVietnam(now);
  const weekStartDate = getCurrentWeekStart(todayDate);
  const weekEndDate = addCalendarDays(weekStartDate, 6);

  const upcomingInterviewWhere = {
    application: { userId },
    status: 'SCHEDULED',
    OR: [
      { interviewDate: { gt: todayDate } },
      {
        interviewDate: todayDate,
        startTime: { gte: currentTime },
      },
    ],
  };

  const weekInterviewWhere = {
    application: { userId },
    status: 'SCHEDULED',
    interviewDate: {
      gte: todayDate,
      lte: weekEndDate,
    },
    OR: [
      { interviewDate: { gt: todayDate } },
      {
        interviewDate: todayDate,
        startTime: { gte: currentTime },
      },
    ],
  };

  const pendingFollowUpWhere = {
    application: { userId },
    status: 'PENDING',
  };

  const upcomingFollowUpWhere = {
    ...pendingFollowUpWhere,
    dueDate: { gte: todayDate },
  };

  const weekFollowUpWhere = {
    ...upcomingFollowUpWhere,
    dueDate: {
      gte: todayDate,
      lte: weekEndDate,
    },
  };

  const applicationSummarySelect = {
    id: true,
    companyName: true,
    jobTitle: true,
  };

  const [
    activeApplications,
    upcomingInterviews,
    pendingFollowUps,
    overdueFollowUps,
    weekInterviewRows,
    weekFollowUpRows,
    upcomingInterviewRows,
    upcomingFollowUpRows,
  ] = await Promise.all([
    prisma.application.count({
      where: {
        userId,
        status: { in: ACTIVE_APPLICATION_STATUSES },
      },
    }),

    prisma.interview.count({
      where: upcomingInterviewWhere,
    }),

    prisma.followUp.count({
      where: pendingFollowUpWhere,
    }),

    prisma.followUp.count({
      where: {
        ...pendingFollowUpWhere,
        dueDate: { lt: todayDate },
      },
    }),

    prisma.interview.findMany({
      where: weekInterviewWhere,
      select: {
        interviewDate: true,
      },
    }),

    prisma.followUp.findMany({
      where: weekFollowUpWhere,
      select: {
        dueDate: true,
      },
    }),

    prisma.interview.findMany({
      where: upcomingInterviewWhere,
      select: {
        id: true,
        applicationId: true,
        round: true,
        interviewType: true,
        interviewDate: true,
        startTime: true,
        durationMinutes: true,
        reminderMinutes: true,
        color: true,
        locationOrMeetingUrl: true,
        skills: true,
        notes: true,
        lessonsLearned: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        application: {
          select: applicationSummarySelect,
        },
      },
      orderBy: [
        { interviewDate: 'asc' },
        { startTime: 'asc' },
        { id: 'asc' },
      ],
      take: 3,
    }),

    prisma.followUp.findMany({
      where: upcomingFollowUpWhere,
      select: {
        id: true,
        applicationId: true,
        title: true,
        description: true,
        dueDate: true,
        status: true,
        reminderMinutes: true,
        createdAt: true,
        updatedAt: true,
        application: {
          select: applicationSummarySelect,
        },
      },
      orderBy: [
        { dueDate: 'asc' },
        { id: 'asc' },
      ],
      take: 3,
    }),
  ]);

  const weekDays = Array.from({ length: 7 }, (_, index) => ({
    date: formatDateOnly(addCalendarDays(weekStartDate, index)),
    interviews: 0,
    followUps: 0,
  }));

  const weekDaysByDate = new Map(weekDays.map(day => [day.date, day]));

  for (const interview of weekInterviewRows) {
    const date = formatDateOnly(interview.interviewDate);
    const day = weekDaysByDate.get(date);

    if (day) {
      day.interviews += 1;
    }
  }

  for (const followUp of weekFollowUpRows) {
    const date = formatDateOnly(followUp.dueDate);
    const day = weekDaysByDate.get(date);

    if (day) {
      day.followUps += 1;
    }
  }

  return {
    counts: {
      upcomingInterviews,
      pendingFollowUps,
      activeApplications,
      overdueFollowUps,
    },
    week: {
      days: weekDays,
    },
    upcomingInterviews: upcomingInterviewRows.map(formatWorkspaceInterview),
    upcomingFollowUps: upcomingFollowUpRows.map(row =>
      formatWorkspaceFollowUp(row, todayStr)
    ),
  };
}


/**
 * Compute inclusive start date (YYYY-MM-DD) for an insights range relative to Vietnam today.
 * e.g. range '30' = today and the 29 days before. Returns null for 'all'.
 */
function resolveRangeStart(range, todayStr) {
  if (range === 'all') {
    return null;
  }

  const days = Number(range);
  const todayDate = parseCalendarDate(todayStr);
  const startDate = new Date(todayDate.getTime() - (days - 1) * MS_PER_DAY);
  return formatDateOnly(startDate);
}

/**
 * Sort a label -> count map by count descending, then label ascending (lexicographic).
 */
function toSortedBreakdown(countMap) {
  return [...countMap.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      if (a.label < b.label) return -1;
      if (a.label > b.label) return 1;
      return 0;
    });
}

/**
 * Calculate rounded integer percentage, returning null when denominator is 0.
 */
function calcPercent(part, total) {
  if (total === 0) {
    return null;
  }
  return Math.round((part / total) * 100);
}

/**
 * Build Job search insights (PRD module 9 / OpenAPI GET /api/dashboard/insights)
 * strictly scoped to the authenticated user.
 */
async function getInsights(userId, { range = '60' } = {}) {
  const todayStr = getTodayInVietnam();
  const todayDate = parseCalendarDate(todayStr);
  const fromStr = resolveRangeStart(range, todayStr);
  const fromDate = fromStr ? parseCalendarDate(fromStr) : null;

  const cohortWhere = {
    userId,
    appliedDate: {
      lte: todayDate,
      ...(fromDate ? { gte: fromDate } : {}),
    },
  };

  // Query each entity separately in parallel to avoid join fan-out duplication and N+1 queries.
  const [user, cohortApps, cohortInterviews, cohortFollowUps, momentumRows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { inactivityThresholdDays: true },
    }),
    prisma.application.findMany({
      where: cohortWhere,
      select: {
        id: true,
        platform: true,
        jobTitle: true,
        status: true,
        appliedDate: true,
        statusUpdatedAt: true,
      },
    }),
    prisma.interview.findMany({
      where: { application: cohortWhere },
      select: {
        applicationId: true,
        status: true,
        interviewDate: true,
        application: {
          select: { appliedDate: true },
        },
      },
    }),
    prisma.followUp.findMany({
      where: { application: cohortWhere },
      select: {
        status: true,
        dueDate: true,
      },
    }),
    prisma.application.groupBy({
      by: ['appliedDate'],
      where: {
        userId,
        appliedDate: { lte: todayDate },
      },
      _count: { _all: true },
      orderBy: { appliedDate: 'asc' },
    }),
  ]);

  const thresholdDays = user?.inactivityThresholdDays ?? DEFAULT_INACTIVITY_THRESHOLD_DAYS;

  const pipeline = {
    APPLIED: 0,
    IN_PROGRESS: 0,
    INTERVIEW: 0,
    REJECTED: 0,
    OFFER: 0,
  };
  const platformCounts = new Map();
  const positionCounts = new Map();
  let offersCount = 0;
  let awaitingCount = 0;

  for (const app of cohortApps) {
    if (Object.prototype.hasOwnProperty.call(pipeline, app.status)) {
      pipeline[app.status] += 1;
    }

    if (app.status === 'OFFER') {
      offersCount += 1;
    }

    // OpenAPI v0.5.0: all custom platforms share the platform code OTHER.
    const platformLabel = app.platform;
    platformCounts.set(platformLabel, (platformCounts.get(platformLabel) ?? 0) + 1);

    positionCounts.set(app.jobTitle, (positionCounts.get(app.jobTitle) ?? 0) + 1);

    if (ACTIVE_STATUSES.has(app.status)) {
      const referenceDateStr = app.statusUpdatedAt
        ? getTodayInVietnam(app.statusUpdatedAt)
        : formatDateOnly(app.appliedDate);
      const referenceDate = parseCalendarDate(referenceDateStr);
      if (referenceDate) {
        const elapsedDays = Math.floor((todayDate.getTime() - referenceDate.getTime()) / MS_PER_DAY);
        if (elapsedDays >= thresholdDays) {
          awaitingCount += 1;
        }
      }
    }
  }

  const interviewStatus = {
    SCHEDULED: 0,
    COMPLETED: 0,
    CANCELLED: 0,
  };
  let validInterviewsCount = 0;
  const interviewedAppIds = new Set();

  for (const interview of cohortInterviews) {
    if (Object.prototype.hasOwnProperty.call(interviewStatus, interview.status)) {
      interviewStatus[interview.status] += 1;
    }

    if (interview.status === 'SCHEDULED' || interview.status === 'COMPLETED') {
      const interviewDateStr = formatDateOnly(interview.interviewDate);
      const appliedDateStr = formatDateOnly(interview.application?.appliedDate);
      if (interviewDateStr && appliedDateStr && interviewDateStr >= appliedDateStr) {
        validInterviewsCount += 1;
        interviewedAppIds.add(interview.applicationId);
      }
    }
  }

  const followUpStatus = {
    COMPLETED: 0,
    OVERDUE: 0,
    OPEN: 0,
  };
  let trackedFollowUps = 0;

  for (const followUp of cohortFollowUps) {
    if (followUp.status === 'COMPLETED') {
      followUpStatus.COMPLETED += 1;
      trackedFollowUps += 1;
    } else if (followUp.status === 'PENDING') {
      trackedFollowUps += 1;
      if (isFollowUpOverdue(followUp.status, followUp.dueDate, todayStr)) {
        followUpStatus.OVERDUE += 1;
      } else {
        followUpStatus.OPEN += 1;
      }
    }
  }

  const sortedPlatforms = toSortedBreakdown(platformCounts);
  const sortedPositions = toSortedBreakdown(positionCounts);

  const momentum = momentumRows.map((row) => ({
    date: formatDateOnly(row.appliedDate),
    count: row._count._all,
  }));

  const applicationsCount = cohortApps.length;

  return {
    range,
    from: fromStr,
    to: todayStr,
    applications: applicationsCount,
    interviews: {
      count: validInterviewsCount,
      applications: interviewedAppIds.size,
    },
    offers: {
      count: offersCount,
      percent: calcPercent(offersCount, applicationsCount),
    },
    followUpCompletion: {
      completed: followUpStatus.COMPLETED,
      tracked: trackedFollowUps,
      percent: calcPercent(followUpStatus.COMPLETED, trackedFollowUps),
    },
    breakdown: {
      pipeline,
      platforms: sortedPlatforms.slice(0, TOP_BREAKDOWN_LIMIT),
      positions: sortedPositions.slice(0, TOP_BREAKDOWN_LIMIT),
      platformsTotal: sortedPlatforms.length,
      positionsTotal: sortedPositions.length,
      interviewStatus,
      followUpStatus,
    },
    awaiting: {
      thresholdDays,
      count: awaitingCount,
    },
    momentum,
  };
}

module.exports = {
  getWorkspace,
  getInsights,
  resolveRangeStart,
  calcPercent,
};
