import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../../auth/context/AuthContext'
import { listApplications } from '../../applications/services/applicationService'
import InterviewManagementPage from '../pages/InterviewManagementPage'
import { getInterviewScope, listInterviews, rescheduleInterview, saveInterview } from '../services/interviewService'
import { calendarDropMinutes } from '../utils/interviewCalendar'

vi.mock('../../applications/services/applicationService', () => ({ listApplications: vi.fn() }))

const USER = { id: 1, username: 'tester' }
const SCOPE = getInterviewScope(USER)
const APP = { id: 1, companyName: 'Acme', jobTitle: 'Developer' }
const APP2 = { id: 2, companyName: 'Nova', jobTitle: 'QA' }
const DRAFT = {
  applicationId: 1, round: 'Technical interview', type: 'ONLINE',
  interviewDate: '2099-12-17', interviewTime: '14:30', timeFormat: '12h',
  durationMinutes: 60, color: 'purple', meetingLink: 'https://meet.google.com/example',
  skills: ['React'], notes: 'Notes', lessons: 'Lessons', status: 'SCHEDULED',
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-12-16T10:00:00+07:00'))
  listApplications.mockReset()
  listApplications.mockResolvedValue([APP, APP2])
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('CDK-84 AC-RINT-01 service validation', () => {
  it('changes only the latest stored schedule, preserves metadata and identity', async () => {
    const original = await saveInterview(SCOPE, DRAFT)
    const updated = await saveInterview(SCOPE, { ...DRAFT, notes: 'New notes from another edit', color: 'teal', reminderMinutes: 2880 }, original.id)
    const saved = await rescheduleInterview(SCOPE, original.id, '2099-12-18', '16:00')
    expect(saved).toEqual({ ...updated, interviewDate: '2099-12-18', interviewTime: '16:00', updatedAt: expect.any(String) })
    expect(await listInterviews(SCOPE)).toEqual([saved])
  })

  it('ignores a no-op without writing to storage', async () => {
    const original = await saveInterview(SCOPE, DRAFT)
    const storage = localStorage
    const write = vi.fn(storage.setItem.bind(storage))
    vi.stubGlobal('localStorage', { getItem: storage.getItem.bind(storage), setItem: write })
    expect(await rescheduleInterview(SCOPE, original.id, original.interviewDate, original.interviewTime)).toEqual(original)
    expect(write).not.toHaveBeenCalled()
  })

  it('prevents overlap with another application, even when the other record is filtered out', async () => {
    const first = await saveInterview(SCOPE, DRAFT)
    const other = await saveInterview(SCOPE, { ...DRAFT, applicationId: 2, round: 'Other round', interviewTime: '16:00' })
    await expect(rescheduleInterview(SCOPE, first.id, DRAFT.interviewDate, '15:30')).rejects.toMatchObject({
      status: 400, code: 'VALIDATION_ERROR',
      fields: { interviewTime: expect.stringContaining('overlaps with “Other round”') },
    })
    expect(await listInterviews(SCOPE)).toEqual([first, other])
  })

  it('allows adjacent events, excludes itself, and ignores cancelled conflicting records', async () => {
    const first = await saveInterview(SCOPE, DRAFT)
    const cancelled = await saveInterview(SCOPE, { ...DRAFT, round: 'Cancelled', interviewTime: '16:00', status: 'CANCELLED' })
    const next = await saveInterview(SCOPE, { ...DRAFT, round: 'Next', interviewTime: '17:00' })
    const saved = await rescheduleInterview(SCOPE, first.id, DRAFT.interviewDate, '16:00')
    expect(saved.interviewTime).toBe('16:00')
    expect(await listInterviews(SCOPE)).toEqual([saved, cancelled, next])
  })

  it.each([
    ['past', '2099-12-15', '14:00', 'interviewTime'],
    ['current instant', '2099-12-16', '10:00', 'interviewTime'],
    ['end at midnight', '2099-12-18', '23:00', 'durationMinutes'],
    ['invalid date', '2099-02-30', '11:00', 'interviewDate'],
    ['invalid time', '2099-12-18', '24:00', 'interviewTime'],
  ])('rejects %s and keeps original record', async (_label, date, time, field) => {
    const original = await saveInterview(SCOPE, DRAFT)
    await expect(rescheduleInterview(SCOPE, original.id, date, time)).rejects.toMatchObject({
      status: 400, fields: { [field]: expect.any(String) },
    })
    expect(await listInterviews(SCOPE)).toEqual([original])
  })

  it('does not change another user or create a missing record', async () => {
    const original = await saveInterview(SCOPE, DRAFT)
    const otherScope = getInterviewScope({ id: 2, username: 'other' })
    await expect(rescheduleInterview(otherScope, original.id, '2099-12-18', '16:00')).rejects.toMatchObject({ status: 404 })
    expect(await listInterviews(otherScope)).toEqual([])
    expect(await listInterviews(SCOPE)).toEqual([original])
  })

  it('does not persist on storage failure', async () => {
    const original = await saveInterview(SCOPE, DRAFT)
    const storage = localStorage
    const write = vi.fn(() => { throw new Error('Storage unavailable') })
    vi.stubGlobal('localStorage', { getItem: storage.getItem.bind(storage), setItem: write })
    await expect(rescheduleInterview(SCOPE, original.id, '2099-12-18', '16:00')).rejects.toThrow('Storage unavailable')
    expect(write).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
    expect(await listInterviews(SCOPE)).toEqual([original])
  })

  it('does not use mock storage in real backend mode', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    vi.resetModules()
    const real = await import('../services/interviewService')
    await expect(real.rescheduleInterview(SCOPE, 'missing', '2099-12-18', '16:00')).rejects.toMatchObject({
      status: 503, code: 'INTERVIEW_API_UNAVAILABLE',
    })
  })
})

describe('calendar drop position', () => {
  it.each([[0, 0], [35.99, 0], [36, 30], [540, 450], [1727.99, 1410]])('maps offset %s to minutes %s', (offset, expected) => {
    expect(calendarDropMinutes(offset, 1728)).toBe(expected)
  })
  it.each([[-1, 1728], [1728, 1728], [0, 0], [NaN, 1728]])('rejects invalid coordinate %s, %s', (offset, height) => {
    expect(calendarDropMinutes(offset, height)).toBeNull()
  })
})

function renderPage() {
  const showToast = vi.fn()
  const result = render(
    <AuthContext.Provider value={{ user: USER }}>
      <MemoryRouter initialEntries={['/interviews']}>
        <Routes>
          <Route element={<Outlet context={{ showToast }} />}>
            <Route path="/interviews" element={<InterviewManagementPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return { ...result, showToast }
}
const calendar = () => within(screen.getByRole('region', { name: 'Calendar' }))
const source = () => calendar().getByRole('button', { name: /^Edit Technical interview/ })
const transfer = () => ({ effectAllowed: '', dropEffect: '', setData: vi.fn() })
async function ready() { await screen.findByRole('heading', { name: 'Calendar' }) }

function dragStart() {
  const dataTransfer = transfer()
  fireEvent.dragStart(source(), { dataTransfer })
  return dataTransfer
}
function dropOn(container, date, time, dataTransfer, eventType = 'drop') {
  const layer = container.querySelector(`.interview-calendar-drop-layer[data-date="${date}"]`)
  expect(layer).not.toBeNull()
  vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue({ top: -300, height: 1728 })
  const [hour, minute] = time.split(':').map(Number)
  const event = createEvent[eventType](layer, { dataTransfer })
  Object.defineProperty(event, 'clientY', { value: -300 + (hour * 60 + minute) / 30 * 36 + 5 })
  fireEvent(layer, event)
}

describe('CDK-84 calendar drag and drop integration', () => {
  it('moves an event to another day, updates upcoming and retains the same ID', async () => {
    const original = await saveInterview(SCOPE, DRAFT)
    const { container, showToast } = renderPage()
    await ready()
    expect(source()).toHaveAttribute('draggable', 'true')
    const payload = dragStart()
    expect(payload.setData).toHaveBeenCalledWith('text/plain', original.id)
    dropOn(container, '2099-12-18', '16:00', payload, 'dragOver')
    const preview = container.querySelector('.interview-calendar-drop-preview')
    expect(preview).toHaveAttribute('data-conflict', 'false')
    expect(preview).toHaveStyle({ height: '72px' })
    expect(preview).toHaveTextContent('16:00')
    dropOn(container, '2099-12-18', '16:00', payload)
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Interview rescheduled.'))
    expect(source()).toHaveAccessibleName(/2099-12-18 4:00 PM/)
    expect(await listInterviews(SCOPE)).toEqual([expect.objectContaining({
      id: original.id, interviewDate: '2099-12-18', interviewTime: '16:00', timeFormat: '12h',
    })])
    expect(within(screen.getByRole('region', { name: 'Upcoming interviews' })).getByText(/2099-12-18 · 4:00 PM/)).toBeInTheDocument()
    expect(container.querySelector('.interview-calendar-drop-layer')).toBeNull()
    fireEvent.click(source())
    expect(within(screen.getByRole('dialog', { name: 'Edit interview' })).getByLabelText(/^Interview time/)).toHaveValue('4:00 PM')
  })

  it('supports Day view and reports a drop back to the same start slot without writing', async () => {
    const original = await saveInterview(SCOPE, { ...DRAFT, interviewDate: '2099-12-16' })
    const { container, showToast } = renderPage()
    await ready()
    fireEvent.change(calendar().getByRole('combobox', { name: 'Calendar view' }), { target: { value: 'day' } })
    dropOn(container, '2099-12-16', '14:30', dragStart())
    expect(showToast).toHaveBeenCalledWith('No changes to save.')
    expect(await listInterviews(SCOPE)).toEqual([original])
    dropOn(container, '2099-12-16', '17:00', dragStart())
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Interview rescheduled.'))
    expect(showToast).toHaveBeenCalledTimes(2)
    expect(source()).toHaveAccessibleName(/2099-12-16 5:00 PM/)
    expect(calendar().getByRole('combobox', { name: 'Calendar view' })).toHaveValue('day')
  })

  it('rejects a filtered conflict and preserves the calendar and storage', async () => {
    const first = await saveInterview(SCOPE, DRAFT)
    const other = await saveInterview(SCOPE, { ...DRAFT, applicationId: 2, round: 'Hidden conflict', interviewDate: '2099-12-18', interviewTime: '16:00' })
    const { container, showToast } = renderPage()
    await ready()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search interviews' }), { target: { value: 'Technical' } })
    expect(calendar().queryByRole('button', { name: /Edit Hidden conflict/ })).not.toBeInTheDocument()
    listApplications.mockClear()
    const payload = dragStart()
    // 15:30 itself is unoccupied, but the 60-minute event overlaps 16:00.
    dropOn(container, '2099-12-18', '15:30', payload, 'dragOver')
    const preview = container.querySelector('.interview-calendar-drop-preview')
    expect(preview).toHaveAttribute('data-conflict', 'true')
    expect(preview).toHaveTextContent('15:30 · Conflict')
    expect(preview).toHaveStyle({ height: '72px' })
    dropOn(container, '2099-12-18', '15:30', payload)
    expect(await screen.findByRole('alert')).toHaveTextContent('overlaps with “Hidden conflict”')
    expect(screen.getByRole('alert')).toHaveTextContent('Your interview was not moved.')
    expect(source()).toHaveAccessibleName(/2099-12-17 2:30 PM/)
    expect(await listInterviews(SCOPE)).toEqual([first, other])
    expect(listApplications).not.toHaveBeenCalled()
    expect(showToast).not.toHaveBeenCalled()
    expect(container.querySelector('.interview-calendar-drop-layer')).toBeNull()

    // A second attempt at an exactly adjacent time succeeds, no nearest-slot rewrite.
    const nextPayload = dragStart()
    dropOn(container, '2099-12-18', '17:00', nextPayload, 'dragOver')
    expect(container.querySelector('.interview-calendar-drop-preview')).toHaveAttribute('data-conflict', 'false')
    dropOn(container, '2099-12-18', '17:00', nextPayload)
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Interview rescheduled.'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(source()).toHaveAccessibleName(/2099-12-18 5:00 PM/)
    expect(await listInterviews(SCOPE)).toEqual([
      expect.objectContaining({ id: first.id, interviewDate: '2099-12-18', interviewTime: '17:00' }), other,
    ])
  })

  it('blocks a past or midnight destination without moving the event', async () => {
    const original = await saveInterview(SCOPE, DRAFT)
    const { container, showToast } = renderPage()
    await ready()
    dropOn(container, '2099-12-16', '07:00', dragStart())
    expect(await screen.findByRole('alert')).toHaveTextContent('Interview time cannot be in the past')
    dropOn(container, '2099-12-18', '23:00', dragStart())
    expect(await screen.findByRole('alert')).toHaveTextContent('end on the next day')
    expect(await listInterviews(SCOPE)).toEqual([original])
    expect(showToast).not.toHaveBeenCalled()
  })

  it('cancels an interrupted drag without writing; month view retains edit fallback', async () => {
    const original = await saveInterview(SCOPE, DRAFT)
    const { container, showToast } = renderPage()
    await ready()
    dragStart()
    expect(container.querySelector('.interview-calendar-drop-layer')).not.toBeNull()
    fireEvent.dragEnd(source())
    expect(container.querySelector('.interview-calendar-drop-layer')).toBeNull()
    expect(await listInterviews(SCOPE)).toEqual([original])
    expect(showToast).not.toHaveBeenCalled()
    fireEvent.change(calendar().getByRole('combobox', { name: 'Calendar view' }), { target: { value: 'month' } })
    expect(source()).toHaveAttribute('draggable', 'false')
    fireEvent.click(source())
    expect(screen.getByRole('dialog', { name: 'Edit interview' })).toBeInTheDocument()
  })

  it('waits for persistence, blocks duplicate drag/actions, then reports failure without fake success', async () => {
    const original = await saveInterview(SCOPE, DRAFT)
    const { container, showToast } = renderPage()
    await ready()
    let rejectRequest
    listApplications.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRequest = reject }))
    dropOn(container, '2099-12-18', '16:00', dragStart())
    expect(screen.getByText('Rescheduling interview...')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add interview' })).toBeDisabled()
    expect(source()).toHaveAttribute('draggable', 'false')
    fireEvent.click(source())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.dragStart(source(), { dataTransfer: transfer() })
    expect(container.querySelector('.interview-calendar-drop-layer')).toBeNull()
    await act(async () => { rejectRequest(new Error('Network failure')) })
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not reschedule this interview')
    expect(showToast).not.toHaveBeenCalled()
    expect(await listInterviews(SCOPE)).toEqual([original])
    expect(source()).toHaveAttribute('draggable', 'true')
  })
})
