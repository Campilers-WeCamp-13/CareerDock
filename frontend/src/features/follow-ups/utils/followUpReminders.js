import {
  FOLLOW_UP_DAY_OFFSET_MINUTES,
  FOLLOW_UP_DUE_ALERT_GRACE_MINUTES,
  FOLLOW_UP_REMINDERS,
} from '../followUpConstants'
import {
  followUpDaysUntilDue, followUpDueAt, isValidFollowUpTime, toFollowUpTimestamp,
} from './followUpDates'

const reminderOffsets = new Set(FOLLOW_UP_REMINDERS.map(option => Number(option.value)))
const MINUTE = 60_000
const DAY = FOLLOW_UP_DAY_OFFSET_MINUTES * MINUTE

// A reminder is eligible only while the task is still pending. The window
// always closes at the due moment -- the appointment time when the task has
// one, otherwise the end of the due day -- but where it opens depends on the
// scale of the offset (see followUpConstants): a whole-day offset is anchored
// to the day, so "1 day before" names the same morning whether or not a time is
// set, while a clock offset counts back from the due moment itself.
//
// A task with a time produces two alerts: the advance notice, and the "it is
// time" alert at the moment itself, which is what an appointment needs.
export function getDueFollowUpReminders(records, now = Date.now()) {
  return records.flatMap(record => {
    if (!record || record.id == null || record.status !== 'PENDING') return []

    const minutes = record.reminderMinutes
    if (!Number.isInteger(minutes) || minutes <= 0 || !reminderOffsets.has(minutes)) return []

    const end = followUpDueAt(record)
    if (end === null) return []

    const timed = isValidFollowUpTime(record.dueTime)
    const windowStart = minutes >= FOLLOW_UP_DAY_OFFSET_MINUTES
      ? toFollowUpTimestamp(record.dueDate, '00:00') - (minutes / FOLLOW_UP_DAY_OFFSET_MINUTES - 1) * DAY
      : end - minutes * MINUTE

    const shared = {
      end,
      dueDate: record.dueDate,
      dueTime: timed ? record.dueTime : null,
      title: record.title?.trim() || 'Follow-up task',
    }
    const entries = []

    // Identical schedules are delivered once; changing the due moment or the
    // selected offset permits a new delivery.
    if (windowStart < end && now >= windowStart && now < end) {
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

function relativeDay(days) {
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days > 1) return `in ${days} days`
  if (days < 0) return `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago`
  return 'soon'
}

export function formatFollowUpReminder(reminder, now = Date.now()) {
  if (reminder.kind === 'due') {
    return `Follow-up due now (${reminder.dueTime}): ${reminder.title}.`
  }

  // Hours and minutes are only worth reading out on the last day; further out,
  // and for a task with no time at all, the day itself is the useful part.
  const when = reminder.dueTime && reminder.end - now < DAY
    ? `in ${countdown(reminder.end - now)}`
    : relativeDay(followUpDaysUntilDue(reminder.dueDate, now))

  return reminder.dueTime
    ? `Follow-up at ${reminder.dueTime} ${when}: ${reminder.title}.`
    : `Follow-up due ${when}: ${reminder.title}.`
}
