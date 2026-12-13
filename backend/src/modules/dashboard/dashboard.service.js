const AppError = require('../../shared/utils/AppError');

/**
 * Planned (Sprint 2): Compute dashboard summary (total, byStatus, upcoming interviews, follow-ups due).
 */
async function getSummary(_userId) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Dashboard summary is not implemented yet');
}

module.exports = {
  getSummary,
};
