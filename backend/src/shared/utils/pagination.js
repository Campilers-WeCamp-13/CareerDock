/**
 * Parse an optional positive integer query/param value and return { value } or { error }.
 */
function parsePositiveInt(raw, field, defaultValue, maxValue) {
  if (raw === undefined || raw === '') {
    return { value: defaultValue };
  }

  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || (maxValue && num > maxValue)) {
    return {
      error: {
        field,
        message: maxValue
          ? `${field} must be an integer between 1 and ${maxValue}`
          : `${field} must be a positive integer`,
      },
    };
  }

  return { value: num };
}

/**
 * Parse page and pageSize query params and return { page, pageSize, skip, take, errors }.
 */
function parsePagination(query = {}, { defaultPageSize = 10, maxPageSize = 50 } = {}) {
  const errors = [];

  const pageResult = parsePositiveInt(query.page, 'page', 1);
  if (pageResult.error) errors.push(pageResult.error);

  const pageSizeResult = parsePositiveInt(
    query.pageSize,
    'pageSize',
    defaultPageSize,
    maxPageSize
  );
  if (pageSizeResult.error) errors.push(pageSizeResult.error);

  const page = pageResult.value ?? 1;
  const pageSize = pageSizeResult.value ?? defaultPageSize;

  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
    errors,
  };
}

/**
 * Build the standard paginated JSON payload expected by the frontend.
 */
function formatPaginatedResponse(items, { page, pageSize, total }) {
  return {
    items,
    page,
    pageSize,
    total,
  };
}

/**
 * Parse a required positive integer route parameter or throw 400 VALIDATION_ERROR.
 */
function parseIdParam(raw, field = 'id') {
  const AppError = require('./AppError');
  const result = parsePositiveInt(raw, field);
  if (result.error || result.value === undefined) {
    throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${field}`, [
      { field, message: `${field} must be a positive integer` },
    ]);
  }
  return result.value;
}

module.exports = {
  parsePositiveInt,
  parseIdParam,
  parsePagination,
  formatPaginatedResponse,
};
