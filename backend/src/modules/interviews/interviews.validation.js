const AppError = require('../../shared/utils/AppError');
const {
  getTodayInVietnam,
  parseCalendarDate,
  VIETNAM_TIMEZONE,
} = require('../../shared/utils/date');

const TYPES = ['ONLINE', 'ONSITE', 'PHONE'];
const STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED'];
const COLORS = ['BLUE', 'GREEN', 'RED', 'PURPLE', 'ORANGE', 'TEAL', 'GRAY'];
const DURATIONS = [30, 45, 60, 90, 120];
const REMINDERS = [0, 5, 10, 15, 30, 60, 1440, 2880];
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function invalid(errors) {
  return new AppError(400, 'VALIDATION_ERROR', 'Invalid interview data', errors);
}

function textBetween(value, min, max) {
  if (typeof value !== 'string') return false;

  const length = value.trim().length;
  return length >= min && length <= max;
}

function validateInterviewBody(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalid([{ field: 'body', message: 'Send an interview object.' }]);
  }

  const input = {};
  const errors = [];

  function read(field, check, message, { required = false, normalize = (value) => value } = {}) {
    if (!Object.hasOwn(body, field)) {
      if (required && !partial) errors.push({ field, message });
      return;
    }

    const value = body[field];
    if (!check(value)) {
      errors.push({ field, message });
      return;
    }

    input[field] = normalize(value);
  }

  read('applicationId',
    (value) => Number.isInteger(value) && value > 0 && value <= 2147483647,
    'Select an existing application for this interview.',
    { required: true });

  read('round', (value) => textBetween(value, 2, 80),
    'Enter an interview round between 2 and 80 characters.',
    { required: true, normalize: (value) => value.trim() });

  read('interviewType', (value) => TYPES.includes(value),
    'Select a valid interview type.', { required: true });

  read('interviewDate', (value) => Boolean(parseCalendarDate(value)),
    'Enter a valid calendar date.', { required: true });

  read('startTime', (value) => typeof value === 'string' && TIME_PATTERN.test(value),
    'Enter a valid start time in HH:mm format.', { required: true });

  read('durationMinutes', (value) => DURATIONS.includes(value),
    'Select a duration of 30, 45, 60, 90, or 120 minutes.', { required: true });

  read('reminderMinutes', (value) => REMINDERS.includes(value),
    'Select a valid reminder option.');

  read('status', (value) => STATUSES.includes(value), 'Select a valid interview status.');
  read('color', (value) => COLORS.includes(value), 'Select a valid calendar color.');

  for (const [field, max] of Object.entries({
    locationOrMeetingUrl: 500,
    notes: 3000,
    lessonsLearned: 3000,
  })) {
    read(field, (value) => value === null || textBetween(value, 0, max),
      `Enter at most ${max} characters.`,
      { normalize: (value) => value?.trim() || null });
  }

  read('skills',
    (value) => Array.isArray(value) &&
      value.length <= 20 &&
      value.every((skill) => textBetween(skill, 1, 60)),
    'Enter up to 20 skills with 1 to 60 characters each.',
    { normalize: (value) => value.map((skill) => skill.trim()) });

  if (errors.length > 0) throw invalid(errors);

  if (partial && Object.keys(input).length === 0) {
    throw invalid([{ field: 'body', message: 'Send at least one interview field.' }]);
  }

  return input;
}

function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return /^https?:\/\//i.test(value) && Boolean(url.hostname);
  } catch {
    return false;
  }
}

// For PATCH, pass the saved record merged with the validated request fields.
function validateInterviewSchedule(interview, now = new Date()) {
  const {
    interviewType,
    interviewDate,
    startTime,
    durationMinutes,
    locationOrMeetingUrl,
    status = 'SCHEDULED',
  } = interview;

  const errors = [];
  const today = getTodayInVietnam(now);
  const currentTime = now.toLocaleTimeString('en-GB', {
    timeZone: VIETNAM_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  if (
    status === 'SCHEDULED' &&
    (interviewDate < today || (interviewDate === today && startTime < currentTime))
  ) {
    errors.push({
      field: 'startTime',
      message: 'Interview time cannot be in the past. Choose a future time.',
    });
  }

  if (toMinutes(startTime) + durationMinutes >= 24 * 60) {
    errors.push({
      field: 'durationMinutes',
      message: 'The interview must end before midnight.',
    });
  }

  if (interviewType === 'ONLINE' && !isHttpUrl(locationOrMeetingUrl)) {
    errors.push({
      field: 'locationOrMeetingUrl',
      message: 'Enter a valid HTTP or HTTPS meeting URL.',
    });
  }

  if (interviewType === 'ONSITE' && !locationOrMeetingUrl) {
    errors.push({
      field: 'locationOrMeetingUrl',
      message: 'Enter a venue or address for the interview.',
    });
  }

  if (errors.length > 0) throw invalid(errors);
}

module.exports = {
  validateInterviewBody,
  validateInterviewSchedule,
  toMinutes,
};