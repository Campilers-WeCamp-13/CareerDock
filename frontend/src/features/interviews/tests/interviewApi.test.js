import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, request } from '../../../shared/api/client'

vi.mock('../../../shared/api/client', async importOriginal => ({
  ...await importOriginal(), request: vi.fn(),
}))

const API = {
  id: 5, applicationId: 1, application: { id: 1, companyName: 'Acme', jobTitle: 'Developer' },
  round: 'HR interview', interviewType: 'ONSITE', interviewDate: '2099-12-19',
  startTime: '14:30', endTime: '15:30', durationMinutes: 60, reminderMinutes: 30,
  color: 'PURPLE', locationOrMeetingUrl: 'Office', skills: ['React'], notes: null,
  lessonsLearned: 'Practice', status: 'SCHEDULED', createdAt: '2026-12-18T00:00:00Z',
  updatedAt: '2026-12-18T00:00:00Z',
}
const DRAFT = {
  applicationId: 1, round: API.round, type: 'ON_SITE', interviewDate: API.interviewDate,
  interviewTime: API.startTime, timeFormat: '12h', durationMinutes: 60,
  reminderMinutes: 30, color: 'purple', meetingLink: 'Office', skills: ['React'],
  notes: '', lessons: 'Practice', status: 'SCHEDULED',
}
const BODY = {
  applicationId: 1, round: API.round, interviewType: 'ONSITE', interviewDate: API.interviewDate,
  startTime: API.startTime, durationMinutes: 60, reminderMinutes: 30,
  color: 'PURPLE', locationOrMeetingUrl: 'Office', skills: ['React'], notes: null,
  lessonsLearned: 'Practice', status: 'SCHEDULED',
}
const USER = { id: 1, username: 'testuser' }
let service, scope
beforeEach(async () => {
  vi.stubEnv('VITE_USE_MOCK', 'false')
  vi.stubEnv('VITE_INTERVIEW_API_READY', 'true')
  vi.resetModules()
  localStorage.clear()
  request.mockReset()
  service = await import('../services/interviewService')
  scope = service.getInterviewScope(USER)
})
afterEach(() => {
  vi.unstubAllEnvs()
  localStorage.clear()
  vi.resetModules()
})

describe('Sprint 2 draft contract — real interview adapter', () => {
  it('loads the unfiltered list and maps the wire model to the UI model', async () => {
    request.mockResolvedValueOnce({ items: [API] })
    expect(await service.listInterviews(scope)).toEqual([expect.objectContaining({
      ...DRAFT, id: 5, timeFormat: '24h',
    })])
    expect(request).toHaveBeenCalledExactlyOnceWith('GET', '/interviews')
    expect(localStorage.getItem('careerdock.mock.interviews.' + scope)).toBeNull()
  })

  it('supports upcoming and application filters; uses the authenticated client, not user ID', async () => {
    request.mockResolvedValueOnce({ items: [] })
    await service.listInterviews(scope, { upcoming: true, applicationId: 1, keyword: 'HR & tech', status: 'SCHEDULED' })
    const [method, path] = request.mock.calls[0]
    expect(method).toBe('GET')
    const [pathname, query] = path.split('?')
    expect(pathname).toBe('/interviews')
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({
      upcoming: 'true', applicationId: '1', keyword: 'HR & tech', status: 'SCHEDULED',
    })
  })

  it('posts only contract fields, preserves the selected format locally and rehydrates after reload', async () => {
    request.mockResolvedValueOnce(API).mockResolvedValueOnce({ items: [API] })
    expect(await service.saveInterview(scope, DRAFT)).toMatchObject({ ...DRAFT, id: 5 })
    expect(request).toHaveBeenNthCalledWith(1, 'POST', '/interviews', BODY)
    expect((await service.listInterviews(scope))[0].timeFormat).toBe('12h')
    request.mockResolvedValueOnce({ items: [API] })
    expect((await service.listInterviews(service.getInterviewScope({ id: 2, username: 'another' })))[0].timeFormat).toBe('24h')
    expect(localStorage.getItem('careerdock.mock.interviews.' + scope)).toBeNull()
  })

  it('sends only changed PATCH fields, without scheduling fields for notes-only updates', async () => {
    request.mockResolvedValueOnce(API).mockResolvedValueOnce({ ...API, notes: 'Updated' })
    const result = await service.saveInterview(scope, { ...DRAFT, notes: 'Updated' }, 5)
    expect(request).toHaveBeenNthCalledWith(1, 'GET', '/interviews/5')
    expect(request).toHaveBeenNthCalledWith(2, 'PATCH', '/interviews/5', { notes: 'Updated' })
    expect(result.notes).toBe('Updated')
  })

  it('changes display format without PATCH or sending unsupported timeFormat', async () => {
    request.mockResolvedValueOnce(API)
    expect(await service.saveInterview(scope, DRAFT, 5)).toMatchObject({ timeFormat: '12h' })
    expect(request).toHaveBeenCalledExactlyOnceWith('GET', '/interviews/5')
  })

  it('reschedules using only date and startTime; deletes using DELETE', async () => {
    request.mockResolvedValueOnce({ ...API, interviewDate: '2099-12-20', startTime: '15:00' })
      .mockResolvedValueOnce(null)
    expect(await service.rescheduleInterview(scope, 5, '2099-12-20', '15:00')).toMatchObject({
      interviewDate: '2099-12-20', interviewTime: '15:00',
    })
    expect(request).toHaveBeenNthCalledWith(1, 'PATCH', '/interviews/5', { interviewDate: '2099-12-20', startTime: '15:00' })
    await service.deleteInterview(scope, 5)
    expect(request).toHaveBeenNthCalledWith(2, 'DELETE', '/interviews/5')
  })

  it('maps wire error fields to form names, preserving code and status without fallback writes', async () => {
    request.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_ERROR', { errors: [
      { field: 'startTime', message: 'Overlapping interview.' },
      { field: 'locationOrMeetingUrl', message: 'URL is invalid.' },
      { field: 'interviewType', message: 'Invalid type.' },
      { field: 'lessonsLearned', message: 'Too long.' },
    ] }))
    await expect(service.saveInterview(scope, DRAFT)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR', status: 400, fields: {
        interviewTime: 'Overlapping interview.', meetingLink: 'URL is invalid.',
        type: 'Invalid type.', lessons: 'Too long.',
      },
    })
    expect(localStorage.getItem('careerdock.mock.interviews.' + scope)).toBeNull()
    expect(localStorage.getItem('careerdock.interviews.time-format.' + scope + '.5')).toBeNull()
  })

  it('does not silently treat an invalid list response as empty', async () => {
    request.mockResolvedValueOnce({})
    await expect(service.listInterviews(scope)).rejects.toThrow()
  })

  it('uses the contract summary and detail routes', async () => {
    const counts = { total: 1, upcoming: 1, completed: 0, applications: 1 }
    request.mockResolvedValueOnce(counts).mockResolvedValueOnce(API)
    expect(await service.getInterviewServerSummary(scope)).toEqual(counts)
    expect(await service.getInterview(scope, 5)).toMatchObject({ id: 5, round: API.round })
    expect(request.mock.calls).toEqual([['GET', '/interviews/summary'], ['GET', '/interviews/5']])
  })
})
