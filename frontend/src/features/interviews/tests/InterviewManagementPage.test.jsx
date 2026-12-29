import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'

import { AuthContext } from '../../auth/context/AuthContext'
import { listApplications } from '../../applications/services/applicationService'
import InterviewManagementPage from '../pages/InterviewManagementPage'
import { getInterviewScope, listInterviews, saveInterview } from '../services/interviewService'

vi.mock('../../applications/services/applicationService', () => ({
  listApplications: vi.fn(),
}))

const USER = { id: 1, username: 'tester' }
const SCOPE = getInterviewScope(USER)
const APPLICATIONS = [
  { id: 1, companyName: 'Acme', jobTitle: 'Developer' },
  { id: 2, companyName: 'Nova', jobTitle: 'QA' },
]
const DRAFT = {
  applicationId: 1, round: 'Technical interview', type: 'ONLINE',
  interviewDate: '2099-12-17', interviewTime: '14:30',
  timeFormat: '24h', durationMinutes: 60, color: 'blue',
  meetingLink: 'https://meet.google.com/example',
  skills: [], notes: '', lessons: '', status: 'SCHEDULED',
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-12-16T10:00:00+07:00'))
  listApplications.mockReset()
  listApplications.mockResolvedValue(APPLICATIONS)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function renderPage(user = USER) {
  const showToast = vi.fn()
  const tree = currentUser => (
    <AuthContext.Provider value={{ user: currentUser }}>
      <MemoryRouter initialEntries={['/interviews']}>
        <Routes>
          <Route element={<Outlet context={{ showToast }} />}>
            <Route path="/interviews" element={<InterviewManagementPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  )
  const result = render(tree(user))
  return { ...result, showToast, changeUser: newUser => result.rerender(tree(newUser)) }
}

async function ready() {
  await screen.findByRole('heading', { name: 'Calendar' })
}

const calendar = () => within(screen.getByRole('region', { name: 'Calendar' }))
const expectNoEvents = () => expect(calendar().queryAllByRole('button', { name: /^Edit / })).toHaveLength(0)
const upcoming = () => within(screen.getByRole('region', { name: 'Upcoming interviews' }))
const matching = () => within(screen.getByRole('region', { name: 'Matching interviews' }))
const change = (element, value) => fireEvent.change(element, { target: { value } })

function fillForm() {
  const form = within(screen.getByRole('dialog', { name: 'Add interview' }))
  change(form.getByRole('combobox', { name: /^Application/ }), '1')
  change(form.getByRole('textbox', { name: /^Interview round/ }), DRAFT.round)
  change(form.getByRole('combobox', { name: /^Interview type/ }), 'ONLINE')
  change(form.getByLabelText(/^Interview date/), DRAFT.interviewDate)
  change(form.getByRole('textbox', { name: /^Interview time/ }), DRAFT.interviewTime)
  change(form.getByRole('combobox', { name: /^Duration/ }), '60')
  change(form.getByRole('textbox', { name: /^Meeting Link/ }), DRAFT.meetingLink)
  fireEvent.click(form.getByRole('button', { name: 'Save interview' }))
}

function summaryValue(name) {
  return within(screen.getByRole('article', { name })).getByRole('heading').textContent
}

describe('CDK-84 Interview Management CRUD (mock)', () => {
  it('shows the header immediately, loads and displays an empty interview list', async () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Interview schedule' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add interview' })).toBeDisabled()
    await ready()
    expect(upcoming().getByText('No upcoming interviews')).toBeInTheDocument()
    expect(summaryValue('Total interviews')).toBe('0')
    expect(screen.getByRole('button', { name: 'Add interview' })).toBeEnabled()
  })

  it('places shared filters before the full-width calendar and the upcoming list after it', async () => {
    renderPage()
    await ready()
    const filters = screen.getByRole('region', { name: 'Search and filter interviews' })
    const calendarRegion = screen.getByRole('region', { name: 'Calendar' })
    const upcomingRegion = screen.getByRole('region', { name: 'Upcoming interviews' })

    expect(filters.nextElementSibling).toBe(calendarRegion)
    expect(calendarRegion.nextElementSibling).toBe(upcomingRegion)
    expect(screen.getAllByRole('searchbox', { name: 'Search interviews' })).toHaveLength(1)
  })

  it('prevents opening Create when the user has no applications', async () => {
    listApplications.mockResolvedValue([])
    renderPage()
    await ready()
    expect(screen.getByRole('button', { name: 'Add interview' })).toBeDisabled()
    expect(screen.getByText('Add an application before scheduling an interview.')).toBeInTheDocument()
  })

  it('retries if loading fails', async () => {
    listApplications.mockRejectedValueOnce(new Error('Network error'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load your interviews.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await ready()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('creates, saves, updates summaries and reloads the record from storage', async () => {
    const { unmount, showToast } = renderPage()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Add interview' }))
    fillForm()
    await calendar().findByText('Technical interview')
    expect(summaryValue('Total interviews')).toBe('1')
    expect(summaryValue('Upcoming')).toBe('1')
    expect(summaryValue('Applications')).toBe('1')
    expect(showToast).toHaveBeenCalledWith('Interview created.')
    expect(await listInterviews(SCOPE)).toHaveLength(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    unmount()
    renderPage()
    await ready()
    expect(calendar().getByText('Technical interview')).toBeInTheDocument()
  })

  it('reports unchanged edits from the calendar without writing or updating the record', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    const { showToast } = renderPage()
    await ready()
    const write = vi.spyOn(localStorage, 'setItem')
    fireEvent.click(calendar().getByRole('button', { name: /^Edit Technical interview/ }))
    const dialog = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    fireEvent.click(dialog.getByRole('button', { name: 'Save interview' }))
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('No changes to save.'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(showToast).not.toHaveBeenCalledWith('Interview updated.')
    expect(write.mock.calls.some(([key]) => key.startsWith('careerdock.mock.interviews.'))).toBe(false)
    expect(await listInterviews(SCOPE)).toEqual([saved])
  })

  it('persists a reminder-only edit from the calendar', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    const { showToast } = renderPage()
    await ready()
    fireEvent.click(calendar().getByRole('button', { name: /^Edit Technical interview/ }))
    const dialog = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    change(dialog.getByRole('combobox', { name: /^Reminder/ }), '5')
    fireEvent.click(dialog.getByRole('button', { name: 'Save interview' }))
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Interview updated.'))
    expect(await listInterviews(SCOPE)).toMatchObject([{ id: saved.id, reminderMinutes: 5 }])
  })

  it('edits without duplicating the record and updates completed count', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    const { showToast } = renderPage()
    await ready()
    fireEvent.click(calendar().getByRole('button', { name: /^Edit Technical interview/ }))
    const dialog = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    change(dialog.getByRole('textbox', { name: /^Interview round/ }), 'Final interview')
    change(dialog.getByRole('combobox', { name: /^Interview status/ }), 'COMPLETED')
    fireEvent.click(dialog.getByRole('button', { name: 'Save interview' }))
    await calendar().findByText('Final interview')
    expect(summaryValue('Total interviews')).toBe('1')
    expect(summaryValue('Completed')).toBe('1')
    expect(summaryValue('Upcoming')).toBe('0')
    expect(showToast).toHaveBeenCalledWith('Interview updated.')
    const records = await listInterviews(SCOPE)
    expect(records).toHaveLength(1)
    expect(records[0].id).toBe(saved.id)
    expect(records[0].createdAt).toBe(saved.createdAt)
  })

  it('cancels the deletion without touching the record', async () => {
    await saveInterview(SCOPE, DRAFT)
    const { showToast } = renderPage()
    await ready()
    fireEvent.click(upcoming().getByRole('button', { name: 'Delete Technical interview' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Delete interview?' }))
    expect(dialog.getByText('Technical interview — Acme — Developer')).toBeInTheDocument()
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toHaveLength(1)
    expect(showToast).not.toHaveBeenCalled()
  })

  it('deletes after confirmation and updates all summary counts', async () => {
    await saveInterview(SCOPE, DRAFT)
    const { showToast } = renderPage()
    await ready()
    fireEvent.click(upcoming().getByRole('button', { name: 'Delete Technical interview' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete interview?' })).getByRole('button', { name: 'Delete interview' }))
    await upcoming().findByText('No upcoming interviews')
    expectNoEvents()
    expect(summaryValue('Total interviews')).toBe('0')
    expect(summaryValue('Upcoming')).toBe('0')
    expect(summaryValue('Applications')).toBe('0')
    expect(showToast).toHaveBeenCalledWith('Interview deleted.')
    expect(await listInterviews(SCOPE)).toEqual([])
  })

  it('opens Delete from Edit and preserves the unsaved draft on cancellation', async () => {
    await saveInterview(SCOPE, DRAFT)
    renderPage()
    await ready()
    fireEvent.click(calendar().getByRole('button', { name: /^Edit Technical interview/ }))
    const dialog = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    const round = dialog.getByRole('textbox', { name: /^Interview round/ })
    change(round, 'Unsaved round')
    fireEvent.click(dialog.getByRole('button', { name: 'Delete interview' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete interview?' })).getByRole('button', { name: 'Cancel' }))
    expect(round).toHaveValue('Unsaved round')
    expect((await listInterviews(SCOPE))[0].round).toBe(DRAFT.round)

    fireEvent.click(dialog.getByRole('button', { name: 'Delete interview' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete interview?' })).getByRole('button', { name: 'Delete interview' }))
    await upcoming().findByText('No upcoming interviews')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('reports a missing interview on delete and does not remove another record', async () => {
    const first = await saveInterview(SCOPE, DRAFT)
    await saveInterview(SCOPE, { ...DRAFT, round: 'Another interview', interviewTime: '16:00' })
    renderPage()
    await ready()
    const key = 'careerdock.mock.interviews.' + SCOPE
    const others = (await listInterviews(SCOPE)).filter(record => record.id !== first.id)
    localStorage.setItem(key, JSON.stringify(others))
    fireEvent.click(upcoming().getByRole('button', { name: 'Delete Technical interview' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete interview?' })).getByRole('button', { name: 'Delete interview' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This interview no longer exists.')
    expect(await listInterviews(SCOPE)).toEqual(others)
  })

  it('does not reuse another mock user’s list or unsaved draft', async () => {
    await saveInterview(SCOPE, DRAFT)
    const { changeUser } = renderPage()
    await ready()
    fireEvent.click(calendar().getByRole('button', { name: /^Edit Technical interview/ }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await act(async () => {
      changeUser({ id: 2, username: 'other' })
    })
    await upcoming().findByText('No upcoming interviews')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('Technical interview')).not.toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toHaveLength(1)
  })
})

describe('CDK-84 Upcoming and shared filters', () => {
  it('shows the PRD empty state when an application is in Interview stage but no interview exists', async () => {
    listApplications.mockResolvedValue([{ ...APPLICATIONS[0], status: 'INTERVIEW' }])
    renderPage()
    await ready()
    expect(upcoming().getByText('No upcoming interviews')).toBeInTheDocument()
    expect(upcoming().getByText('Add an interview to see it here.')).toBeInTheDocument()
    expect(summaryValue('Total interviews')).toBe('0')
    expect(summaryValue('Applications')).toBe('0')
    expect(await listInterviews(SCOPE)).toEqual([])
  })

  it('displays upcoming records in chronological order with details and excludes completed records', async () => {
    await saveInterview(SCOPE, { ...DRAFT, round: 'Later round', interviewTime: '16:00' })
    await saveInterview(SCOPE, { ...DRAFT, round: 'Finished round', status: 'COMPLETED', interviewTime: '10:00' })
    await saveInterview(SCOPE, DRAFT)
    renderPage()
    await ready()
    const items = upcoming().getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Technical interview')
    expect(items[0]).toHaveTextContent('Acme — Developer')
    expect(items[0]).toHaveTextContent('2099-12-17 · 14:30')
    expect(items[0]).toHaveTextContent('60 min')
    expect(items[1]).toHaveTextContent('Later round')
    expect(upcoming().queryByText('Finished round')).not.toBeInTheDocument()
    expect(upcoming().getByText('2 interviews')).toBeInTheDocument()
    expect(summaryValue('Total interviews')).toBe('3')
  })

  it('shares keyword and status filters with the calendar while summary remains global', async () => {
    await saveInterview(SCOPE, { ...DRAFT, skills: ['React'] })
    await saveInterview(SCOPE, { ...DRAFT, applicationId: 2, round: 'QA round', interviewTime: '16:00', status: 'COMPLETED' })
    renderPage()
    await ready()

    const search = screen.getByRole('searchbox', { name: 'Search interviews' })
    const status = screen.getByRole('combobox', { name: 'Interview status' })
    change(search, '  rEaCt ')
    expect(matching().getByText('Technical interview')).toBeInTheDocument()
    expect(calendar().getByText('Technical interview')).toBeInTheDocument()
    expect(calendar().queryByText('QA round')).not.toBeInTheDocument()
    expect(summaryValue('Total interviews')).toBe('2')

    change(status, 'COMPLETED')
    expect(matching().getByText('No matching interviews')).toBeInTheDocument()
    expectNoEvents()

    change(search, 'Nova')
    expect(calendar().getByText('QA round')).toBeInTheDocument()
    expect(matching().getByText('QA round')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(search).toHaveValue('')
    expect(status).toHaveValue('ALL')
    expect(upcoming().getByText('Technical interview')).toBeInTheDocument()
    expect(calendar().getByText('QA round')).toBeInTheDocument()
  })

  it('filters calendar and list by date, validates custom dates and clears filter chips independently', async () => {
    await saveInterview(SCOPE, DRAFT)
    await saveInterview(SCOPE, { ...DRAFT, round: 'Other interview', interviewDate: '2099-12-18' })
    renderPage()
    await ready()

    const range = screen.getByRole('combobox', { name: 'Date range' })
    change(range, 'TODAY')
    expect(matching().getByText('No matching interviews')).toBeInTheDocument()
    expectNoEvents()
    expect(within(screen.getByRole('region', { name: 'Search and filter interviews' })).getByRole('status')).toHaveTextContent('Showing 0 of 2 interviews')

    fireEvent.click(matching().getByRole('button', { name: 'Reset filters' }))
    expect(range).toHaveValue('ALL')
    expect(upcoming().getByText(DRAFT.round)).toBeInTheDocument()
    expect(calendar().getByText(DRAFT.round)).toBeInTheDocument()
    expect(summaryValue('Total interviews')).toBe('2')
    expect(screen.queryByRole('button', { name: 'Reset filters' })).not.toBeInTheDocument()

    change(range, 'CUSTOM')
    const from = screen.getByLabelText('From date')
    const to = screen.getByLabelText('To date')
    change(from, '2099-12-18')
    change(to, '2099-12-17')
    expect(screen.getByText('From date must be on or before To date.')).toBeInTheDocument()
    expect(from).toHaveAttribute('aria-invalid', 'true')
    expectNoEvents()

    change(from, '2099-12-17')
    expect(from).toHaveAttribute('aria-invalid', 'false')
    expect(matching().getByText(DRAFT.round)).toBeInTheDocument()
    expect(calendar().getByText(DRAFT.round)).toBeInTheDocument()
    expect(matching().queryByText('Other interview')).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Search and filter interviews' })).getByRole('status')).toHaveTextContent('Showing 1 of 2 interviews')

    change(screen.getByRole('searchbox', { name: 'Search interviews' }), 'Other')
    expect(matching().getByText('No matching interviews')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Remove Date:/ }))
    expect(range).toHaveValue('ALL')
    expect(matching().getByText('Other interview')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(upcoming().getByText(DRAFT.round)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset filters' })).not.toBeInTheDocument()
    expect(summaryValue('Total interviews')).toBe('2')
  })

  it('combines interview type and application filters, shows cancelled records and resets all filters', async () => {
    await saveInterview(SCOPE, DRAFT)
    await saveInterview(SCOPE, { ...DRAFT, applicationId: 2, type: 'PHONE', round: 'Phone screen', interviewTime: '16:00', status: 'CANCELLED' })
    renderPage()
    await ready()

    const type = screen.getByRole('combobox', { name: 'Interview format' })
    const application = screen.getByRole('combobox', { name: 'Application' })
    const status = screen.getByRole('combobox', { name: 'Interview status' })
    expect(upcoming().getByText(DRAFT.round)).toBeInTheDocument()
    expect(upcoming().queryByText('Phone screen')).not.toBeInTheDocument()

    change(type, 'PHONE')
    expect(matching().getByText('Phone screen')).toBeInTheDocument()
    expect(matching().getByText('Cancelled · Phone')).toBeInTheDocument()
    expect(calendar().getByText('Phone screen')).toBeInTheDocument()
    expect(calendar().queryByText(DRAFT.round)).not.toBeInTheDocument()
    expect(summaryValue('Total interviews')).toBe('2')
    expect(calendar().getByRole('button', { name: 'Add interview on 2099-12-17 at 14:30' })).toBeDisabled()

    change(application, '1')
    expect(matching().getByText('No matching interviews')).toBeInTheDocument()
    expectNoEvents()
    change(application, '2')
    change(status, 'CANCELLED')
    expect(matching().getByText('Phone screen')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(type).toHaveValue('ALL')
    expect(application).toHaveValue('ALL')
    expect(status).toHaveValue('ALL')
    expect(upcoming().getByText(DRAFT.round)).toBeInTheDocument()
    expect(upcoming().queryByText('Phone screen')).not.toBeInTheDocument()
  })

  it('updates upcoming counts when a scheduled start passes while the page stays open', async () => {
    vi.restoreAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2099-12-17T14:29:50+07:00'))
    await saveInterview(SCOPE, DRAFT)
    await act(async () => { renderPage() })
    expect(upcoming().getByText('Technical interview')).toBeInTheDocument()
    expect(summaryValue('Upcoming')).toBe('1')
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(upcoming().getByText('No upcoming interviews')).toBeInTheDocument()
    expect(calendar().getByText('Technical interview')).toBeInTheDocument()
    expect(summaryValue('Upcoming')).toBe('0')
  })

  it('opens edit with prefilled values from the upcoming card and updates calendar and upcoming', async () => {
    await saveInterview(SCOPE, DRAFT)
    renderPage()
    await ready()
    fireEvent.click(upcoming().getByRole('button', { name: /^Edit Technical interview/ }))
    const dialog = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    expect(dialog.getByRole('textbox', { name: /^Interview round/ })).toHaveValue(DRAFT.round)
    change(dialog.getByRole('textbox', { name: /^Interview round/ }), 'HR round')
    fireEvent.click(dialog.getByRole('button', { name: 'Save interview' }))
    expect(await upcoming().findByText('HR round')).toBeInTheDocument()
    expect(calendar().getByText('HR round')).toBeInTheDocument()
  })

  it('deletes an upcoming interview and refreshes calendar, upcoming and summaries', async () => {
    await saveInterview(SCOPE, DRAFT)
    renderPage()
    await ready()
    fireEvent.click(upcoming().getByRole('button', { name: 'Delete Technical interview' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete interview?' })).getByRole('button', { name: 'Delete interview' }))
    expect(await upcoming().findByText('No upcoming interviews')).toBeInTheDocument()
    expectNoEvents()
    expect(summaryValue('Upcoming')).toBe('0')
  })
})

describe('CDK-84 Calendar integration', () => {
  it('prefills a valid date/time from a slot, saves and displays the event', async () => {
    renderPage()
    await ready()
    fireEvent.click(calendar().getByRole('button', { name: 'Add interview on 2099-12-17 at 14:30' }))
    const form = within(screen.getByRole('dialog', { name: 'Add interview' }))
    expect(form.getByLabelText(/^Interview date/)).toHaveValue(DRAFT.interviewDate)
    expect(form.getByRole('textbox', { name: /^Interview time/ })).toHaveValue(DRAFT.interviewTime)
    fillForm()
    expect(await calendar().findByText(DRAFT.round)).toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toHaveLength(1)
  })

  it('keeps hidden occupied slots unavailable after keyword filtering', async () => {
    await saveInterview(SCOPE, DRAFT)
    renderPage()
    await ready()
    change(screen.getByRole('searchbox', { name: 'Search interviews' }), 'not present')
    expectNoEvents()
    expect(calendar().getByRole('button', { name: 'Add interview on 2099-12-17 at 14:30' })).toBeDisabled()
    expect(calendar().getByRole('button', { name: 'Add interview on 2099-12-17 at 15:30' })).toBeEnabled()
  })

  it('reschedules a calendar event, moving it to the new time and updating color/duration', async () => {
    await saveInterview(SCOPE, DRAFT)
    renderPage()
    await ready()
    const event = calendar().getByRole('button', { name: /^Edit Technical interview/ })
    fireEvent.click(event)
    const form = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    change(form.getByRole('textbox', { name: /^Interview time/ }), '16:00')
    change(form.getByRole('combobox', { name: /^Duration/ }), '90')
    fireEvent.click(form.getByRole('radio', { name: 'Purple' }))
    fireEvent.click(form.getByRole('button', { name: 'Save interview' }))
    const updated = await calendar().findByRole('button', { name: /Edit Technical interview.*16:00/ })
    expect(updated).toHaveAttribute('data-color', 'purple')
    expect(updated).toHaveStyle({ top: '1152px', height: '108px' })
    expect(calendar().queryByRole('button', { name: /Edit Technical interview.*14:30/ })).not.toBeInTheDocument()
    expect((await listInterviews(SCOPE))[0].interviewTime).toBe('16:00')
  })

  it('cancel from calendar edit leaves the event unchanged', async () => {
    await saveInterview(SCOPE, DRAFT)
    renderPage()
    await ready()
    fireEvent.click(calendar().getByRole('button', { name: /^Edit Technical interview/ }))
    const form = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    change(form.getByRole('textbox', { name: /^Interview round/ }), 'Unsaved changes')
    fireEvent.click(form.getByRole('button', { name: 'Cancel' }))
    expect(calendar().getByText(DRAFT.round)).toBeInTheDocument()
    expect(calendar().queryByText('Unsaved changes')).not.toBeInTheDocument()
  })
})
