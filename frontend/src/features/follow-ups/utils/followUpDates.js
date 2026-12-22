import { FOLLOW_UP_OFFSET_MINUTES } from '../followUpConstants'

// A follow-up is date-based (dueDate). `dueTime` is optional: it turns the task
// into an appointment and is the only place a time of day is parsed here.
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

export function formatFollowUpDueLabel(dueDate, now = Date.now()) {
  const days = followUpDaysUntilDue(dueDate, now)
  if (days === null) return 'No due date'
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  if (days === -1) return 'Overdue by 1 day'
  if (days < 0) return `Overdue by ${Math.abs(days)} days`
  return `Due in ${days} days`
}
