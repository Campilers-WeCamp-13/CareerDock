// The in-app notification centre: one list per signed-in workspace, kept in
// localStorage so the bell still shows yesterday's warnings after a reload.
// There is no endpoint for this - docs/api.md lists "the notification bell and
// its read/unread state (localStorage)" as frontend-only work.
//
// Producers (interview reminders, follow-up reminders, inactivity warnings)
// call addNotification with an id they derive from the record. That id is the
// whole duplicate-prevention rule: the same alert for the same record at the
// same schedule is stored once, however many times a poll rediscovers it, and
// across reloads. A rescheduled interview, a new due moment or a status change
// produces a different id, which is a genuinely new alert.

const KEY_PREFIX = 'careerdock.notifications.'

// Enough to scroll through, few enough that the stored JSON stays small.
export const NOTIFICATION_LIMIT = 50

// A stale warning is noise, not history: nothing older is kept or counted.
export const NOTIFICATION_MAX_AGE_DAYS = 30

const DAY = 86_400_000

const key = scope => KEY_PREFIX + scope

// One list per account, keyed the same way the interview and follow-up stores
// key theirs, so two accounts on one browser never see each other's alerts.
// Takes the pieces rather than the user object: this module stays free of any
// feature import.
export function buildNotificationScope(userId, identity) {
  if (userId == null || typeof identity !== 'string' || !identity.trim()) return null
  return encodeURIComponent(JSON.stringify([String(userId), identity.trim()]))
}

// useSyncExternalStore compares snapshots by reference, so every read of an
// unchanged scope has to return the very same array. The cache is also what
// lets the bell re-render the instant a producer adds something.
const cache = new Map()
const listeners = new Set()

function notify() {
  for (const listener of listeners) listener()
}

export function subscribeToNotifications(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function isNotification(item) {
  return Boolean(item)
    && typeof item.id === 'string' && item.id !== ''
    && typeof item.title === 'string'
    && typeof item.body === 'string'
    && Number.isFinite(item.createdAt)
}

// Newest first, expired entries dropped, never longer than the limit.
function tidy(items, now) {
  const oldest = now - NOTIFICATION_MAX_AGE_DAYS * DAY
  const seen = new Set()
  return items
    .filter(item => isNotification(item) && item.createdAt > oldest && !seen.has(item.id) && seen.add(item.id))
    .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id))
    .slice(0, NOTIFICATION_LIMIT)
}

function load(scope, now) {
  try {
    const raw = JSON.parse(localStorage.getItem(key(scope)) ?? '[]')
    return tidy(Array.isArray(raw) ? raw : [], now)
  } catch {
    return []
  }
}

function save(scope, items) {
  cache.set(scope, items)
  try {
    localStorage.setItem(key(scope), JSON.stringify(items))
  } catch {
    // Keep the in-memory list when storage is full or blocked.
  }
  notify()
}

export function readNotifications(scope, now = Date.now()) {
  if (!scope) return []
  const cached = cache.get(scope)
  if (cached) {
    // Pruning on read would change the snapshot mid-render, so an expired
    // entry only disappears the next time something is written.
    return cached
  }
  const items = load(scope, now)
  cache.set(scope, items)
  return items
}

// Returns true when the alert was new, which is what a caller uses to decide
// whether to also raise a toast.
export function addNotification(scope, item, now = Date.now()) {
  if (!scope) return false

  const entry = { read: false, ...item, createdAt: item?.createdAt ?? now }
  if (!isNotification(entry)) return false

  const current = readNotifications(scope, now)
  if (current.some(existing => existing.id === entry.id)) return false

  save(scope, tidy([entry, ...current], now))
  return true
}

export function markAllNotificationsRead(scope, now = Date.now()) {
  if (!scope) return
  const current = readNotifications(scope, now)
  if (!current.some(item => !item.read)) return
  save(scope, current.map(item => (item.read ? item : { ...item, read: true })))
}

export function markNotificationRead(scope, id, now = Date.now()) {
  if (!scope) return
  const current = readNotifications(scope, now)
  if (!current.some(item => item.id === id && !item.read)) return
  save(scope, current.map(item => (item.id === id ? { ...item, read: true } : item)))
}

export function clearNotifications(scope) {
  if (!scope) return
  cache.delete(scope)
  try {
    localStorage.removeItem(key(scope))
  } catch {
    // Nothing to do: the cache is already clear.
  }
  notify()
}

export function countUnreadNotifications(items) {
  return items.filter(item => !item.read).length
}

// Tests and a signed-out session start from a clean store; the stored JSON is
// left alone, since logging out does not discard what was already delivered.
export function resetNotificationCache() {
  cache.clear()
  notify()
}
