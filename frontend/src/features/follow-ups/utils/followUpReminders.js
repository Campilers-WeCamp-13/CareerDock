import { FOLLOW_UP_DAY_OFFSET_MINUTES, FOLLOW_UP_REMINDERS } from '../followUpConstants'
import { followUpDaysUntilDue, followUpDueEnd, followUpDueStart } from './followUpDates'
import { formatDate } from '../../../shared/utils/formatDate'

const reminderOffsets = new Set(FOLLOW_UP_REMINDERS.map(option => Number(option.value)))
const DAY = FOLLOW_UP_DAY_OFFSET_MINUTES * 60_000

// How long an overdue alert stays deduplicated. Long enough that a task left
// undone for weeks is not announced again every session, short enough that the
// stored delivery list cannot grow without bound.
const OVERDUE_DEDUPE_DAYS = 30

// The hook delivers one alert per check, so the order here decides what a user
// sees first. A task still worth doing on time outranks one that has already
// slipped: a backlog of overdue tasks must not delay the task due today.
const KIND_ORDER = { before: 0, overdue: 1 }

// A reminder is eligible only while the task is still pending. Every offset is
// a whole number of days, so the window opens at the START of the day the
// label names and closes when the due day ends: "1 day before" is the whole of
// the day before, not a moment on it. The stored value counts back from the end
// of the due day, hence the minus one (see followUpConstants).
//
// A task that is past its due day and still pending produces a second kind of
// alert, so a missed task is chased rather than going quiet.
export function getDueFollowUpReminders(records, now = Date.now()) {
  return records.flatMap(record => {
    if (!record || record.id == null || record.status !== 'PENDING') return []

    const minutes = record.reminderMinutes
    if (!Number.isInteger(minutes) || minutes <= 0 || !reminderOffsets.has(minutes)) return []

    const end = followUpDueEnd(record.dueDate)
    const dayStart = followUpDueStart(record.dueDate)
    if (end === null || dayStart === null) return []

    const shared = {
      id: record.id,
      end,
      dueDate: record.dueDate,
      title: record.title?.trim() || 'Follow-up task',
    }

    const windowStart = dayStart - (minutes / FOLLOW_UP_DAY_OFFSET_MINUTES - 1) * DAY
    if (now >= windowStart && now < end) {
      return [{
        ...shared,
        kind: 'before',
        // Identical schedules are delivered once; changing the due date or the
        // selected offset permits a new delivery.
        key: JSON.stringify([String(record.id), record.dueDate, minutes]),
        expiresAt: end,
      }]
    }

    // Overdue: the due day is over and the task is still pending. This is
    // the one alert with no deadline of its own, because the work it names has
    // not gone away -- it is delivered once per due day, so rescheduling the
    // task earns a new alert and polling earns none. A task set to "No
    // reminder" stays silent here too: that choice opts out of being chased,
    // not only of being warned early (the offset check above drops it).
    if (now > end) {
      return [{
        ...shared,
        kind: 'overdue',
        key: JSON.stringify([String(record.id), record.dueDate, 'overdue']),
        expiresAt: end + OVERDUE_DEDUPE_DAYS * DAY,
      }]
    }

    return []
  }).sort((a, b) =>
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.end - b.end || a.key.localeCompare(b.key))
}

function relativeDay(days) {
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days > 1) return `in ${days} days`
  if (days < 0) return `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago`
  return 'soon'
}

export function formatFollowUpReminder(reminder, now = Date.now()) {
  if (reminder.kind === 'overdue') {
    const late = Math.abs(followUpDaysUntilDue(reminder.dueDate, now) ?? 0)
    return `Follow-up overdue by ${late} ${late === 1 ? 'day' : 'days'}: ${reminder.title}.`
  }

  return `Follow-up due ${relativeDay(followUpDaysUntilDue(reminder.dueDate, now))}: ${reminder.title}.`
}

// The notification-centre entry for a reminder. The reminder's own key is
// already the rule for "the same alert", so the id is built from it: the centre
// then stores one entry per alert for good, even across reloads, while the
// hook's session list only stops it being toasted twice.
export function followUpNotification(reminder, now = Date.now()) {
  const overdue = reminder.kind === 'overdue'

  return {
    id: `follow-up-${reminder.key}`,
    // An overdue task is a warning about work left undone, not a heads-up.
    kind: overdue ? 'warning' : 'reminder',
    title: overdue ? 'Follow-up overdue' : 'Follow-up reminder',
    body: formatFollowUpReminder(reminder, now),
    meta: `Due ${formatDate(reminder.dueDate)}`,
    target: { kind: 'follow-up', id: reminder.id },
  }
}
