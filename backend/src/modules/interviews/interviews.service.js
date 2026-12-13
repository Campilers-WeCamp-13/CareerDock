const AppError = require('../../shared/utils/AppError');

/**
 * Planned (Sprint 2): List interviews for an application owned by userId.
 */
async function listByApplication(_userId, _applicationId) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'List interviews is not implemented yet');
}

/**
 * Planned (Sprint 2): Add an interview to an application owned by userId.
 */
async function createForApplication(_userId, _applicationId, _input) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Create interview is not implemented yet');
}

/**
 * Planned (Sprint 2): Update an interview owned by userId (via application).
 */
async function updateInterview(_userId, _interviewId, _input) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Update interview is not implemented yet');
}

/**
 * Planned (Sprint 2): Delete an interview owned by userId (via application).
 */
async function deleteInterview(_userId, _interviewId) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Delete interview is not implemented yet');
}

module.exports = {
  listByApplication,
  createForApplication,
  updateInterview,
  deleteInterview,
};
