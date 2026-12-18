import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from '../../../app/router'
import { AuthContext } from '../../auth/context/AuthContext'
import { listApplications } from '../../applications/services/applicationService'
import { getInterviewScope, listInterviews, saveInterview } from '../services/interviewService'
import { formatInterviewSchedule, isMeetingUrl } from '../utils/interviewDetail'
import { interviewDetailPath } from '../utils/interviewRoutes'

vi.mock('../../applications/services/applicationService', async importOriginal => ({
  ...await importOriginal(),
  listApplications: vi.fn(),
}))

const USER = { id: 1, username: 'tester', fullName: 'Test User' }
const SCOPE = getInterviewScope(USER)
const APPLICATIONS = [
  { id: 1, companyName: 'Nova Tech', jobTitle: 'Backend Intern' },
  { id: 2, companyName: 'Acme Labs', jobTitle: 'QA Engineer' },
]
const DRAFT = {
  applicationId: 1, round: 'Technical interview', type: 'ONLINE',
  interviewDate: '2099-12-17', interviewTime: '14:30', timeFormat: '12h',
  durationMinutes: 60, color: 'purple', meetingLink: 'https://meet.google.com/example',
  skills: ['React', 'SQL'], notes: 'Read the requirements.\nPrepare examples.',
  lessons: 'Explain trade-offs.', status: 'SCHEDULED',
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
})

function renderApp(path, overrides = {}) {
  const auth = { user: USER, isAuthenticated: true, isLoading: false, isLoggingOut: false, logoutError: '', login: vi.fn(), logout: vi.fn(), ...overrides }
  const tree = value => (
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={value}><AppRouter /></AuthContext.Provider>
    </MemoryRouter>
  )
  const result = render(tree(auth))
  return { ...result, changeUser: user => result.rerender(tree({ ...auth, user })) }
}

const heading = name => screen.findByRole('heading', { name })
const region = name => within(screen.getByRole('region', { name }))
const change = (element, value) => fireEvent.change(element, { target: { value } })

describe('CDK-84 Interview Detail', () => {
  it('opens from the upcoming item, displays all PRD sections and supports safe external meeting links', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    renderApp('/interviews')
    const upcoming = regionAfterReady()
    const link = await upcoming
    expect(link).toHaveAttribute('href', interviewDetailPath(saved.id))
    fireEvent.click(link)

    await heading(DRAFT.round)
    expect(screen.getByText('Nova Tech — Backend Intern')).toBeInTheDocument()
    const overview = region('Interview Overview')
    expect(overview.getByText('17 Dec 2099 · 2:30 PM')).toBeInTheDocument()
    expect(overview.getByText('Online')).toBeInTheDocument()
    expect(overview.getByText('Scheduled')).toBeInTheDocument()
    expect(overview.getByText('15 minutes before')).toBeInTheDocument()
    expect(overview.getByText('Duration')).toBeInTheDocument()
    expect(overview.getByText('60 minutes')).toBeInTheDocument()
    expect(overview.getByText('Calendar Color')).toBeInTheDocument()
    expect(overview.getByText('Purple').querySelector('[data-color="purple"]')).toBeInTheDocument()
    const meeting = overview.getByRole('link', { name: DRAFT.meetingLink })
    expect(meeting).toHaveAttribute('href', DRAFT.meetingLink)
    expect(meeting).toHaveAttribute('target', '_blank')
    expect(meeting).toHaveAttribute('rel', 'noopener noreferrer')
    expect(region('Skills to Prepare').getAllByRole('listitem').map(element => element.textContent)).toEqual(DRAFT.skills)
    expect(region('Interview Notes').getByText(/Read the requirements/).textContent).toBe(DRAFT.notes)
    expect(region('Lessons Learned').getByText(DRAFT.lessons)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Back to interviews' }))
    await heading('Interview schedule')
    expect(await regionAfterReady()).toBeInTheDocument()
  })

  it('loads a direct URL after remount without router state', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    const result = renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    result.unmount()
    renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    expect(region('Interview Overview').getByText('Scheduled')).toBeInTheDocument()
  })

  it('shows required placeholders when phone contact, notes, skills and lessons are empty', async () => {
    const saved = await saveInterview(SCOPE, { ...DRAFT, type: 'PHONE', timeFormat: '24h', meetingLink: '', skills: [], notes: '', lessons: '' })
    renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    expect(region('Interview Overview').getByText('Phone')).toBeInTheDocument()
    expect(region('Interview Overview').getByText('—')).toBeInTheDocument()
    expect(region('Interview Overview').queryByRole('link')).not.toBeInTheDocument()
    expect(region('Skills to Prepare').getByText('No skills added.')).toBeInTheDocument()
    expect(region('Interview Notes').getByText('No notes added.')).toBeInTheDocument()
    expect(region('Lessons Learned').getByText('No lessons recorded yet.')).toBeInTheDocument()
  })

  it('renders on-site text and non-HTTP scheme as plain text, not a link', async () => {
    const saved = await saveInterview(SCOPE, { ...DRAFT, type: 'ON_SITE', meetingLink: 'javascript:alert(1)' })
    renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    expect(region('Interview Overview').getByText('On-site')).toBeInTheDocument()
    expect(region('Interview Overview').getByText('javascript:alert(1)')).toBeInTheDocument()
    expect(region('Interview Overview').queryByRole('link')).not.toBeInTheDocument()
  })

  it('opens and saves prefilled Edit, updates the same record and shows updated detail', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    fireEvent.click(screen.getByRole('button', { name: 'Edit interview' }))
    const form = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    expect(form.getByRole('textbox', { name: /^Interview round/ })).toHaveValue(DRAFT.round)
    expect(form.getByRole('combobox', { name: /^Application/ })).toHaveValue('1')
    expect(form.getByRole('textbox', { name: /^Interview time/ })).toHaveValue('2:30 PM')
    change(form.getByRole('textbox', { name: /^Interview round/ }), 'Final round')
    change(form.getByRole('combobox', { name: /^Interview status/ }), 'COMPLETED')
    expect(form.getByRole('combobox', { name: /^Reminder/ })).toHaveValue('15')
    change(form.getByRole('combobox', { name: /^Reminder/ }), '0')
    fireEvent.click(form.getByRole('radio', { name: 'Orange' }))
    fireEvent.click(form.getByRole('button', { name: 'Save interview' }))
    await heading('Final round')
    expect(region('Interview Overview').getByText('Completed')).toBeInTheDocument()
    expect(region('Interview Overview').getByText('No reminder')).toBeInTheDocument()
    expect(region('Interview Overview').getByText('Orange').querySelector('[data-color="orange"]')).toBeInTheDocument()
    expect(screen.getByText('Interview updated.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect((await listInterviews(SCOPE))).toMatchObject([{ id: saved.id, round: 'Final round', status: 'COMPLETED', reminderMinutes: 0 }])
  })

  it('cancels an edit without changing detail', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    fireEvent.click(screen.getByRole('button', { name: 'Edit interview' }))
    const form = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    change(form.getByRole('textbox', { name: /^Interview round/ }), 'Unsaved')
    fireEvent.click(form.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('heading', { name: DRAFT.round })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect((await listInterviews(SCOPE))[0].round).toBe(DRAFT.round)
  })

  it('deletes from Edit after confirmation and returns to the schedule', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    fireEvent.click(screen.getByRole('button', { name: 'Edit interview' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Edit interview' })).getByRole('button', { name: 'Delete interview' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete interview?' })).getByRole('button', { name: 'Delete interview' }))
    await heading('Interview schedule')
    expect(await screen.findByText('No upcoming interviews')).toBeInTheDocument()
    expect(screen.getByText('Interview deleted.')).toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toEqual([])
  })

  it('opens Delete directly from the detail header and preserves the record on cancel', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    fireEvent.click(screen.getByRole('button', { name: 'Delete interview' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Delete interview?' }))
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: DRAFT.round })).toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toEqual([saved])
  })

  it('deletes only the selected interview from the detail header after confirmation', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    const other = await saveInterview(SCOPE, { ...DRAFT, round: 'Second interview', interviewTime: '16:30' })
    renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    fireEvent.click(screen.getByRole('button', { name: 'Delete interview' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete interview?' })).getByRole('button', { name: 'Delete interview' }))
    await heading('Interview schedule')
    expect(await screen.findByText('Interview deleted.')).toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toEqual([other])
  })

  it('reports a no-op save from detail without writing data to storage', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    const write = vi.spyOn(localStorage, 'setItem')
    fireEvent.click(screen.getByRole('button', { name: 'Edit interview' }))
    const form = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    change(form.getByRole('textbox', { name: /^Interview round/ }), '  Technical interview  ')
    fireEvent.click(form.getByRole('button', { name: 'Save interview' }))
    expect(await screen.findByText('No changes to save.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('Interview updated.')).not.toBeInTheDocument()
    expect(write.mock.calls.some(([key]) => key.startsWith('careerdock.mock.interviews.'))).toBe(false)
    expect(await listInterviews(SCOPE)).toEqual([saved])
  })

  it('redirects a missing interview to the schedule', async () => {
    renderApp('/interviews/unknown')
    await heading('Interview schedule')
    expect(screen.queryByRole('heading', { name: 'Interview Overview' })).not.toBeInTheDocument()
  })

  it('redirects when loading detail fails, rather than rendering invalid content', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    listApplications.mockRejectedValueOnce(new Error('Network error'))
    renderApp(interviewDetailPath(saved.id))
    await heading('Interview schedule')
    expect(screen.queryByRole('heading', { name: DRAFT.round })).not.toBeInTheDocument()
  })

  it('does not display another mock user’s interview from direct URL or after switching user', async () => {
    const saved = await saveInterview(SCOPE, DRAFT)
    const { changeUser } = renderApp(interviewDetailPath(saved.id))
    await heading(DRAFT.round)
    await act(async () => changeUser({ id: 2, username: 'other' }))
    await heading('Interview schedule')
    expect(screen.queryByRole('heading', { name: DRAFT.round })).not.toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toHaveLength(1)
  })

  it('protects the detail route for unauthenticated visitors', async () => {
    renderApp('/interviews/unknown', { user: null, isAuthenticated: false })
    await heading('Welcome back!')
    expect(screen.queryByRole('heading', { name: 'Interview Overview' })).not.toBeInTheDocument()
  })
})

async function regionAfterReady() {
  const upcoming = await screen.findByRole('region', { name: 'Upcoming interviews' })
  return within(upcoming).findByRole('link', { name: /Technical interview/ })
}

describe('interview detail helpers', () => {
  it.each(['https://example.com/meet', 'http://localhost:3000/meeting'])('allows an HTTP(S) meeting URL %s', value => {
    expect(isMeetingUrl(value)).toBe(true)
  })
  it.each(['javascript:alert(1)', 'data:text/html,test', 'ftp://example.com', '//example.com', 'https://', 'https://example.com/ bad', 'Office address', '0111111111', null])('rejects non-web URLs %s', value => {
    expect(isMeetingUrl(value)).toBe(false)
  })
  it('formats the stored GMT+7 wall-clock time without using browser timezone', () => {
    expect(formatInterviewSchedule(DRAFT)).toBe('17 Dec 2099 · 2:30 PM')
    expect(formatInterviewSchedule({ ...DRAFT, interviewTime: '00:00', timeFormat: '24h' })).toBe('17 Dec 2099 · 00:00')
  })
  it('encodes IDs for direct links', () => {
    expect(interviewDetailPath('a/b c')).toBe('/interviews/a%2Fb%20c')
  })
})
