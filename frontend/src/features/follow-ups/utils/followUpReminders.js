import { FOLLOW_UP_REMINDERS } from '../followUpConstants'
import { followUpDueEnd, followUpDaysUntilDue } from './followUpDates'

const reminderOptions = new Set(FOLLOW_UP_REMINDERS.map(option => Number(option.value)))
const MINUTE = 60_000

// A reminder is eligible only while the task is still pending and the due day
// has not ended. `reminderMinutes` counts back from the end of the due date.
export function getDueFollowUpReminders(records, now = Date.now()) {
  return records.flatMap(record => {
    if (!record || record.id == null || record.status !== 'PENDING') return []

    const minutes = record.reminderMinutes
    if (!Number.isInteger(minutes) || minutes <= 0 || !reminderOptions.has(minutes)) return []

    const end = followUpDueEnd(record.dueDate)
    if (end === null || now < end - minutes * MINUTE || now >= end) return []

    // Identical schedules are delivered once; changing the due date or the
    // selected reminder offset permits a new delivery.
    return [{
      key: JSON.stringify([String(record.id), end, minutes]),
      end,
      dueDate: record.dueDate,
      title: record.title?.trim() || 'Follow-up task',
    }]
  }).sort((a, b) => a.end - b.end || a.key.localeCompare(b.key))
}

export function formatFollowUpReminder(reminder, now = Date.now()) {
  const days = followUpDaysUntilDue(reminder.dueDate, now)
  let when = 'soon'
  if (days === 0) when = 'today'
  else if (days === 1) when = 'tomorrow'
  else if (days > 1) when = `in ${days} days`
  else if (days < 0) when = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago`
  return `Follow-up due ${when}: ${reminder.title}.`
}
