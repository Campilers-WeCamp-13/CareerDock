import { CURRENCIES, PLATFORM_CHOICES, STATUSES } from '../constants';
import { todayISO } from '../../../shared/utils/dateHelpers';
import { toPlatformFields } from './platform';
import { MILESTONE_FIELDS } from './statusTimeline';

const MILESTONE_LABELS = {
  inProgressDate: 'In Progress date',
  interviewDate: 'Interview date',
  offerDate: 'Offer date',
};

// A milestone date is optional: '' clears the stage. A value must be a real
// calendar date (the browser gives YYYY-MM-DD, but a typed value may not be).
function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const isOneOf = (options, value) => options.some((option) => option.value === value);

function isHttpUrl(value) {
  if (!/^https?:\/\//i.test(value) || value.length > 2048) return false;
  return URL.canParse(value);
}

// Form values -> the object sent to the API. Form values are all strings;
// the API wants null for an empty optional field.
export function toApplicationPayload(values) {
  const salary = values.salary.trim();
  return {
    companyName: values.companyName.trim(),
    jobTitle: values.jobTitle.trim(),
    ...toPlatformFields(values),
    jobUrl: values.jobUrl.trim() || null,
    appliedDate: values.appliedDate,
    status: values.status,
    location: values.location.trim() || null,
    salary: salary === '' ? null : Number(salary),
    salaryCurrency: salary === '' ? null : values.salaryCurrency,
    notes: values.notes || null,
    ...Object.fromEntries(
      MILESTONE_FIELDS.map((field) => [field, values[field]?.trim() || null])
    ),
  };
}

// Returns { fieldName: message } holding every invalid field; empty when valid.
// Messages are the exact copy from PRD F02.1.1.
export function validateApplication(values) {
  const errors = {};
  const length = (field) => values[field].trim().length;

  if (length('companyName') < 1 || length('companyName') > 150)
    errors.companyName = 'Company name is required (1–150 characters).';

  if (length('jobTitle') < 1 || length('jobTitle') > 150)
    errors.jobTitle = 'Job title is required (1–150 characters).';

  if (!isOneOf(PLATFORM_CHOICES, values.platform)) errors.platform = 'Select a valid platform.';

  if (
    values.platform === 'OTHER' &&
    (length('platformOtherName') < 1 || length('platformOtherName') > 80)
  )
    errors.platformOtherName = 'Enter an other platform name (1–80 characters).';

  const jobUrl = values.jobUrl.trim();
  if (jobUrl && !isHttpUrl(jobUrl))
    errors.jobUrl = 'Enter a valid http:// or https:// URL (max 2048 characters).';

  if (!values.appliedDate) errors.appliedDate = 'Applied date is required.';
  else if (values.appliedDate > todayISO())
    errors.appliedDate = 'Applied date cannot be in the future.';

  if (!isOneOf(STATUSES, values.status)) errors.status = 'Select a valid status.';

  if (length('location') > 120) errors.location = 'Location must be 120 characters or fewer.';

  const salary = values.salary.trim();
  if (salary && !/^\d+(\.\d{1,2})?$/.test(salary))
    errors.salary = 'Enter a non-negative amount with up to 2 decimal places.';

  if (salary && !CURRENCIES.includes(values.salaryCurrency))
    errors.salaryCurrency = 'Select a currency when salary is provided.';

  if (values.notes.length > 2000) errors.notes = 'Notes must be 2000 characters or fewer.';

  // A past milestone date is allowed: these record what already happened.
  MILESTONE_FIELDS.forEach((field) => {
    const value = values[field]?.trim();
    if (value && !isCalendarDate(value))
      errors[field] = `Enter a valid ${MILESTONE_LABELS[field].toLowerCase()}.`;
  });

  return errors;
}
