const AppError = require('../../shared/utils/AppError');
const { parseCalendarDate } = require('../../shared/utils/date');
const { parsePositiveInt, parsePagination } = require('../../shared/utils/pagination');

const STATUSES = ['APPLIED', 'IN_PROGRESS', 'INTERVIEW', 'REJECTED', 'OFFER'];
const PLATFORMS = ['LINKEDIN', 'TOPCV', 'ITVIEC', 'OTHER'];
const SUPPORTED_CURRENCIES = new Set(['USD', 'VND']);
// Status timeline dates (PRD 5.2): each stage date is a valid YYYY-MM-DD date or null (empty).
const MILESTONE_DATE_FIELDS = ['inProgressDate', 'interviewDate', 'offerDate'];
const MILESTONE_LABELS = {
  inProgressDate: 'In Progress date',
  interviewDate: 'Interview date',
  offerDate: 'Offer date',
};

/**
 * Parse a YYYY-MM-DD string into a UTC midnight Date, ensuring it is a real calendar date
 * and not after today in Asia/Ho_Chi_Minh. Returns null when invalid.
 */
function parsePastOrTodayDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  const today = new Date().toLocaleDateString('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value || value > today) {
    return null;
  }

  return date;
}

/**
 * Validate GET /api/applications query params (keyword, status, appliedFrom, appliedTo, page, pageSize).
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

  let platform;
  if (query.platform !== undefined && query.platform !== '') {
    if (typeof query.platform !== 'string' || !PLATFORMS.includes(query.platform)) {
      errors.push({
        field: 'platform',
        message: `Platform must be one of: ${PLATFORMS.join(', ')}`,
      });
    } else {
      platform = query.platform;
    }
  }

  let appliedFrom;
  if (query.appliedFrom !== undefined && query.appliedFrom !== '') {
    const parsed = parsePastOrTodayDate(query.appliedFrom);
    if (!parsed) {
      errors.push({
        field: 'appliedFrom',
        message: 'Applied From must be a valid YYYY-MM-DD date on or before today.',
      });
    } else {
      appliedFrom = parsed;
    }
  }

  let appliedTo;
  if (query.appliedTo !== undefined && query.appliedTo !== '') {
    const parsed = parsePastOrTodayDate(query.appliedTo);
    if (!parsed) {
      errors.push({
        field: 'appliedTo',
        message: 'Applied To must be a valid YYYY-MM-DD date on or before today.',
      });
    } else {
      appliedTo = parsed;
    }
  }

  if (appliedFrom && appliedTo && appliedFrom > appliedTo) {
    errors.push({
      field: 'appliedFrom',
      message: 'Applied From must be on or before Applied To.',
    });
  }

  const pagination = parsePagination(query, { defaultPageSize: 10, maxPageSize: 50 });
  errors.push(...pagination.errors);

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', errors);
  }

  return {
    keyword,
    status,
    platform,
    appliedFrom,
    appliedTo,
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
function validateApplicationBody(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid application body');
  }

  const data = {};
  const errors = [];
  const addError = (field, message) => errors.push({ field, message });

  const textFields = {
    companyName: { max: 150, required: true },
    jobTitle: { max: 150, required: true },
    platformOtherName: { max: 80 },
    jobUrl: { max: 2048 },
    location: { max: 120 },
    notes: { max: 2000 },
  };

  for (const [field, { max, required }] of Object.entries(textFields)) {
    const value = body[field];

    if (value === undefined && (partial || !required)) continue;

    if (!required && value === null) {
      data[field] = null;
      continue;
    }

    if (typeof value !== 'string') {
      addError(field, 'Enter a text value.');
      continue;
    }

    const text = value.trim();
    if (text.length > max || (required && !text)) {
      const message = required
        ? `Enter between 1 and ${max} characters.`
        : `Enter at most ${max} characters.`;
      addError(field, message);
      continue;
    }

    data[field] = text || null;
  }

  if (!partial || body.platform !== undefined) {
    if (PLATFORMS.includes(body.platform)) {
      data.platform = body.platform;
    } else {
      addError('platform', 'Select a valid platform.');
    }
  }

  if (body.status !== undefined) {
    if (STATUSES.includes(body.status)) {
      data.status = body.status;
    } else {
      addError('status', 'Select a valid status.');
    }
  }

  if (!partial || body.appliedDate !== undefined) {
    const date = parsePastOrTodayDate(body.appliedDate);
    if (!date) {
      addError('appliedDate', 'Enter a valid applied date on or before today.');
    } else {
      data.appliedDate = date;
    }
  }

  if (data.jobUrl) {
    try {
      const url = new URL(data.jobUrl);
      if (!/^https?:\/\//i.test(data.jobUrl) || !url.hostname) {
        addError('jobUrl', 'Enter a valid http:// or https:// URL.');
      }
    } catch {
      addError('jobUrl', 'Enter a valid http:// or https:// URL.');
    }
  }

  if (body.salary !== undefined) {
    const value = body.salary;
    if (
      value === null ||
      (typeof value === 'number' && /^\d{1,12}(?:\.\d{1,2})?$/.test(String(value)))
    ) {
      data.salary = value;
    } else {
      addError('salary', 'Enter a non-negative salary with up to 2 decimal places.');
    }
  }

  if (body.salaryCurrency !== undefined) {
    const value = typeof body.salaryCurrency === 'string'
      ? body.salaryCurrency.trim().toUpperCase()
      : body.salaryCurrency;

    if (value === null || SUPPORTED_CURRENCIES.has(value)) {
      data.salaryCurrency = value;
    } else {
      addError('salaryCurrency', 'Salary currency must be USD or VND.');
    }
  }

  for (const field of MILESTONE_DATE_FIELDS) {
    if (body[field] === undefined) continue;

    if (body[field] === null) {
      data[field] = null;
      continue;
    }

    const date = parseCalendarDate(body[field]);
    if (date) {
      data[field] = date;
    } else {
      addError(field, 'Enter a valid date (YYYY-MM-DD).');
    }
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid application body', errors);
  }

  if (partial && Object.keys(data).length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Send at least one application field');
  }

  return data;
}

function validateApplicationFieldDependencies({ platform, platformOtherName, salary, salaryCurrency }) {
  const errors = [];

  if (platform === 'OTHER' && !platformOtherName?.trim()) {
    errors.push({
      field: 'platformOtherName',
      message: 'Enter the platform name when platform is Other.',
    });
  }

  if (salary !== null && salary !== undefined && !salaryCurrency?.trim()) {
    errors.push({
      field: 'salaryCurrency',
      message: 'Select a currency when salary is provided.',
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid application body', errors);
  }
}

/**
 * A stage date cannot be earlier than the applied date (the same day is allowed).
 * On update, only dates the request sends are checked, unless it changes appliedDate:
 * then stored dates are checked too. Unrelated edits to old rows are not blocked.
 */
function validateMilestoneDateOrder(input, current = null) {
  const appliedDate = input.appliedDate ?? current?.appliedDate;
  const appliedDateChanged =
    input.appliedDate !== undefined &&
    input.appliedDate.getTime() !== current?.appliedDate?.getTime();
  const errors = [];

  for (const field of MILESTONE_DATE_FIELDS) {
    const sent = input[field] !== undefined;
    if (!sent && !appliedDateChanged) continue;

    const date = sent ? input[field] : current?.[field];
    if (date && appliedDate && date < appliedDate) {
      errors.push({ field, message: `${MILESTONE_LABELS[field]} cannot be before the applied date.` });
    }
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid application body', errors);
  }
}

module.exports = {
  STATUSES,
  MILESTONE_DATE_FIELDS,
  PLATFORMS,
  validateListQuery,
  validateIdParam,
  validateApplicationBody,
  validateMilestoneDateOrder,
  validateApplicationFieldDependencies,
};
