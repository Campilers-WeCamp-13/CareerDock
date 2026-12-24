const AppError = require('../../shared/utils/AppError');
const { parsePositiveInt } = require('../../shared/utils/pagination');
const { isValidDateFormat, parseCalendarDate } = require('../../shared/utils/date');

const FOLLOW_UP_STATUSES = ['PENDING', 'COMPLETED', 'CANCELLED'];
const FOLLOW_UP_REMINDER_MINUTES = [0, 5, 10, 15, 30, 60, 1440, 2880, 4320, 11520];
const DEFAULT_REMINDER_MINUTES = 1440;
const TIME_FORMATS = ['24h', '12h'];
const TIME_24H_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const TIME_12H_PATTERN = /^(0?[1-9]|1[0-2]):([0-5]\d)\s+(AM|PM)$/i;

/**
 * Parse a 24-hour (HH:mm) or 12-hour (h:mm AM/PM) time string into canonical HH:mm.
 * When `format` is supplied ('24h' or '12h'), only that format is accepted.
 */
function parseDueTime(value, format) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (format === undefined || format === '24h') {
    if (TIME_24H_PATTERN.test(trimmed)) {
      return trimmed;
    }
    if (format === '24h') {
      return null;
    }
  }

  const match = TIME_12H_PATTERN.exec(trimmed);
  if (!match) {
    return null;
  }

  const [, hourStr, minuteStr, period] = match;
  const hour24 = (Number(hourStr) % 12) + (period.toUpperCase() === 'PM' ? 12 : 0);
  return `${String(hour24).padStart(2, '0')}:${minuteStr}`;
}

/**
 * Validate optional Idempotency-Key HTTP header for duplicate create protection (BR-CF-21).
 */
function validateIdempotencyKey(rawHeader) {
  if (rawHeader === undefined || rawHeader === null) {
    return undefined;
  }

  if (typeof rawHeader !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid Idempotency-Key header', [
      { field: 'idempotencyKey', message: 'Idempotency-Key must be between 1 and 128 characters.' },
    ]);
  }

  const trimmed = rawHeader.trim();
  if (trimmed.length === 0 || trimmed.length > 128) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid Idempotency-Key header', [
      { field: 'idempotencyKey', message: 'Idempotency-Key must be between 1 and 128 characters.' },
    ]);
  }

  return trimmed;
}

/**
 * Validate a YYYY-MM-DD date value and push PRD-aligned validation errors if invalid.
 */
function validateDateInput(value, field, errors, { requiredMessage } = {}) {
  if (value === undefined || value === null || value === '') {
    if (requiredMessage) {
      errors.push({ field, message: requiredMessage });
    }
    return undefined;
  }

  if (!isValidDateFormat(value)) {
    errors.push({ field, message: 'Enter a valid date.' });
    return undefined;
  }

  const parsed = parseCalendarDate(value);
  if (!parsed) {
    errors.push({ field, message: 'Enter a valid calendar date.' });
    return undefined;
  }

  return parsed;
}

/**
 * Validate :id route parameter as a positive integer.
 */
function validateIdParam(rawId) {
  const result = parsePositiveInt(rawId, 'id');
  if (result.error || result.value === undefined) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid follow-up id', [
      { field: 'id', message: 'Follow-up id must be a positive integer' },
    ]);
  }
  return result.value;
}

/**
 * Validate POST /api/follow-ups and PATCH /api/follow-ups/:id request bodies.
 */
function validateFollowUpBody(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid follow-up body');
  }

  const data = {};
  const errors = [];

  if (!partial || body.applicationId !== undefined) {
    if (
      typeof body.applicationId === 'number' &&
      Number.isInteger(body.applicationId) &&
      body.applicationId >= 1
    ) {
      data.applicationId = body.applicationId;
    } else {
      errors.push({
        field: 'applicationId',
        message: 'Select an existing application for this follow-up.',
      });
    }
  }

  if (!partial || body.title !== undefined) {
    if (typeof body.title !== 'string') {
      errors.push({
        field: 'title',
        message: 'Enter a task title, for example "Follow up with recruiter".',
      });
    } else {
      const trimmed = body.title.trim();
      if (trimmed.length === 0) {
        errors.push({
          field: 'title',
          message: 'Enter a task title, for example "Follow up with recruiter".',
        });
      } else if (trimmed.length < 3) {
        errors.push({
          field: 'title',
          message: 'Task title must be at least 3 characters.',
        });
      } else if (trimmed.length > 120) {
        errors.push({
          field: 'title',
          message: 'Task title cannot exceed 120 characters.',
        });
      } else {
        data.title = trimmed;
      }
    }
  }

  if (body.description !== undefined) {
    if (body.description === null) {
      data.description = null;
    } else if (typeof body.description !== 'string') {
      errors.push({
        field: 'description',
        message: 'Enter a text value.',
      });
    } else {
      const trimmed = body.description.trim();
      if (trimmed.length > 1000) {
        errors.push({
          field: 'description',
          message: 'Description cannot exceed 1,000 characters.',
        });
      } else {
        data.description = trimmed || null;
      }
    }
  }

  if (!partial || body.dueDate !== undefined) {
    const parsedDueDate = validateDateInput(body.dueDate, 'dueDate', errors, {
      requiredMessage: 'Choose a due date for this task.',
    });
    if (parsedDueDate) {
      data.dueDate = parsedDueDate;
    }
  }

  let timeFormat;
  if (body.timeFormat !== undefined) {
    if (TIME_FORMATS.includes(body.timeFormat)) {
      timeFormat = body.timeFormat;
    } else {
      errors.push({
        field: 'timeFormat',
        message: 'Select a valid time format.',
      });
    }
  }

  if (!partial || body.dueTime !== undefined) {
    if (
      body.dueTime === undefined ||
      body.dueTime === null ||
      (typeof body.dueTime === 'string' && body.dueTime.trim() === '')
    ) {
      errors.push({
        field: 'dueTime',
        message: 'Choose a due time for this task.',
      });
    } else {
      const parsedTime = parseDueTime(body.dueTime, timeFormat);
      if (!parsedTime) {
        errors.push({
          field: 'dueTime',
          message: 'Enter a valid due time',
        });
      } else {
        data.dueTime = new Date(`1970-01-01T${parsedTime}:00.000Z`);
      }
    }
  }

  if (!partial && body.reminderMinutes === undefined) {
    data.reminderMinutes = DEFAULT_REMINDER_MINUTES;
  } else if (body.reminderMinutes !== undefined) {
    if (
      typeof body.reminderMinutes === 'number' &&
      FOLLOW_UP_REMINDER_MINUTES.includes(body.reminderMinutes)
    ) {
      data.reminderMinutes = body.reminderMinutes;
    } else {
      errors.push({
        field: 'reminderMinutes',
        message: 'Select a valid reminder option.',
      });
    }
  }

  if (!partial && body.status === undefined) {
    data.status = 'PENDING';
  } else if (body.status !== undefined) {
    if (FOLLOW_UP_STATUSES.includes(body.status)) {
      data.status = body.status;
    } else {
      errors.push({
        field: 'status',
        message: 'Choose a valid follow-up status.',
      });
    }
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  if (partial && Object.keys(data).length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Send at least one follow-up field');
  }

  return data;
}

/**
 * Validate GET /api/follow-ups query parameters.
 */
function validateListQuery(query = {}) {
  const errors = [];

  const keyword = typeof query.keyword === 'string' ? query.keyword.trim() : '';
  if (keyword.length > 100) {
    errors.push({ field: 'keyword', message: 'Keyword must be at most 100 characters' });
  }

  let status;
  if (query.status !== undefined && query.status !== '') {
    if (!FOLLOW_UP_STATUSES.includes(query.status)) {
      errors.push({
        field: 'status',
        message: 'Choose a valid follow-up status.',
      });
    } else {
      status = query.status;
    }
  }

  let applicationId;
  if (query.applicationId !== undefined && query.applicationId !== '') {
    const parsedAppId = parsePositiveInt(query.applicationId, 'applicationId');
    if (parsedAppId.error) {
      errors.push(parsedAppId.error);
    } else {
      applicationId = parsedAppId.value;
    }
  }

  const from =
    query.from !== undefined && query.from !== ''
      ? validateDateInput(query.from, 'from', errors)
      : undefined;
  const to =
    query.to !== undefined && query.to !== ''
      ? validateDateInput(query.to, 'to', errors)
      : undefined;

  if (from && to && from > to) {
    errors.push({
      field: 'from',
      message: 'From date must be on or before To date.',
    });
  }

  let overdue = false;
  if (query.overdue !== undefined && query.overdue !== '') {
    if (query.overdue === 'true' || query.overdue === true) {
      overdue = true;
    } else if (query.overdue === 'false' || query.overdue === false) {
      overdue = false;
    } else {
      errors.push({
        field: 'overdue',
        message: 'Overdue must be true or false.',
      });
    }
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return {
    keyword,
    status,
    applicationId,
    from,
    to,
    overdue,
  };
}

/**
 * Validate GET /api/follow-ups/summary query parameters (from, to).
 */
function validateSummaryQuery(query = {}) {
  const errors = [];

  const from =
    query.from !== undefined && query.from !== ''
      ? validateDateInput(query.from, 'from', errors)
      : undefined;
  const to =
    query.to !== undefined && query.to !== ''
      ? validateDateInput(query.to, 'to', errors)
      : undefined;

  if (from && to && from > to) {
    errors.push({
      field: 'from',
      message: 'From date must be on or before To date.',
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', errors);
  }

  return { from, to };
}

module.exports = {
  FOLLOW_UP_STATUSES,
  FOLLOW_UP_REMINDER_MINUTES,
  TIME_FORMATS,
  parseDueTime,
  validateIdempotencyKey,
  validateIdParam,
  validateFollowUpBody,
  validateListQuery,
  validateSummaryQuery,
};
