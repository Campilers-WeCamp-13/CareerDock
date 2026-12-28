import { INTERVIEW_REMINDERS } from '../interviewConstants'
import { toInterviewTimestamp } from './interviewDateTime'
import { formatDate } from '../../../shared/utils/formatDate'

const reminderOptions = new Set(INTERVIEW_REMINDERS.map(option => Number(option.value)))
const MINUTE = 60_000

// A reminder is eligible only before the interview starts. Reusing the explicit
// GMT+7 conversion avoids depending on the machine's local timezone.
export function getDueInterviewReminders(records, now = Date.now()) {
  return records.flatMap(record => {
    if (!record || record.id == null || record.status !== 'SCHEDULED') return []
    const minutes = record.reminderMinutes
    if (!Number.isInteger(minutes) || minutes <= 0 || !reminderOptions.has(minutes)) return []

    const start = toInterviewTimestamp(record.interviewDate, record.interviewTime)
    if (start === null || now < start - minutes * MINUTE || now >= start) return []

    // Identical schedules are delivered once; rescheduling or changing the
    // selected reminder offset permits a new delivery.
    return [{
      id: String(record.id),
      key: JSON.stringify([String(record.id), start, minutes]),
      start,
      interviewDate: record.interviewDate,
      interviewTime: record.interviewTime,
      round: record.round?.trim() || 'Interview',
    }]
  }).sort((a, b) => a.start - b.start || a.key.localeCompare(b.key))
}

export function formatInterviewReminder(reminder, now = Date.now()) {
  const remaining = reminder.start - now
  let time = 'less than a minute'
  if (remaining >= MINUTE) {
    const minutes = Math.ceil(remaining / MINUTE)
    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60)
      const rest = minutes % 60
      time = `${hours} hour${hours === 1 ? '' : 's'}`
      if (rest) time += ` ${rest} minute${rest === 1 ? '' : 's'}`
    } else {
      time = `${minutes} minute${minutes === 1 ? '' : 's'}`
    }
  }
  return `Upcoming interview: ${reminder.round} starts in ${time}.`
}

// The notification-centre entry for a reminder. Built from the reminder's own
// key, which is already the rule for "the same alert at the same schedule", so
// the centre keeps one entry per delivery however often a poll rediscovers it.
export function interviewNotification(reminder, now = Date.now()) {
  return {
    id: `interview-${reminder.key}`,
    kind: 'reminder',
    title: 'Interview reminder',
    body: formatInterviewReminder(reminder, now),
    meta: `${formatDate(reminder.interviewDate)} at ${reminder.interviewTime}`,
    target: { kind: 'interview', id: reminder.id },
  }
}
