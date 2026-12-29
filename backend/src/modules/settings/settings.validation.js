const AppError = require('../../shared/utils/AppError');

const MIN_INACTIVITY_THRESHOLD_DAYS = 1;
const MAX_INACTIVITY_THRESHOLD_DAYS = 365;

/**
 * Validate PATCH /api/settings/notifications. Only the known fields that were sent are returned.
 */
function validateNotificationSettingsBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid notification settings body');
  }

  const { inactivityThresholdDays, interviewEmailEnabled } = body;
  const data = {};
  const errors = [];

  if (inactivityThresholdDays !== undefined) {
    if (
      Number.isInteger(inactivityThresholdDays) &&
      inactivityThresholdDays >= MIN_INACTIVITY_THRESHOLD_DAYS &&
      inactivityThresholdDays <= MAX_INACTIVITY_THRESHOLD_DAYS
    ) {
      data.inactivityThresholdDays = inactivityThresholdDays;
    } else {
      errors.push({
        field: 'inactivityThresholdDays',
        message: 'Enter a whole number between 1 and 365 days.',
      });
    }
  }

  if (interviewEmailEnabled !== undefined) {
    if (typeof interviewEmailEnabled === 'boolean') {
      data.interviewEmailEnabled = interviewEmailEnabled;
    } else {
      errors.push({
        field: 'interviewEmailEnabled',
        message: 'Interview email setting must be true or false.',
      });
    }
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  if (Object.keys(data).length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Send at least one notification setting');
  }

  return data;
}

module.exports = {
  validateNotificationSettingsBody,
};
