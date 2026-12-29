// Read/unread state for the reminders shown on the Follow-ups page. The
// contract keeps this in the frontend, per browser, so it lives in
// localStorage next to the rest of the workspace state and never goes on the
// wire. Keys are the reminder keys from followUpReminders.
const READ_PREFIX = 'careerdock.follow-ups.notifications.read.'

const storageKey = scope => {
  if (!scope) throw new Error('Follow-up user is required.')
  return READ_PREFIX + scope
}

// Stored as [key, expiresAt] so an entry can be dropped once the reminder it
// marks can no longer fire. Without that the list would grow for every task
// the user ever read.
export function loadReadReminders(scope, now = Date.now()) {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey(scope)) ?? '[]')
    if (!Array.isArray(entries)) return new Map()
    return new Map(entries.filter(entry =>
      Array.isArray(entry) && typeof entry[0] === 'string'
      && Number.isFinite(entry[1]) && entry[1] > now,
    ))
  } catch {
    return new Map()
  }
}

export function saveReadReminders(scope, read) {
  try {
    localStorage.setItem(storageKey(scope), JSON.stringify([...read]))
  } catch {
    // Read state is a convenience, not data: an unavailable store just means
    // the markers do not survive a reload.
  }
}

// The reminders that are live now, each one told whether it has been read.
export function readFollowUpNotifications(reminders, read) {
  const items = reminders.map(reminder => ({ ...reminder, read: read.has(reminder.key) }))
  return { items, unread: items.filter(item => !item.read).length }
}

// Marking also drops markers that have expired, so the stored list is pruned
// on every write as well as on every read and never grows without bound.
export function markRemindersRead(read, reminders, now = Date.now()) {
  const next = new Map([...read].filter(([, expiresAt]) => expiresAt > now))
  for (const reminder of reminders) next.set(reminder.key, reminder.expiresAt)
  return next
}
