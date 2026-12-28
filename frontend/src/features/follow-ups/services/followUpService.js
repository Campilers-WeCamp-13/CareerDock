import { ApiError } from '../../../shared/api/client'
import { listApplications } from '../../applications/services/applicationService'
import { getFollowUpFormValues, toFollowUpDraft } from '../utils/followUpFormValues'
import { validateFollowUp } from '../utils/followUpValidation'
import {
  fetchFollowUp, fetchFollowUpList, fetchFollowUpSummary,
  persistFollowUp, removeFollowUp, setFollowUpStatus,
} from './followUpApi'

// Mock mode is the default for local development, matching the other features.
// Real mode never falls back to mock storage, even on errors.
export const FOLLOW_UP_MOCK_MODE = import.meta.env.VITE_USE_MOCK !== 'false'
export const FOLLOW_UP_API_ENABLED = !FOLLOW_UP_MOCK_MODE
const KEY_PREFIX = 'careerdock.mock.follow-ups.'

// The account identity moved from username to email in CDK-93, so the scope
// keys on the email. A fresh workspace per user keeps drafts and lists from
// crossing logins.
export function getFollowUpScope(user) {
  const identity = user?.email ?? user?.username
  if (user?.id == null || !identity) throw new Error('Follow-up user is required.')
  return encodeURIComponent(JSON.stringify([String(user.id), identity]))
}

function key(scope) {
  if (!scope) throw new Error('Follow-up user is required.')
  return KEY_PREFIX + scope
}

function read(scope) {
  const raw = localStorage.getItem(key(scope))
  if (raw === null) return []
  const records = JSON.parse(raw)
  if (!Array.isArray(records)) throw new Error('Invalid follow-up storage.')
  return records
}

function write(scope, records) {
  localStorage.setItem(key(scope), JSON.stringify(records))
}

// Used by the sample workspace (shared/dev/sampleWorkspace.js).
export function replaceMockFollowUps(scope, records) {
  write(scope, records)
}

function findIndex(records, id) {
  const index = records.findIndex(record => String(record.id) === String(id))
  if (index < 0) {
    throw new ApiError(404, 'NOT_FOUND', { message: 'Follow-up not found.' })
  }
  return index
}

export async function listFollowUps(scope, filters) {
  if (FOLLOW_UP_API_ENABLED) return fetchFollowUpList(scope, filters)
  return read(scope)
}

export async function getFollowUp(scope, id) {
  if (FOLLOW_UP_API_ENABLED) return fetchFollowUp(scope, id)
  const records = read(scope)
  return records[findIndex(records, id)]
}

export async function getFollowUpServerSummary(scope, period) {
  if (FOLLOW_UP_API_ENABLED) return fetchFollowUpSummary(scope, period)
  throw new ApiError(503, 'FOLLOW_UP_API_UNAVAILABLE')
}

function validateDraft(draft, applications) {
  const values = getFollowUpFormValues(draft)
  const errors = validateFollowUp(values, { applications })

  if (Object.keys(errors).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', {
      message: 'Some fields are invalid.',
      errors: Object.entries(errors).map(([field, message]) => ({ field, message })),
    })
  }

  return toFollowUpDraft(values)
}

// The mock rechecks the latest application list before a write. No await
// occurs between reading the current follow-ups and writing them.
export async function saveFollowUp(scope, draft, id = null, original) {
  if (FOLLOW_UP_API_ENABLED) return persistFollowUp(scope, draft, id, original)
  key(scope)
  const applications = await listApplications()
  const records = read(scope)
  const isEdit = id !== null
  const index = isEdit ? findIndex(records, id) : -1
  const values = validateDraft(draft, applications)

  const now = new Date().toISOString()
  const record = {
    ...values,
    id: isEdit ? records[index].id : crypto.randomUUID(),
    createdAt: isEdit ? records[index].createdAt : now,
    updatedAt: now,
  }

  if (isEdit) records[index] = record
  else records.push(record)

  write(scope, records)
  return record
}

// Completing or cancelling changes only the status of the latest stored
// record: never overwrite a title or due date with a stale snapshot.
export async function changeFollowUpStatus(scope, id, status) {
  if (FOLLOW_UP_API_ENABLED) return setFollowUpStatus(scope, id, status)
  key(scope)
  const records = read(scope)
  const index = findIndex(records, id)
  if (records[index].status === status) return records[index]

  const saved = { ...records[index], status, updatedAt: new Date().toISOString() }
  records[index] = saved
  write(scope, records)
  return saved
}

export async function deleteFollowUp(scope, id) {
  if (FOLLOW_UP_API_ENABLED) return removeFollowUp(scope, id)
  const records = read(scope)
  const index = findIndex(records, id)
  records.splice(index, 1)
  write(scope, records)
}
