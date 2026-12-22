import {
  FOLLOW_UP_DUE_ALERT_GRACE_MINUTES,
  FOLLOW_UP_REMINDERS,
  FOLLOW_UP_TIMED_REMINDERS,
} from '../followUpConstants'
import { followUpDueAt, followUpDaysUntilDue, isValidFollowUpTime } from './followUpDates'

const offsets = options => new Set(options.map(option => Number(option.value)))
const dateOffsets = offsets(FOLLOW_UP_REMINDERS)
const timedOffsets = offsets(FOLLOW_UP_TIMED_REMINDERS)
const MINUTE = 60_000

// A reminder is eligible only while the task is still pending. `reminderMinutes`
// counts back from the due moment: the appointment time when the task has one,
// otherwise the end of the due day.
//
// A task with a time produces two alerts: the advance notice, and the "it is
// time" alert at the moment itself, which is what an appointment needs. The
// offsets are checked against the list the task actually offers, so a value
// that belongs to the other mode is ignored rather than fired at a wrong time.
export function getDueFollowUpReminders(records, now = Date.now()) {
  return records.flatMap(record => {
    if (!record || record.id == null || record.status !== 'PENDING') return []

    const timed = isValidFollowUpTime(record.dueTime)
    const minutes = record.reminderMinutes
    const allowed = timed ? timedOffsets : dateOffsets
    if (!Number.isInteger(minutes) || minutes <= 0 || !allowed.has(minutes)) return []

    const end = followUpDueAt(record)
    if (end === null) return []

    const shared = {
      end,
      dueDate: record.dueDate,
      dueTime: timed ? record.dueTime : null,
      title: record.title?.trim() || 'Follow-up task',
    }
    const entries = []

    // Identical schedules are delivered once; changing the due moment or the
    // selected offset permits a new delivery.
    if (now >= end - minutes * MINUTE && now < end) {
      entries.push({
        ...shared,
        kind: 'before',
        key: JSON.stringify([String(record.id), end, minutes, 'before']),
        expiresAt: end,
      })
    }

    if (timed) {
      const graceEnd = end + FOLLOW_UP_DUE_ALERT_GRACE_MINUTES * MINUTE
      if (now >= end && now < graceEnd) {
        entries.push({
          ...shared,
          kind: 'due',
          key: JSON.stringify([String(record.id), end, 'due']),
          expiresAt: graceEnd,
        })
      }
    }

    return entries
  }).sort((a, b) => a.end - b.end || a.key.localeCompare(b.key))
}

function countdown(remaining) {
  if (remaining < MINUTE) return 'less than a minute'
  const minutes = Math.ceil(remaining / MINUTE)
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  const text = `${hours} hour${hours === 1 ? '' : 's'}`
  return rest ? `${text} ${rest} minute${rest === 1 ? '' : 's'}` : text
}

export function formatFollowUpReminder(reminder, now = Date.now()) {
  if (reminder.kind === 'due') {
    return `Follow-up due now (${reminder.dueTime}): ${reminder.title}.`
  }

  // An appointment reads in hours and minutes; a whole-day task reads in days.
  if (reminder.dueTime) {
    return `Follow-up at ${reminder.dueTime} in ${countdown(reminder.end - now)}: ${reminder.title}.`
  }

  const days = followUpDaysUntilDue(reminder.dueDate, now)
  let when = 'soon'
  if (days === 0) when = 'today'
  else if (days === 1) when = 'tomorrow'
  else if (days > 1) when = `in ${days} days`
  else if (days < 0) when = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago`
  return `Follow-up due ${when}: ${reminder.title}.`
}
