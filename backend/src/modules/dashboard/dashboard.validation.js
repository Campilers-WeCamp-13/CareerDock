const AppError = require('../../shared/utils/AppError');

const INSIGHTS_RANGES = ['30', '60', '90', 'all'];
const DEFAULT_INSIGHTS_RANGE = '60';

/**
 * Validate GET /api/dashboard/insights query params.
 */
function validateInsightsQuery(query = {}) {
  const rawRange = query.range;

  if (rawRange === undefined || rawRange === '') {
    return { range: DEFAULT_INSIGHTS_RANGE };
  }

  if (typeof rawRange !== 'string' || !INSIGHTS_RANGES.includes(rawRange)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', [
      {
        field: 'range',
        message: `Range must be one of: ${INSIGHTS_RANGES.join(', ')}`,
      },
    ]);
  }

  return { range: rawRange };
}

module.exports = {
  INSIGHTS_RANGES,
  DEFAULT_INSIGHTS_RANGE,
  validateInsightsQuery,
};
