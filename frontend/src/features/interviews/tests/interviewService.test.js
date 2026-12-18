import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listApplications } from '../../applications/services/applicationService'
import {
  deleteInterview,
  getInterviewScope,
  listInterviews,
  saveInterview,
} from '../services/interviewService'
import { getInterviewSummary, getUpcomingInterviews } from '../utils/interviewRecords'

vi.mock('../../applications/services/applicationService', () => ({
  listApplications: vi.fn(),
}))

const APP = { id: 1, companyName: 'Acme', jobTitle: 'Developer' }
const APP2 = { id: 2, companyName: 'Nova', jobTitle: 'QA' }
const USER = { id: 1, username: 'first' }
const SCOPE = getInterviewScope(USER)
const DRAFT = {
  applicationId: 1, round: 'Technical interview', type: 'ONLINE',
  interviewDate: '2099-12-17', interviewTime: '14:30',
  timeFormat: '12h', durationMinutes: 60, color: 'purple',
  meetingLink: 'https://meet.google.com/example',
  skills: ['React'], notes: 'Review hooks', lessons: 'Prepare examples',
  status: 'SCHEDULED',
}

beforeEach(() => {
  localStorage.clear()
  listApplications.mockReset()
  listApplications.mockResolvedValue([APP, APP2])
})

afterEach(() => {
  vi.unstubAllEnvs()
  localStorage.clear()
})

describe('CDK-84 interview mock adapter', () => {
  it('starts empty and saves a canonical record that survives reading from storage', async () => {
    expect(await listInterviews(SCOPE)).toEqual([])
    const saved = await saveInterview(SCOPE, DRAFT)
    expect(saved).toMatchObject(DRAFT)
    expect(saved.id).toEqual(expect.any(String))
    expect(saved.createdAt).toEqual(expect.any(String))
    expect(saved.updatedAt).toBe(saved.createdAt)
    expect(await listInterviews(SCOPE)).toEqual([saved])
  })

  it('defaults to 15 minutes for Create, preserves a selected preference on Edit', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    expect(saved.reminderMinutes).toBe(15)
    const edited = await saveInterview(SCOPE, { ...DRAFT, reminderMinutes: 1440 }, saved.id)
    expect(edited.reminderMinutes).toBe(1440)
    expect((await saveInterview(SCOPE, DRAFT, saved.id)).reminderMinutes).toBe(1440)
    expect((await listInterviews(SCOPE))[0].reminderMinutes).toBe(1440)
  })

  it('persists No reminder and rejects unsupported values without changing the record', async () => {
    const saved = await saveInterview(SCOPE, { ...DRAFT, reminderMinutes: 0 })
    expect(saved.reminderMinutes).toBe(0)
    await expect(saveInterview(SCOPE, { ...DRAFT, reminderMinutes: 7 }, saved.id)).rejects.toMatchObject({
      status: 400, fields: { reminderMinutes: 'Select a valid reminder preference.' },
    })
    expect(await listInterviews(SCOPE)).toEqual([saved])
  })

  it('preserves opt-out semantics for a record created before Reminder existed', async () => {
    const legacy = { ...DRAFT, id: 'legacy', createdAt: '2026-12-17T00:00:00.000Z' }
    localStorage.setItem('careerdock.mock.interviews.' + SCOPE, JSON.stringify([legacy]))
    expect((await listInterviews(SCOPE))[0]).not.toHaveProperty('reminderMinutes')
    expect((await saveInterview(SCOPE, DRAFT, legacy.id)).reminderMinutes).toBe(0)
  })

  it('isolates interview records by mock user identity', async () => {
    await saveInterview(SCOPE, DRAFT)
    expect(await listInterviews(getInterviewScope({ id: 2, username: 'second' }))).toEqual([])
    expect(await listInterviews(getInterviewScope({ id: 1, username: 'other' }))).toEqual([])
    expect(await listInterviews(SCOPE)).toHaveLength(1)
  })

  it('edits without changing the record identity or creation timestamp', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    const edited = await saveInterview(SCOPE, {
      ...DRAFT, applicationId: 2, round: 'Final interview',
    }, saved.id)
    expect(edited).toMatchObject({
      id: saved.id, createdAt: saved.createdAt,
      applicationId: 2, round: 'Final interview',
    })
    expect(await listInterviews(SCOPE)).toEqual([edited])
  })

  it('saves notes on an unchanged past schedule but rejects a changed past time', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-12-17T16:00:00+07:00'))
    try {
      const edited = await saveInterview(SCOPE, { ...saved, notes: 'Interview completed notes' }, saved.id)
      expect(edited.notes).toBe('Interview completed notes')
      await expect(saveInterview(SCOPE, { ...edited, interviewTime: '15:00' }, saved.id))
        .rejects.toMatchObject({ fields: { interviewTime: expect.stringContaining('past') } })
      expect(await listInterviews(SCOPE)).toEqual([edited])
    } finally {
      clock.mockRestore()
    }
  })

  it('validates current, not stale, application data', async () => {
    listApplications.mockResolvedValueOnce([])
    await expect(saveInterview(SCOPE, DRAFT)).rejects.toMatchObject({
      status: 400,
      fields: { applicationId: 'Select an existing application for this interview.' },
    })
    expect(await listInterviews(SCOPE)).toEqual([])
  })

  it('rechecks overlap against persisted interviews from other applications', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    await expect(saveInterview(SCOPE, { ...DRAFT, applicationId: 2 })).rejects.toMatchObject({
      status: 400,
      fields: { interviewTime: 'This time overlaps with “Technical interview” at 2:30 PM. Choose another time.' },
    })
    expect(await listInterviews(SCOPE)).toEqual([saved])
  })

  it('does not modify the original record when editing to an overlapping time', async () => {
    const first = await saveInterview(SCOPE, DRAFT)
    const second = await saveInterview(SCOPE, { ...DRAFT, interviewTime: '16:00' })
    await expect(saveInterview(SCOPE, { ...DRAFT, interviewTime: '15:00' }, second.id))
      .rejects.toMatchObject({ status: 400 })
    expect(await listInterviews(SCOPE)).toEqual([first, second])
  })

  it('deletes only the requested interview including its preparation data', async () => {
    const first = await saveInterview(SCOPE, DRAFT)
    const second = await saveInterview(SCOPE, { ...DRAFT, interviewTime: '16:00' })
    localStorage.setItem('careerdock.mock.applications', 'application storage untouched')
    await deleteInterview(SCOPE, first.id)
    expect(await listInterviews(SCOPE)).toEqual([second])
    expect(localStorage.getItem('careerdock.mock.applications')).toBe('application storage untouched')
  })

  it('handles a missing edit or delete without removing another interview', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    await expect(deleteInterview(SCOPE, 'missing')).rejects.toMatchObject({ status: 404 })
    await expect(saveInterview(SCOPE, DRAFT, 'missing')).rejects.toMatchObject({ status: 404 })
    expect(await listInterviews(SCOPE)).toEqual([saved])
  })

  it('does not overwrite corrupt local storage', async () => {
    const key = 'careerdock.mock.interviews.' + SCOPE
    localStorage.setItem(key, '{')
    await expect(listInterviews(SCOPE)).rejects.toBeInstanceOf(SyntaxError)
    await expect(saveInterview(SCOPE, DRAFT)).rejects.toBeInstanceOf(SyntaxError)
    expect(localStorage.getItem(key)).toBe('{')
  })

  it('blocks mock reads and writes in real API mode', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    vi.resetModules()
    const service = await import('../services/interviewService')
    expect(service.INTERVIEW_MOCK_MODE).toBe(false)
    await expect(service.listInterviews(SCOPE)).rejects.toMatchObject({ code: 'INTERVIEW_API_UNAVAILABLE' })
    await expect(service.saveInterview(SCOPE, DRAFT)).rejects.toMatchObject({ code: 'INTERVIEW_API_UNAVAILABLE' })
    await expect(service.deleteInterview(SCOPE, 'missing')).rejects.toMatchObject({ code: 'INTERVIEW_API_UNAVAILABLE' })
    vi.resetModules()
  })
})

describe('CDK-84 interview derived data', () => {
  it('counts distinct applications and only upcoming Scheduled records in GMT+7', () => {
    const records = [
      { ...DRAFT, id: 1, interviewDate: '2026-12-17', interviewTime: '13:59' },
      { ...DRAFT, id: 2, interviewDate: '2026-12-17', interviewTime: '14:00' },
      { ...DRAFT, id: 3, interviewDate: '2026-12-18', status: 'CANCELLED' },
      { ...DRAFT, id: 4, interviewDate: '2026-12-17', applicationId: '2', status: 'COMPLETED' },
      { ...DRAFT, id: 5, interviewDate: '2026-12-18', applicationId: 2 },
    ]
    const now = Date.UTC(2026, 11, 17, 7, 0)
    expect(getUpcomingInterviews(records, now).map(record => record.id)).toEqual([2, 5])
    expect(getInterviewSummary(records, now)).toEqual({ total: 5, upcoming: 2, completed: 1, applications: 2 })
  })
})
