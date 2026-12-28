// Keep STATUSES and PLATFORMS in sync with docs/openapi.yaml and backend/db/schema.sql
export const STATUSES = [
  { value: 'APPLIED', label: 'Applied' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'INTERVIEW', label: 'Interview' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'OFFER', label: 'Offer' },
];

export const PLATFORMS = [
  { value: 'LINKEDIN', label: 'LinkedIn' },
  { value: 'TOPCV', label: 'TopCV' },
  { value: 'ITVIEC', label: 'ITviec' },
  { value: 'OTHER', label: 'Other' },
];

// Shortcuts in the form only. The API does not know these values: they are sent as
// platform OTHER with the label as platformOtherName (see utils/platform.js).
export const COMMON_PLATFORMS = [
  { value: 'VIETNAMWORKS', label: 'VietnamWorks' },
  { value: 'CAREERVIET', label: 'CareerViet' },
  { value: 'TOPDEV', label: 'TopDev' },
  { value: 'GLINTS', label: 'Glints' },
  { value: 'INDEED', label: 'Indeed' },
  { value: 'YBOX', label: 'YBOX' },
  { value: 'FACEBOOK', label: 'Facebook' },
  { value: 'COMPANY_WEBSITE', label: 'Company website' },
];

// "Other" stays last in the dropdown.
export const PLATFORM_CHOICES = [
  ...PLATFORMS.filter(({ value }) => value !== 'OTHER'),
  ...COMMON_PLATFORMS,
  ...PLATFORMS.filter(({ value }) => value === 'OTHER'),
];

export const CURRENCIES = ['VND', 'USD'];

// Inactivity detection (PRD module 8). Only an open application can go stale:
// a rejection is an answer, and an offer is a result. Keep this list out of
// STATUSES, which is the contract's enum and has no notion of "open".
export const ACTIVE_STATUSES = ['APPLIED', 'IN_PROGRESS', 'INTERVIEW'];

// The contract's own default and bounds for inactivityThresholdDays
// (GET /api/settings/notifications). The value itself is a stored preference
// the Settings page writes and this board reads, so it lives in shared/ and is
// only re-exported here, where the rest of the feature already looks.
export {
  DEFAULT_INACTIVITY_THRESHOLD_DAYS,
  MAX_INACTIVITY_THRESHOLD_DAYS,
  MIN_INACTIVITY_THRESHOLD_DAYS,
} from '../../shared/settings/inactivityThreshold';

export const labelOf = (options, value) =>
  options.find((option) => option.value === value)?.label ?? value;
