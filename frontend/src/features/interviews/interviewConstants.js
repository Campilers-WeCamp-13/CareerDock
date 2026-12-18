// Frontend option values. API field/enum mapping belongs in the service layer.
export const INTERVIEW_TYPES = [
  { value: 'ONLINE', label: 'Online' },
  { value: 'ON_SITE', label: 'On-site' },
  { value: 'PHONE', label: 'Phone' },
]

export const INTERVIEW_STATUSES = [
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

export const INTERVIEW_DURATIONS = [30, 45, 60, 90, 120]

// String select values; the mock draft stores integer minutes. Zero means opt-out.
export const INTERVIEW_REMINDERS = [
  { value: '0', label: 'No reminder' },
  { value: '5', label: '5 minutes before' },
  { value: '10', label: '10 minutes before' },
  { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' },
  { value: '1440', label: '1 day before' },
  { value: '2880', label: '2 days before' },
]

export const DEFAULT_INTERVIEW_REMINDER = '15'
export const NO_INTERVIEW_REMINDER = '0'

export const INTERVIEW_COLORS = [
  { value: 'blue', label: 'Blue' },
  { value: 'green', label: 'Green' },
  { value: 'red', label: 'Red' },
  { value: 'purple', label: 'Purple' },
  { value: 'orange', label: 'Orange' },
  { value: 'teal', label: 'Teal' },
  { value: 'gray', label: 'Gray' },
]

export const TIME_FORMATS = [
  { value: '24h', label: '24-hour' },
  { value: '12h', label: '12-hour (AM/PM)' },
]

export const DEFAULT_INTERVIEW_STATUS = 'SCHEDULED'
export const DEFAULT_INTERVIEW_COLOR = 'blue'
export const DEFAULT_TIME_FORMAT = '24h'

// The PRD specifies a fixed GMT+7 calendar rather than the browser timezone.
export const INTERVIEW_OFFSET_MINUTES = 7 * 60
