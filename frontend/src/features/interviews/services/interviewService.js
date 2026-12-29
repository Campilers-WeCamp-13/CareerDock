import { getUserIdentity } from '../../auth/utils/userIdentity'
import { ApiError } from '../../../shared/api/client'
import { DEFAULT_INTERVIEW_REMINDER, NO_INTERVIEW_REMINDER } from '../interviewConstants'
import { listApplications } from '../../applications/services/applicationService'
import { getInterviewFormValues, toInterviewDraft } from '../utils/interviewFormValues'
import { validateInterview } from '../utils/interviewValidation'
import {
  fetchInterview, fetchInterviewList, fetchInterviewSummary,
  moveInterview, persistInterview, removeInterview,
} from './interviewApi'

// Keep the draft contract opt-in until CDK-85 is available. Real mode never
// falls back to mock storage, even on errors.
export const INTERVIEW_MOCK_MODE = import.meta.env.VITE_USE_MOCK !== 'false'
export const INTERVIEW_API_ENABLED = !INTERVIEW_MOCK_MODE && import.meta.env.VITE_INTERVIEW_API_READY === 'true'
const KEY_PREFIX = 'careerdock.mock.interviews.'

export function getInterviewScope(user) {
  const identity = getUserIdentity(user)
  if (user?.id == null || !identity) throw new Error('Interview user is required.')
  return encodeURIComponent(JSON.stringify([String(user.id), identity]))
}

function key(scope) {
  if (!INTERVIEW_MOCK_MODE) {
    throw new ApiError(503, 'INTERVIEW_API_UNAVAILABLE', {
      message: 'Interview API integration is not available yet.',
    })
  }
  if (!scope) throw new Error('Interview user is required.')
  return KEY_PREFIX + scope
}

function read(scope) {
  const raw = localStorage.getItem(key(scope))
  if (raw === null) return []
  const records = JSON.parse(raw)
  if (!Array.isArray(records)) throw new Error('Invalid interview storage.')
  return records
}

function write(scope, records) {
  localStorage.setItem(key(scope), JSON.stringify(records))
}

// Used by the sample workspace (shared/dev/sampleWorkspace.js).
export function replaceMockInterviews(scope, records) {
  write(scope, records)
}

function findIndex(records, id) {
  const index = records.findIndex(record => String(record.id) === String(id))
  if (index < 0) {
    throw new ApiError(404, 'NOT_FOUND', { message: 'Interview not found.' })
  }
  return index
}

export async function listInterviews(scope, filters) {
  if (INTERVIEW_API_ENABLED) return fetchInterviewList(scope, filters)
  return read(scope)
}

export async function getInterview(scope, id) {
  if (INTERVIEW_API_ENABLED) return fetchInterview(scope, id)
  const records = read(scope)
  return records[findIndex(records, id)]
}

export async function getInterviewServerSummary(scope) {
  if (INTERVIEW_API_ENABLED) return fetchInterviewSummary(scope)
  throw new ApiError(503, 'INTERVIEW_API_UNAVAILABLE')
}

function validateDraft(draft, applications, records, id) {
  // Accept old mock callers that omit the new field without losing an existing preference.
  const existing = records.find(record => String(record.id) === String(id))
  const reminderMinutes = draft.reminderMinutes === undefined
    ? (id === null ? DEFAULT_INTERVIEW_REMINDER : existing?.reminderMinutes ?? NO_INTERVIEW_REMINDER)
    : draft.reminderMinutes
  const values = getInterviewFormValues({ ...draft, reminderMinutes })
  const errors = validateInterview(values, {
    applications,
    interviews: records,
    mode: id === null ? 'create' : 'edit',
    editingId: id,
  })

  if (Object.keys(errors).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', {
      message: 'Some fields are invalid.',
      errors: Object.entries(errors).map(([field, message]) => ({ field, message })),
    })
  }

  return values
}

// The mock rechecks the latest application/interview lists before a write.
// No await occurs between reading the current interviews and writing them.
export async function saveInterview(scope, draft, id = null, original) {
  if (INTERVIEW_API_ENABLED) return persistInterview(scope, draft, id, original)
  key(scope)
  const applications = await listApplications()
  const records = read(scope)
  const isEdit = id !== null
  const index = isEdit ? findIndex(records, id) : -1
  const values = validateDraft(draft, applications, records, id)

  const now = new Date().toISOString()
  const record = {
    ...toInterviewDraft(values, applications),
    id: isEdit ? records[index].id : crypto.randomUUID(),
    createdAt: isEdit ? records[index].createdAt : now,
    updatedAt: now,
  }

  if (isEdit) records[index] = record
  else records.push(record)

  write(scope, records)
  return record
}

// Drag/drop changes only the schedule of the latest stored record. Do not
// overwrite notes/status/etc. with a snapshot captured at drag start.
export async function rescheduleInterview(scope, id, interviewDate, interviewTime) {
  if (INTERVIEW_API_ENABLED) return moveInterview(scope, id, interviewDate, interviewTime)
  key(scope)
  const applications = await listApplications()
  const records = read(scope)
  const index = findIndex(records, id)
  const record = records[index]
  const draft = { ...record, interviewDate, interviewTime }
  validateDraft(draft, applications, records, id)

  if (record.interviewDate === interviewDate && record.interviewTime === interviewTime) return record

  const saved = { ...draft, updatedAt: new Date().toISOString() }
  records[index] = saved
  write(scope, records)
  return saved
}

export async function deleteInterview(scope, id) {
  if (INTERVIEW_API_ENABLED) return removeInterview(scope, id)
  const records = read(scope)
  const index = findIndex(records, id)
  records.splice(index, 1)
  write(scope, records)
}
