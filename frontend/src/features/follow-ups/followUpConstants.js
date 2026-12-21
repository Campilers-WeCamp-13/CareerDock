// Frontend option values for F06 follow-up tasks.
// API field/enum mapping belongs in the service layer (services/followUpApi.js).

export const FOLLOW_UP_STATUSES = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

export const DEFAULT_FOLLOW_UP_STATUS = 'PENDING'

// "Overdue" is not a status (see the contract): it is calculated from status
// PENDING plus a due date before today. Keep it out of FOLLOW_UP_STATUSES.
export const OVERDUE_FILTER_VALUE = 'OVERDUE'

export const FOLLOW_UP_TITLE_MIN = 3
export const FOLLOW_UP_TITLE_MAX = 120
export const FOLLOW_UP_DESCRIPTION_MAX = 1000

// PROPOSED FIELD, NOT IN THE CONTRACT YET.
// `reminderMinutes` counts back from the end of the due date (23:59 GMT+7), so
// 1440 lands on the morning of the due date itself. String select values; the
// stored draft keeps integer minutes. Zero means opt-out.
// Until the backend adds the column, this is persisted per browser only: see
// services/followUpApi.js and the note in docs/api.md.
export const FOLLOW_UP_REMINDERS = [
  { value: '0', label: 'No reminder' },
  { value: '1440', label: 'On the due date' },
  { value: '2880', label: '1 day before' },
  { value: '4320', label: '2 days before' },
  { value: '10080', label: '1 week before' },
]

export const DEFAULT_FOLLOW_UP_REMINDER = '1440'
export const NO_FOLLOW_UP_REMINDER = '0'

// The PRD specifies a fixed GMT+7 calendar rather than the browser timezone.
export const FOLLOW_UP_OFFSET_MINUTES = 7 * 60
