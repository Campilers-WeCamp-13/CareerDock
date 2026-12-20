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

// The four dates the status timeline is built from, in ladder order.
export const TIMELINE_DATE_FIELDS = ['appliedDate', ...MILESTONE_FIELDS];

// Milestone dates shared by the application form and the "Edit dates" dialog.
// A milestone before the applied date cannot have happened, so it is rejected;
// any other past date is fine, because these record what already took place.
function milestoneDateErrors(values, appliedDate) {
  const errors = {};
  MILESTONE_FIELDS.forEach((field) => {
    const value = values[field]?.trim();
    if (!value) return;
    if (!isCalendarDate(value))
      errors[field] = `Enter a valid ${MILESTONE_LABELS[field].toLowerCase()}.`;
    else if (appliedDate && isCalendarDate(appliedDate) && value < appliedDate)
      errors[field] = `${MILESTONE_LABELS[field]} cannot be before the applied date.`;
  });
  return errors;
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

  Object.assign(errors, milestoneDateErrors(values, values.appliedDate?.trim()));

  return errors;
}

// The "Edit dates" dialog on the detail page sends only the timeline dates, so
// it validates only those: the rest of the application is left untouched.
export function toTimelinePayload(values) {
  return {
    appliedDate: values.appliedDate,
    ...Object.fromEntries(
      MILESTONE_FIELDS.map((field) => [field, values[field]?.trim() || null])
    ),
  };
}

export function validateTimelineDates(values) {
  const errors = {};
  const appliedDate = values.appliedDate?.trim() ?? '';

  if (!appliedDate) errors.appliedDate = 'Applied date is required.';
  else if (!isCalendarDate(appliedDate)) errors.appliedDate = 'Enter a valid applied date.';
  else if (appliedDate > todayISO()) errors.appliedDate = 'Applied date cannot be in the future.';

  return Object.assign(errors, milestoneDateErrors(values, appliedDate));
}
