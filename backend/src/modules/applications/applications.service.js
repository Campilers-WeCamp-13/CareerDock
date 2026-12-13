const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');
const { formatPaginatedResponse } = require('../../shared/utils/pagination');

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
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * List applications owned by the authenticated user with search, status filter, and pagination.
 */
async function listApplications(userId, { keyword, status, page, pageSize }) {
  const where = { userId };

  if (status) {
    where.status = status;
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
 * TODO(applications): Validate body in applications.validation.js and create via prisma.application.create.
 */
async function createApplication(_userId, _input) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Create application is not implemented yet');
}

/**
 * TODO(applications): Verify ownership (userId) and update partial fields via prisma.application.update.
 */
async function updateApplication(_userId, _applicationId, _input) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Update application is not implemented yet');
}

/**
 * TODO(applications): Delete only when owned by userId (404 NOT_FOUND otherwise).
 */
async function deleteApplication(_userId, _applicationId) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Delete application is not implemented yet');
}

module.exports = {
  formatApplication,
  listApplications,
  getApplicationById,
  createApplication,
  updateApplication,
  deleteApplication,
};
