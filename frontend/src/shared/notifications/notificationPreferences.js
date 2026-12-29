// Mock preferences are browser-local. Real preferences use server-confirmed values.
// Scope by stable account ID AND auth environment so mock and real users never share it.
export const DEFAULT_INACTIVITY_THRESHOLD = 14
export const INACTIVITY_THRESHOLD_ERROR = 'Enter a whole number between 1 and 365 days.'
const LEGACY_PREFIX = 'careerdock.settings.inactivity-threshold.'
const STORAGE_PREFIX = 'careerdock.notification.inactivity.v1:'
const EMAIL_STORAGE_PREFIX = 'careerdock.notification.interview-email.v1:'
const realThresholds = new Map()
const CHANGE_EVENT = 'careerdock:notification-preferences-changed'

export function getNotificationPreferenceScope(user) {
  const id = user?.id
  if ((typeof id !== 'string' && typeof id !== 'number') || !String(id).trim()) return null
  const mode = import.meta.env.VITE_USE_MOCK === 'false' ? 'real' : 'mock'
  return `${mode}:${encodeURIComponent(String(id))}`
}

export function parseInactivityThreshold(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value).trim()
  if (!/^\d+$/.test(text)) return null
  const days = Number(text)
  return Number.isInteger(days) && days >= 1 && days <= 365 ? days : null
}

const keyFor = scope => `${STORAGE_PREFIX}${scope}`

export function getInactivityThreshold(scope, legacyScope = null) {
  if (!scope) return DEFAULT_INACTIVITY_THRESHOLD
  if (scope.startsWith('real:')) return realThresholds.get(scope) ?? DEFAULT_INACTIVITY_THRESHOLD
  try {
    const stored = window.localStorage.getItem(keyFor(scope))
    // Preserve an existing mock preference from the earlier Kanban implementation.
    const value = stored ?? (legacyScope ? window.localStorage.getItem(LEGACY_PREFIX + legacyScope) : null)
    return parseInactivityThreshold(value) ?? DEFAULT_INACTIVITY_THRESHOLD
  } catch {
    return DEFAULT_INACTIVITY_THRESHOLD
  }
}

export function saveInactivityThreshold(scope, value) {
  const days = parseInactivityThreshold(value)
  if (!scope || scope.startsWith('real:') || days === null) return false
  try {
    window.localStorage.setItem(keyFor(scope), String(days))
  } catch {
    return false
  }
  // Storage events only notify other tabs; this event updates same-tab consumers.
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { scope } }))
  return true
}

export function subscribeInactivityThreshold(scope, onChange, legacyScope = null) {
  if (!scope) return () => {}
  function onLocalChange(event) {
    if (event.detail?.scope === scope) onChange()
  }
  function onStorageChange(event) {
    if (event.key === keyFor(scope) || (legacyScope && event.key === LEGACY_PREFIX + legacyScope) || event.key === null) onChange()
  }
  window.addEventListener(CHANGE_EVENT, onLocalChange)
  window.addEventListener('storage', onStorageChange)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onLocalChange)
    window.removeEventListener('storage', onStorageChange)
  }
}

// Only call after a successful GET/PATCH. Never persist a pretend real-mode save.
export function acceptServerInactivityThreshold(scope, value) {
  const days = parseInactivityThreshold(value)
  if (!scope?.startsWith('real:') || days === null) return
  realThresholds.set(scope, days)
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { scope } }))
}

export function getMockInterviewEmailEnabled(scope) {
  if (!scope?.startsWith('mock:')) return true
  try {
    return window.localStorage.getItem(EMAIL_STORAGE_PREFIX + scope) !== 'false'
  } catch {
    return true
  }
}

export function saveMockInterviewEmailEnabled(scope, enabled) {
  if (!scope?.startsWith('mock:') || typeof enabled !== 'boolean') return false
  try {
    window.localStorage.setItem(EMAIL_STORAGE_PREFIX + scope, String(enabled))
    return true
  } catch {
    return false
  }
}

// Compatibility subscription for consumers of the earlier account-scoped API.
export function subscribeToNotificationPreferences(onChange) {
  function onStorage(event) {
    if (event.key === null || event.key?.startsWith(STORAGE_PREFIX) || event.key?.startsWith(LEGACY_PREFIX)) onChange()
  }
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onStorage)
  }
}

export function preferenceScopeFromAccountScope(accountScope) {
  if (!accountScope) return null
  try {
    const parts = JSON.parse(decodeURIComponent(accountScope))
    if (!Array.isArray(parts) || parts.length !== 2 || typeof parts[1] !== 'string' || !parts[1].trim()) return null
    return getNotificationPreferenceScope({ id: parts[0] })
  } catch {
    return null
  }
}
