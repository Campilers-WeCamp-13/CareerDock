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
