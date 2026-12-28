const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');
const {
  getTodayInVietnam,
  parseCalendarDate,
  formatDateOnly,
  isFollowUpOverdue,
} = require('../../shared/utils/date');

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_INACTIVITY_THRESHOLD_DAYS = 14;
const TOP_BREAKDOWN_LIMIT = 8;
const ACTIVE_STATUSES = new Set(['APPLIED', 'IN_PROGRESS', 'INTERVIEW']);

/**
 * Planned (Sprint 2): Compute dashboard summary (total, byStatus, upcoming interviews, follow-ups due).
 */
async function getSummary(_userId) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Dashboard summary is not implemented yet');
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
  getSummary,
  getInsights,
  resolveRangeStart,
  calcPercent,
};
