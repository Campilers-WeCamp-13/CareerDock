const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');
const { formatPaginatedResponse } = require('../../shared/utils/pagination');
const {
  validateApplicationFieldDependencies,
  validateMilestoneDateOrder,
} = require('./applications.validation');
const { getTodayInVietnam, parseCalendarDate, formatDateOnly } = require('../../shared/utils/date');

// Stage date that is set when an application moves to that status.
// APPLIED uses appliedDate and REJECTED has no date, so neither is listed.
const STATUS_STAGE_DATE = {
  IN_PROGRESS: 'inProgressDate',
  INTERVIEW: 'interviewDate',
  OFFER: 'offerDate',
};

/**
 * Set the stage date of a new status to today, replacing a stored date (PRD v3.1, BR-VAPP-05 and BR-KANB-06).
 * A date sent in the same request wins; an explicit null counts as not sent.
 * Returns the extra fields to write ({} when there is nothing to set).
 */
function stageDateForStatus(newStatus, input) {
  const field = STATUS_STAGE_DATE[newStatus];
  if (!field || input[field]) return {};

  return { [field]: parseCalendarDate(getTodayInVietnam()) };
}

/**
 * Map a Prisma Application row into the API contract JSON shape.
 */
function formatApplication(row) {
  return {
    id: row.id,
    companyName: row.companyName,
    jobTitle: row.jobTitle,
    platform: row.platform,
    platformOtherName: row.platformOtherName,
    jobUrl: row.jobUrl,
    appliedDate:
      row.appliedDate instanceof Date
        ? row.appliedDate.toISOString().slice(0, 10)
        : row.appliedDate,
    status: row.status,
    location: row.location,
    salary: row.salary !== null && row.salary !== undefined ? Number(row.salary) : null,
    salaryCurrency: row.salaryCurrency,
    notes: row.notes,
    inProgressDate: formatDateOnly(row.inProgressDate) ?? null,
    interviewDate: formatDateOnly(row.interviewDate) ?? null,
    offerDate: formatDateOnly(row.offerDate) ?? null,
    statusUpdatedAt: row.statusUpdatedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * List applications owned by the authenticated user with search, status filter, platform filter, applied date range, and pagination.
 */
async function listApplications(userId, { keyword, status, platform, appliedFrom, appliedTo, page, pageSize }) {
  const where = { userId };

  if (status) {
    where.status = status;
  }

  if (platform) {
    where.platform = platform;
  }

  if (appliedFrom || appliedTo) {
    where.appliedDate = {};
    if (appliedFrom) {
      where.appliedDate.gte = appliedFrom;
    }
    if (appliedTo) {
      where.appliedDate.lte = appliedTo;
    }
  }

  if (keyword) {
    where.OR = [
      { companyName: { contains: keyword, mode: 'insensitive' } },
      { jobTitle: { contains: keyword, mode: 'insensitive' } },
    ];
  }

  const [rows, total] = await Promise.all([
    prisma.application.findMany({
      where,
      orderBy: [{ appliedDate: 'desc' }, { createdAt: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.application.count({ where }),
  ]);

  return formatPaginatedResponse(rows.map(formatApplication), {
    page,
    pageSize,
    total,
  });
}

/**
 * Fetch one application only if it belongs to the authenticated user.
 */
async function getApplicationById(userId, applicationId) {
  const row = await prisma.application.findFirst({
    where: { id: applicationId, userId },
  });

  if (!row) {
    throw new AppError(404, 'NOT_FOUND', 'Application not found');
  }

  return formatApplication(row);
}

/**
 * Validate body in applications.validation.js and create via prisma.application.create.
 */
async function createApplication(userId, input) {
  validateApplicationFieldDependencies(input);
  validateMilestoneDateOrder(input);
  const row = await prisma.application.create({
    data: { ...input, ...stageDateForStatus(input.status, input), userId },
  });

  return formatApplication(row);
}

/**
 *Verify ownership (userId) and update partial fields via prisma.application.update.
 */
async function updateApplication(userId, applicationId, input) {
  const where = { id: applicationId, userId };
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const row = await prisma.$transaction(async (tx) => {
        const current = await tx.application.findUnique({ where });
        if (!current) {
          throw new AppError(404, 'NOT_FOUND', 'Application not found');
        }

        validateApplicationFieldDependencies({ ...current, ...input });
        validateMilestoneDateOrder(input, current);

        const statusChange =
          input.status !== undefined && input.status !== current.status
            ? { ...stageDateForStatus(input.status, input), statusUpdatedAt: new Date() }
            : {};

        return tx.application.update({ where, data: { ...input, ...statusChange } });
      }, { isolationLevel: 'Serializable' });

      return formatApplication(row);
    } catch (err) {
      if (err.code === 'P2025') {
        throw new AppError(404, 'NOT_FOUND', 'Application not found');
      }

      if (err.code !== 'P2034') throw err;

      if (attempt === maxAttempts) {
        throw new AppError(409, 'CONFLICT', 'Application changed during update. Please retry.');
      }
    }
  }
}

/**
 * Delete only when owned by userId (404 NOT_FOUND otherwise).
 */
async function deleteApplication(userId, applicationId) {
  const result = await prisma.application.deleteMany({
    where: { id: applicationId, userId },
  });

  if (result.count === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Application not found');
  }
}

module.exports = {
  formatApplication,
  listApplications,
  getApplicationById,
  createApplication,
  updateApplication,
  deleteApplication,
};
