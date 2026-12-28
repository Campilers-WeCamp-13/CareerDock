import { DEFAULT_FOLLOW_UP_TIME_FORMAT, FOLLOW_UP_OFFSET_MINUTES } from '../followUpConstants'

// A follow-up is date-based (dueDate). `dueTime` makes it an appointment and is
// the only place a time of day is parsed. The form requires one; records the API
// returns carry none and stay whole-day tasks, so every reader here tolerates
// its absence.
// Kept local because features must not import from one another (see README).

export function isValidFollowUpDate(value) {
  if (typeof value !== 'string') return false

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false

  const [, yearText, monthText, dayText] = match
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)

  if (year < 1 || month < 1 || month > 12) return false

  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysPerMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

  return day >= 1 && day <= daysPerMonth[month - 1]
}

// Shift an absolute instant to GMT+7, then read UTC fields from the shifted value.
export function getFollowUpToday(timestamp = Date.now()) {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return null

  const shifted = new Date(timestamp + FOLLOW_UP_OFFSET_MINUTES * 60_000)
  if (!Number.isFinite(shifted.getTime())) return null

  const date = shifted.toISOString().slice(0, 10)
  return isValidFollowUpDate(date) ? date : null
}

export function isValidFollowUpTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(value)
}

// Typed input, on either clock, normalized to the canonical 24-hour HH:mm that
// every record and every reminder is stored and compared in. Null when it is
// not a time. Features must not import one another, so this mirrors the
// interview parser rather than reusing it (see README).
export function parseFollowUpTime(value, format = DEFAULT_FOLLOW_UP_TIME_FORMAT) {
  if (typeof value !== 'string') return null

  const time = value.trim()
  if (format === '24h') return isValidFollowUpTime(time) ? time : null
  if (format !== '12h') return null

  const match = /^(0?[1-9]|1[0-2]):([0-5]\d)\s+(AM|PM)$/i.exec(time)
  if (!match) return null

  const [, hour, minute, period] = match
  const hour24 = (Number(hour) % 12) + (period.toUpperCase() === 'PM' ? 12 : 0)
  return `${String(hour24).padStart(2, '0')}:${minute}`
}

// A canonical time written back out on the chosen clock, same instant either way.
export function formatFollowUpTime(value, format = DEFAULT_FOLLOW_UP_TIME_FORMAT) {
  if (!isValidFollowUpTime(value)) return null
  if (format === '24h') return value
  if (format !== '12h') return null

  const [hour, minute] = value.split(':')
  const hour24 = Number(hour)
  return `${hour24 % 12 || 12}:${minute} ${hour24 < 12 ? 'AM' : 'PM'}`
}

// The exact instant of an appointment in GMT+7, or null when either half is
// missing or malformed. The offset is explicit so the machine's own timezone
// never changes when a reminder fires.
export function toFollowUpTimestamp(dueDate, dueTime) {
  if (!isValidFollowUpDate(dueDate) || !isValidFollowUpTime(dueTime)) return null
  const timestamp = Date.parse(`${dueDate}T${dueTime}:00.000+07:00`)
  return Number.isFinite(timestamp) ? timestamp : null
}

// What a reminder counts back from: the appointment itself when the task has a
// time, otherwise the end of the due day, which is the existing behaviour.
export function followUpDueAt(record) {
  if (!record) return null
  return toFollowUpTimestamp(record.dueDate, record.dueTime) ?? followUpDueEnd(record.dueDate)
}

// The instant the due day ends in GMT+7. Overdue and reminder windows both
// count from here, so a task due today is never overdue before midnight.
export function followUpDueEnd(dueDate) {
  if (!isValidFollowUpDate(dueDate)) return null
  const timestamp = Date.parse(`${dueDate}T23:59:59.999+07:00`)
  return Number.isFinite(timestamp) ? timestamp : null
}

// A task is overdue when it is still pending and its due date is before today.
export function isFollowUpOverdue(record, now = Date.now()) {
  if (!record || record.status !== 'PENDING') return false
  const today = getFollowUpToday(now)
  if (today === null || !isValidFollowUpDate(record.dueDate)) return false
  return record.dueDate < today
}

// Whole days from today to the due date in GMT+7: negative when overdue.
export function followUpDaysUntilDue(dueDate, now = Date.now()) {
  const today = getFollowUpToday(now)
  if (today === null || !isValidFollowUpDate(dueDate)) return null
  return Math.round((Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
}

// Takes the record, not the date: "Overdue" is a verdict about work still
// outstanding, so only a pending task earns it. A completed or cancelled task
// gets the same fact without the alarm - the day it fell due, not a demand to
// act on it - which is what isFollowUpOverdue has always said about it.
export function formatFollowUpDueLabel(record, now = Date.now()) {
  const days = followUpDaysUntilDue(record?.dueDate, now)
  if (days === null) return 'No due date'
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  if (days > 0) return `Due in ${days} days`

  const late = Math.abs(days)
  if (record?.status !== 'PENDING') return `Due ${late} ${late === 1 ? 'day' : 'days'} ago`
  return `Overdue by ${late} ${late === 1 ? 'day' : 'days'}`
}
