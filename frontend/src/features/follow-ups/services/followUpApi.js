import { ApiError, request } from '../../../shared/api/client'
import { NO_FOLLOW_UP_REMINDER } from '../followUpConstants'

// Wire adapter for /api/follow-ups (docs/openapi.yaml, F06).
// Keep API names and enum conversions at the feature boundary.
//
// `reminderMinutes` and `dueTime` are NOT in the contract yet. Until the backend
// adds the columns, they are stored per browser so the UI stays usable, and they
// are only sent to the API when VITE_FOLLOWUP_REMINDER_API_READY is "true".
// Sending an unknown field to a strict validator would fail the whole
// create/update. Both fields belong to the same proposal (docs/api.md), so one
// flag covers them.
const REMINDER_PREFIX = 'careerdock.follow-ups.reminder.'
const DUE_TIME_PREFIX = 'careerdock.follow-ups.due-time.'
export const FOLLOWUP_REMINDER_API_READY =
  import.meta.env.VITE_FOLLOWUP_REMINDER_API_READY === 'true'

function scopeKey(scope, id, prefix = REMINDER_PREFIX) {
  if (!scope) throw new Error('Follow-up user is required.')
  return prefix + scope + '.' + encodeURIComponent(String(id))
}

function getReminder(scope, id) {
  try {
    return Number(localStorage.getItem(scopeKey(scope, id)) ?? NO_FOLLOW_UP_REMINDER)
  } catch {
    return Number(NO_FOLLOW_UP_REMINDER)
  }
}

function saveReminder(scope, id, reminderMinutes) {
  try {
    if (Number(reminderMinutes) > 0) {
      localStorage.setItem(scopeKey(scope, id), String(Number(reminderMinutes)))
    } else {
      localStorage.removeItem(scopeKey(scope, id))
    }
  } catch {
    // The reminder is an optional UI preference, not follow-up persistence.
  }
}

function getDueTime(scope, id) {
  try {
    return localStorage.getItem(scopeKey(scope, id, DUE_TIME_PREFIX))
  } catch {
    return null
  }
}

function saveDueTime(scope, id, dueTime) {
  try {
    const key = scopeKey(scope, id, DUE_TIME_PREFIX)
    if (dueTime) localStorage.setItem(key, String(dueTime))
    else localStorage.removeItem(key)
  } catch {
    // The time is an optional UI preference, not follow-up persistence.
  }
}

function fromWire(scope, record) {
  if (!record || !Number.isInteger(record.id) || !Number.isInteger(record.applicationId)
      || typeof record.title !== 'string' || typeof record.dueDate !== 'string') {
    throw new Error('Unexpected follow-up API response.')
  }
  return {
    id: record.id,
    applicationId: record.applicationId,
    application: record.application,
    title: record.title,
    description: record.description ?? '',
    dueDate: record.dueDate,
    dueTime: FOLLOWUP_REMINDER_API_READY ? record.dueTime ?? null : getDueTime(scope, record.id),
    status: record.status,
    // The contract calculates `overdue`; the UI recomputes it per render so a
    // page left open overnight does not show a stale flag.
    overdue: record.overdue,
    reminderMinutes: FOLLOWUP_REMINDER_API_READY
      ? Number(record.reminderMinutes ?? NO_FOLLOW_UP_REMINDER)
      : getReminder(scope, record.id),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

function toWire(draft) {
  const payload = {
    applicationId: draft.applicationId,
    title: draft.title,
    description: draft.description || null,
    dueDate: draft.dueDate,
    status: draft.status,
  }
  if (FOLLOWUP_REMINDER_API_READY) {
    payload.reminderMinutes = Number(draft.reminderMinutes)
    payload.dueTime = draft.dueTime ?? null
  }
  return payload
}

function changesOnly(original, draft) {
  const before = toWire(original)
  return Object.fromEntries(Object.entries(toWire(draft)).filter(([key, value]) =>
    value !== undefined && JSON.stringify(value) !== JSON.stringify(before[key]),
  ))
}

async function send(method, path, body) {
  try {
    return await (body === undefined ? request(method, path) : request(method, path, body))
  } catch (error) {
    if (!(error instanceof ApiError)) throw error
    throw new ApiError(error.status, error.code, {
      message: error.message,
      errors: Object.entries(error.fields ?? {}).map(([field, message]) => ({ field, message })),
    })
  }
}

const detailPath = id => '/follow-ups/' + encodeURIComponent(String(id))

export async function fetchFollowUpList(scope, filters = {}) {
  if (!scope) throw new Error('Follow-up user is required.')
  const params = new URLSearchParams()
  for (const key of ['keyword', 'status', 'applicationId', 'from', 'to', 'overdue']) {
    const value = filters[key]
    if (value != null && value !== '' && !(key === 'status' && value === 'ALL')) {
      params.set(key, String(value))
    }
  }
  const query = params.toString()
  const response = await send('GET', '/follow-ups' + (query ? '?' + query : ''))
  if (!Array.isArray(response?.items)) throw new Error('Unexpected follow-up list response.')
  return response.items.map(record => fromWire(scope, record))
}

export async function fetchFollowUpSummary(scope, { from, to } = {}) {
  if (!scope) throw new Error('Follow-up user is required.')
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const query = params.toString()
  return send('GET', '/follow-ups/summary' + (query ? '?' + query : ''))
}

export async function fetchFollowUp(scope, id) {
  if (!scope) throw new Error('Follow-up user is required.')
  return fromWire(scope, await send('GET', detailPath(id)))
}

export async function persistFollowUp(scope, draft, id, original) {
  if (!scope) throw new Error('Follow-up user is required.')
  let saved
  if (id === null) {
    saved = fromWire(scope, await send('POST', '/follow-ups', toWire(draft)))
  } else {
    const before = original ?? await fetchFollowUp(scope, id)
    const changes = changesOnly(before, draft)
    saved = Object.keys(changes).length
      ? fromWire(scope, await send('PATCH', detailPath(id), changes))
      : before
  }
  if (!FOLLOWUP_REMINDER_API_READY) {
    saveReminder(scope, saved.id, draft.reminderMinutes)
    saveDueTime(scope, saved.id, draft.dueTime)
    return {
      ...saved,
      reminderMinutes: Number(draft.reminderMinutes),
      dueTime: draft.dueTime ?? null,
    }
  }
  return saved
}

// Completing a task is the one-click action on the list, so it gets its own
// call rather than sending a whole draft back.
export async function setFollowUpStatus(scope, id, status) {
  if (!scope) throw new Error('Follow-up user is required.')
  return fromWire(scope, await send('PATCH', detailPath(id), { status }))
}

export async function removeFollowUp(scope, id) {
  if (!scope) throw new Error('Follow-up user is required.')
  await send('DELETE', detailPath(id))
  if (!FOLLOWUP_REMINDER_API_READY) {
    saveReminder(scope, id, 0)
    saveDueTime(scope, id, null)
  }
}
