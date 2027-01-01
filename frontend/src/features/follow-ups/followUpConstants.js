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

// Follow-up reminders were dropped from the UI; the column stays in the
// contract, so the adapter pins it to this value on every request.
export const NO_FOLLOW_UP_REMINDER = '0'

// The PRD specifies a fixed GMT+7 calendar rather than the browser timezone.
export const FOLLOW_UP_OFFSET_MINUTES = 7 * 60
