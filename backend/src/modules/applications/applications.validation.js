const AppError = require('../../shared/utils/AppError');
const { parsePositiveInt, parsePagination } = require('../../shared/utils/pagination');

const STATUSES = ['APPLIED', 'IN_PROGRESS', 'INTERVIEW', 'REJECTED', 'OFFER'];
const PLATFORMS = ['LINKEDIN', 'TOPCV', 'ITVIEC', 'OTHER'];

/**
 * Validate GET /api/applications query params (keyword, status, page, pageSize).
 */
function validateListQuery(query = {}) {
  const errors = [];

  const keyword = typeof query.keyword === 'string' ? query.keyword.trim() : '';
  if (keyword.length > 100) {
    errors.push({ field: 'keyword', message: 'Keyword must be at most 100 characters' });
  }

  let status;
  if (query.status !== undefined && query.status !== '') {
    if (!STATUSES.includes(query.status)) {
      errors.push({
        field: 'status',
        message: `Status must be one of: ${STATUSES.join(', ')}`,
      });
    } else {
      status = query.status;
    }
  }

  const pagination = parsePagination(query, { defaultPageSize: 10, maxPageSize: 50 });
  errors.push(...pagination.errors);

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', errors);
  }

  return {
    keyword,
    status,
    page: pagination.page,
    pageSize: pagination.pageSize,
  };
}

/**
 * Validate :id route parameter as a positive integer.
 */
function validateIdParam(rawId) {
  const result = parsePositiveInt(rawId, 'id');
  if (result.error || result.value === undefined) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid application id', [
      { field: 'id', message: 'Application id must be a positive integer' },
    ]);
  }
  return result.value;
}

module.exports = {
  STATUSES,
  PLATFORMS,
  validateListQuery,
  validateIdParam,
};
