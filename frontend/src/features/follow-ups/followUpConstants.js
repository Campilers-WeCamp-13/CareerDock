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

// Reminders are whole days (contract: FollowUpReminderMinutes). A follow-up has
// no time of day, so every offset names a day and the alert shows from the
// start of that day. String select values; the stored draft keeps integer
// minutes. Zero opts out.
export const FOLLOW_UP_DAY_OFFSET_MINUTES = 1440

// The value is minutes counted back from the END of the due day (23:59 GMT+7),
// but the alert has to open at the START of the day it names, so "n days
// before" is n + 1 days of minutes. A literal 7 * 1440 for the week opens on
// the sixth day before, which is the off-by-one this formula prevents.
const daysBefore = days => String((days + 1) * FOLLOW_UP_DAY_OFFSET_MINUTES)

export const FOLLOW_UP_REMINDERS = [
  { value: '0', label: 'No reminder' },
  { value: daysBefore(0), label: 'On the due date' },
  { value: daysBefore(1), label: '1 day before' },
  { value: daysBefore(2), label: '2 days before' },
  { value: daysBefore(3), label: '3 days before' },
  { value: daysBefore(7), label: '7 days before' },
]

export const DEFAULT_FOLLOW_UP_REMINDER = daysBefore(0)
export const NO_FOLLOW_UP_REMINDER = '0'

// The PRD specifies a fixed GMT+7 calendar rather than the browser timezone.
export const FOLLOW_UP_OFFSET_MINUTES = 7 * 60
