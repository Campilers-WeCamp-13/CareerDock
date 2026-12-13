const AppError = require('../../shared/utils/AppError');

/**
 * Planned (backlog): List skills belonging to userId.
 */
async function listSkills(_userId) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Skills module is not implemented yet');
}

/**
 * Planned (backlog): Create a skill tag for userId.
 */
async function createSkill(_userId, _input) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Skills module is not implemented yet');
}

/**
 * Planned (backlog): Delete a skill owned by userId.
 */
async function deleteSkill(_userId, _skillId) {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Skills module is not implemented yet');
}

module.exports = {
  listSkills,
  createSkill,
  deleteSkill,
};
