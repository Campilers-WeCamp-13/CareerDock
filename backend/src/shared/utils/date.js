const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Return today's calendar date in Asia/Ho_Chi_Minh as YYYY-MM-DD.
 */
function getTodayInVietnam(now = new Date()) {
  return now.toLocaleDateString('sv-SE', {
    timeZone: VIETNAM_TIMEZONE,
  });
}

/**
 * Check whether a value is a YYYY-MM-DD formatted string.
 */
function isValidDateFormat(value) {
  return typeof value === 'string' && ISO_DATE_REGEX.test(value);
}

/**
 * Parse a YYYY-MM-DD string into a UTC midnight Date if it is a valid calendar date.
 * Returns null when format or calendar date is invalid (e.g., 2026-02-30).
 */
function parseCalendarDate(value) {
  if (!isValidDateFormat(value) || value.startsWith('0000-')) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return null;
  }

  return date;
}

/**
 * Format a Date or YYYY-MM-DD string into YYYY-MM-DD.
 */
function formatDateOnly(value) {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }
  return null;
}

/**
 * Determine if a follow-up is overdue based on status and Vietnam calendar date.
 */
function isFollowUpOverdue(status, dueDate, today = getTodayInVietnam()) {
  if (status !== 'PENDING') {
    return false;
  }
  const dueDateStr = formatDateOnly(dueDate);
  return Boolean(dueDateStr) && dueDateStr < today;
}

module.exports = {
  VIETNAM_TIMEZONE,
  getTodayInVietnam,
  isValidDateFormat,
  parseCalendarDate,
  formatDateOnly,
  isFollowUpOverdue,
};
