import { FOLLOW_UP_DAY_OFFSET_MINUTES, FOLLOW_UP_REMINDERS } from '../followUpConstants'
import { followUpDaysUntilDue, followUpDueEnd, followUpDueStart } from './followUpDates'

const reminderOffsets = new Set(FOLLOW_UP_REMINDERS.map(option => Number(option.value)))
const DAY = FOLLOW_UP_DAY_OFFSET_MINUTES * 60_000

// A reminder is eligible only while the task is still pending. Every offset is
// a whole number of days, so the window opens at the START of the day the
// label names and closes when the due day ends: "1 day before" is the whole of
// the day before, not a moment on it. The stored value counts back from the end
// of the due day, hence the minus one (see followUpConstants).
export function getDueFollowUpReminders(records, now = Date.now()) {
  return records.flatMap(record => {
    if (!record || record.id == null || record.status !== 'PENDING') return []

    const minutes = record.reminderMinutes
    if (!Number.isInteger(minutes) || minutes <= 0 || !reminderOffsets.has(minutes)) return []

    const end = followUpDueEnd(record.dueDate)
    const dayStart = followUpDueStart(record.dueDate)
    if (end === null || dayStart === null) return []

    const windowStart = dayStart - (minutes / FOLLOW_UP_DAY_OFFSET_MINUTES - 1) * DAY
    if (now < windowStart || now >= end) return []

    return [{
      id: record.id,
      end,
      dueDate: record.dueDate,
      title: record.title?.trim() || 'Follow-up task',
      // Identical schedules are delivered once; changing the due date or the
      // selected offset permits a new delivery.
      key: JSON.stringify([String(record.id), record.dueDate, minutes]),
      expiresAt: end,
    }]
  }).sort((a, b) => a.end - b.end || a.key.localeCompare(b.key))
}

function relativeDay(days) {
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days > 1) return `in ${days} days`
  if (days < 0) return `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago`
  return 'soon'
}

export function formatFollowUpReminder(reminder, now = Date.now()) {
  return `Follow-up due ${relativeDay(followUpDaysUntilDue(reminder.dueDate, now))}: ${reminder.title}.`
}
