import { ApiError, request } from '../../../shared/api/client'
import { DEFAULT_TIME_FORMAT } from '../interviewConstants'

// Wire adapter for Sprint 2 draft contract PR #22, head 2f173ecd.
// Keep API names and enum conversions at the feature boundary.
const FORMAT_PREFIX = 'careerdock.interviews.time-format.'
const fieldNames = {
  startTime: 'interviewTime',
  interviewType: 'type',
  locationOrMeetingUrl: 'meetingLink',
  lessonsLearned: 'lessons',
}

function scopeKey(scope, id) {
  if (!scope) throw new Error('Interview user is required.')
  return FORMAT_PREFIX + scope + '.' + encodeURIComponent(String(id))
}

function getFormat(scope, id) {
  try {
    return localStorage.getItem(scopeKey(scope, id)) === '12h' ? '12h' : DEFAULT_TIME_FORMAT
  } catch {
    return DEFAULT_TIME_FORMAT
  }
}

function saveFormat(scope, id, format) {
  try {
    if (format === '12h') localStorage.setItem(scopeKey(scope, id), format)
    else localStorage.removeItem(scopeKey(scope, id))
  } catch {
    // Storage is an optional UI preference, not interview persistence.
  }
}

function fromWire(scope, record) {
  if (!record || !Number.isInteger(record.id) || !Number.isInteger(record.applicationId)
      || !['ONLINE', 'ONSITE', 'PHONE'].includes(record.interviewType)
      || typeof record.startTime !== 'string' || !Array.isArray(record.skills)) {
    throw new Error('Unexpected interview API response.')
  }
  return {
    id: record.id,
    applicationId: record.applicationId,
    application: record.application,
    round: record.round,
    type: record.interviewType === 'ONSITE' ? 'ON_SITE' : record.interviewType,
    interviewDate: record.interviewDate,
    interviewTime: record.startTime,
    timeFormat: getFormat(scope, record.id),
    durationMinutes: record.durationMinutes,
    reminderMinutes: record.reminderMinutes,
    color: record.color?.toLowerCase(),
    meetingLink: record.locationOrMeetingUrl ?? '',
    skills: record.skills,
    notes: record.notes ?? '',
    lessons: record.lessonsLearned ?? '',
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

function toWire(draft) {
  return {
    applicationId: draft.applicationId,
    round: draft.round,
    interviewType: draft.type === 'ON_SITE' ? 'ONSITE' : draft.type,
    interviewDate: draft.interviewDate,
    startTime: draft.interviewTime,
    durationMinutes: draft.durationMinutes,
    reminderMinutes: draft.reminderMinutes,
    color: draft.color?.toUpperCase(),
    locationOrMeetingUrl: draft.meetingLink || null,
    skills: draft.skills,
    notes: draft.notes || null,
    lessonsLearned: draft.lessons || null,
    status: draft.status,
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
      errors: Object.entries(error.fields ?? {}).map(([field, message]) => ({
        field: fieldNames[field] ?? field, message,
      })),
    })
  }
}

const detailPath = id => '/interviews/' + encodeURIComponent(String(id))

export async function fetchInterviewList(scope, filters = {}) {
  if (!scope) throw new Error('Interview user is required.')
  const params = new URLSearchParams()
  for (const key of ['keyword', 'status', 'applicationId', 'from', 'to', 'upcoming']) {
    const value = filters[key]
    if (value != null && value !== '' && !(key === 'status' && value === 'ALL')) {
      params.set(key, String(value))
    }
  }
  const query = params.toString()
  const response = await send('GET', '/interviews' + (query ? '?' + query : ''))
  if (!Array.isArray(response?.items)) throw new Error('Unexpected interview list response.')
  return response.items.map(record => fromWire(scope, record))
}

export async function fetchInterviewSummary(scope) {
  if (!scope) throw new Error('Interview user is required.')
  return send('GET', '/interviews/summary')
}

export async function fetchInterview(scope, id) {
  if (!scope) throw new Error('Interview user is required.')
  return fromWire(scope, await send('GET', detailPath(id)))
}

export async function persistInterview(scope, draft, id, original) {
  if (!scope) throw new Error('Interview user is required.')
  let saved
  if (id === null) {
    saved = fromWire(scope, await send('POST', '/interviews', toWire(draft)))
  } else {
    const before = original ?? await fetchInterview(scope, id)
    const changes = changesOnly(before, draft)
    saved = Object.keys(changes).length
      ? fromWire(scope, await send('PATCH', detailPath(id), changes))
      : before
  }
  // The contract stores only canonical HH:mm. Preserve format on this browser
  // after a successful save; never send it to the backend or store record data.
  saveFormat(scope, saved.id, draft.timeFormat)
  return { ...saved, timeFormat: draft.timeFormat === '12h' ? '12h' : DEFAULT_TIME_FORMAT }
}

export async function moveInterview(scope, id, interviewDate, interviewTime) {
  if (!scope) throw new Error('Interview user is required.')
  return fromWire(scope, await send('PATCH', detailPath(id), {
    interviewDate, startTime: interviewTime,
  }))
}

export async function removeInterview(scope, id) {
  if (!scope) throw new Error('Interview user is required.')
  await send('DELETE', detailPath(id))
  saveFormat(scope, id, DEFAULT_TIME_FORMAT)
}
