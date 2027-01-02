import { ApiError, request } from '../../../shared/api/client'
import { NO_FOLLOW_UP_REMINDER } from '../followUpConstants'

// Wire adapter for /api/follow-ups (docs/openapi.yaml, F06).
// Keep API names and enum conversions at the feature boundary.
//
// `reminderMinutes` is still a column in the contract, so it travels on every
// request, pinned to NO_FOLLOW_UP_REMINDER: follow-up reminders were dropped
// from the UI, and a field the user can no longer set must not be guessed at.
// A follow-up has no time of day either: the contract dropped `dueTime` in
// Sprint 3 and ignores it if sent, so it is not on the wire at all.

function fromWire(record) {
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
    status: record.status,
    // The contract calculates `overdue`; the UI recomputes it per render so a
    // page left open overnight does not show a stale flag.
    overdue: record.overdue,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

function toWire(draft) {
  return {
    applicationId: draft.applicationId,
    title: draft.title,
    description: draft.description || null,
    dueDate: draft.dueDate,
    status: draft.status,
    reminderMinutes: Number(NO_FOLLOW_UP_REMINDER),
  }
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
  return response.items.map(record => fromWire(record))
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
  return fromWire(await send('GET', detailPath(id)))
}

export async function persistFollowUp(scope, draft, id, original) {
  if (!scope) throw new Error('Follow-up user is required.')
  if (id === null) return fromWire(await send('POST', '/follow-ups', toWire(draft)))

  const before = original ?? await fetchFollowUp(scope, id)
  const changes = changesOnly(before, draft)
  return Object.keys(changes).length
    ? fromWire(await send('PATCH', detailPath(id), changes))
    : before
}

// Completing a task is the one-click action on the list, so it gets its own
// call rather than sending a whole draft back.
export async function setFollowUpStatus(scope, id, status) {
  if (!scope) throw new Error('Follow-up user is required.')
  return fromWire(await send('PATCH', detailPath(id), { status }))
}

export async function removeFollowUp(scope, id) {
  if (!scope) throw new Error('Follow-up user is required.')
  await send('DELETE', detailPath(id))
}
