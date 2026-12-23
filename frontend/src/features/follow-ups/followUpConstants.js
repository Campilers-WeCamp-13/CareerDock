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
// One list of offsets, whatever the task is, but two scales share it:
//   * a whole-day offset (FOLLOW_UP_DAY_OFFSET_MINUTES and up) counts back from
//     the end of the due day (23:59 GMT+7), so it lands at the start of the day
//     its label names, with or without an appointment time;
//   * a clock offset (under a day) counts back from the due moment itself: the
//     appointment time when the task has one, otherwise the end of the day.
// Splitting the scales is what lets "On the due date" and "1 day before" live in
// the same list: as plain minutes before the due moment they would both be 1440.
// String select values; the stored draft keeps integer minutes. Zero opts out.
// Until the backend adds the column, this is persisted per browser only: see
// services/followUpApi.js and the note in docs/api.md.
export const FOLLOW_UP_REMINDERS = [
  { value: '0', label: 'No reminder' },
  { value: '1440', label: 'On the due date' },
  { value: '5', label: '5 minutes before' },
  { value: '10', label: '10 minutes before' },
  { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' },
  { value: '2880', label: '1 day before' },
  { value: '4320', label: '2 days before' },
  { value: '10080', label: '1 week before' },
]

export const DEFAULT_FOLLOW_UP_REMINDER = '1440'
export const NO_FOLLOW_UP_REMINDER = '0'

// Where the list turns from clock time into whole days.
export const FOLLOW_UP_DAY_OFFSET_MINUTES = 1440

// How long the "it is time" alert stays deliverable after the due moment, so a
// tab that was hidden or asleep still shows it instead of skipping it silently.
export const FOLLOW_UP_DUE_ALERT_GRACE_MINUTES = 60

// The PRD specifies a fixed GMT+7 calendar rather than the browser timezone.
export const FOLLOW_UP_OFFSET_MINUTES = 7 * 60
