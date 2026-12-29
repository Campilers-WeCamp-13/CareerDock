import { FOLLOW_UP_OFFSET_MINUTES } from '../followUpConstants'

// A follow-up is a whole-day task: it has `dueDate` and no time of day (the
// contract dropped `dueTime` in Sprint 3). The two instants below bound that
// day in GMT+7, and everything else here counts in whole days.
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

// The instant the due day starts in GMT+7. A reminder names a day, so it opens
// from this instant, never from a time of day.
export function followUpDueStart(dueDate) {
  if (!isValidFollowUpDate(dueDate)) return null
  const timestamp = Date.parse(`${dueDate}T00:00:00.000+07:00`)
  return Number.isFinite(timestamp) ? timestamp : null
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
