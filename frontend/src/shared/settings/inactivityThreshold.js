// How many quiet days make an application "awaiting an update". The board
// reads it, the Settings page writes it, and the notification poll measures
// against it, so it cannot live inside any one of them.
//
// Kept per account in localStorage. GET/PATCH /api/settings/notifications is
// agreed but not built (docs/api.md), so this is the frontend's own copy of
// the same preference: the default and the bounds below are the contract's,
// which is what makes it swappable for the endpoint later without changing a
// caller.

const KEY_PREFIX = 'careerdock.settings.inactivity-threshold.'

export const DEFAULT_INACTIVITY_THRESHOLD_DAYS = 14
export const MIN_INACTIVITY_THRESHOLD_DAYS = 1
export const MAX_INACTIVITY_THRESHOLD_DAYS = 365

const key = scope => KEY_PREFIX + scope

// A threshold from outside the frontend is only trusted inside the contract's
// own bounds; anything else falls back to the documented default. A rejected
// value is not an error to show -- it is a stored value the app refuses to
// believe, and the default is the honest reading of it.
export function normalizeInactivityThreshold(value) {
  const days = Number(value)
  return Number.isInteger(days)
    && days >= MIN_INACTIVITY_THRESHOLD_DAYS
    && days <= MAX_INACTIVITY_THRESHOLD_DAYS
    ? days
    : DEFAULT_INACTIVITY_THRESHOLD_DAYS
}

// What a form may accept, which is stricter: a value outside the bounds is a
// mistake worth naming rather than silently rounding to the default.
export function isInactivityThresholdInput(value) {
  const raw = String(value ?? '').trim()
  if (!/^\d+$/.test(raw)) return false
  const days = Number(raw)
  return days >= MIN_INACTIVITY_THRESHOLD_DAYS && days <= MAX_INACTIVITY_THRESHOLD_DAYS
}

const listeners = new Set()

export function subscribeToInactivityThreshold(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function readInactivityThreshold(scope) {
  if (!scope) return DEFAULT_INACTIVITY_THRESHOLD_DAYS
  try {
    return normalizeInactivityThreshold(localStorage.getItem(key(scope)))
  } catch {
    return DEFAULT_INACTIVITY_THRESHOLD_DAYS
  }
}

// Returns the value that is now in force, which is the stored one when it was
// accepted and the current one when it was not.
export function saveInactivityThreshold(scope, value) {
  if (!scope || !isInactivityThresholdInput(value)) return readInactivityThreshold(scope)

  const days = Number(String(value).trim())
  try {
    localStorage.setItem(key(scope), String(days))
  } catch {
    // An unavailable store means the choice does not survive a reload; the
    // listeners below still see it, so the session behaves as asked.
  }
  for (const listener of listeners) listener()
  return days
// Adapter for the existing Kanban and bell account-scope API.
// Notification preferences are the single source of truth: mock storage or
// server-confirmed real values. Do not create a second writable store.
import {
  DEFAULT_INACTIVITY_THRESHOLD,
  getInactivityThreshold,
  parseInactivityThreshold,
  preferenceScopeFromAccountScope,
  saveInactivityThreshold as savePreference,
  subscribeToNotificationPreferences,
} from '../notifications/notificationPreferences'

export const DEFAULT_INACTIVITY_THRESHOLD_DAYS = DEFAULT_INACTIVITY_THRESHOLD
export const MIN_INACTIVITY_THRESHOLD_DAYS = 1
export const MAX_INACTIVITY_THRESHOLD_DAYS = 365

export function normalizeInactivityThreshold(value) {
  return parseInactivityThreshold(value) ?? DEFAULT_INACTIVITY_THRESHOLD_DAYS
}

export function isInactivityThresholdInput(value) {
  return parseInactivityThreshold(value) !== null
}

export const subscribeToInactivityThreshold = subscribeToNotificationPreferences

export function readInactivityThreshold(scope) {
  return getInactivityThreshold(preferenceScopeFromAccountScope(scope), scope)
}

export function saveInactivityThreshold(scope, value) {
  savePreference(preferenceScopeFromAccountScope(scope), value)
  return readInactivityThreshold(scope)
}
