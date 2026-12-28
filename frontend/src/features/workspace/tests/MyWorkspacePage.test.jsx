import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../../auth/context/AuthContext'
import { clearSession, saveSession } from '../../auth/utils/authSession'
import MyWorkspacePage from '../pages/MyWorkspacePage'
import { listApplications } from '../../applications/services/applicationService'
import { getInterviewScope, listInterviews } from '../../interviews/services/interviewService'
import { getFollowUpScope, listFollowUps } from '../../follow-ups/services/followUpService'

vi.mock('../../applications/services/applicationService', () => ({ listApplications: vi.fn() }))
vi.mock('../../interviews/services/interviewService', async importOriginal => ({
  ...await importOriginal(), listInterviews: vi.fn(),
}))
vi.mock('../../follow-ups/services/followUpService', async importOriginal => ({
  ...await importOriginal(), listFollowUps: vi.fn(),
}))

const user = { id: 1, email: 'workspace@example.test', fullName: 'Test User' }
const otherUser = { id: 2, email: 'other@example.test', fullName: 'Other User' }
const app = { id: 10, status: 'APPLIED', companyName: 'Workspace Co', jobTitle: 'QA Intern' }
const interview = { id: 1, round: 'Technical interview', applicationId: 10, status: 'SCHEDULED', interviewDate: '2099-12-30', interviewTime: '10:00' }
const followUp = { id: 1, title: 'Send email', applicationId: 10, status: 'PENDING', dueDate: '2099-12-31' }

const page = account => (
  <MemoryRouter>
    <AuthContext.Provider value={{ user: account, isAuthenticated: true }}>
      <MyWorkspacePage />
    </AuthContext.Provider>
  </MemoryRouter>
)
const metric = name => screen.getByRole('link', { name })

beforeEach(() => {
  vi.resetAllMocks()
  listApplications.mockResolvedValue([app])
  listInterviews.mockResolvedValue([interview])
  listFollowUps.mockResolvedValue([followUp])
})
afterEach(cleanup)

describe('My Workspace page', () => {
  it('loads the three real service adapters and exposes linked metrics', async () => {
    render(page(user))
    expect(screen.getByRole('heading', { name: 'My Workspace' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Loading workspace')
    await screen.findByRole('region', { name: 'Workspace overview' })
    expect(within(metric('Upcoming interviews')).getByText('1')).toBeInTheDocument()
    expect(within(metric('Pending follow-ups')).getByText('1')).toBeInTheDocument()
    expect(within(metric('Active applications')).getByText('1')).toBeInTheDocument()
    expect(metric('Upcoming interviews')).toHaveAttribute('href', '/interviews')
    expect(metric('Pending follow-ups')).toHaveAttribute('href', '/follow-ups?view=week')
    expect(metric('Active applications')).toHaveAttribute('href', '/applications')
    expect(listApplications).toHaveBeenCalledTimes(1)
    expect(listInterviews).toHaveBeenCalledWith(getInterviewScope(user))
    expect(listFollowUps).toHaveBeenCalledWith(getFollowUpScope(user))
  })

  it('preserves other totals on failure, and retry restores the unavailable source', async () => {
    listInterviews.mockRejectedValueOnce(new Error('API unavailable'))
    render(page(user))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load interviews')
    expect(within(metric('Upcoming interviews')).getByText('Unavailable')).toBeInTheDocument()
    expect(within(metric('Pending follow-ups')).getByText('1')).toBeInTheDocument()
    expect(within(metric('Active applications')).getByText('1')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('region', { name: 'Workspace overview' })
    expect(within(metric('Upcoming interviews')).getByText('1')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('renders zero for successfully loaded empty lists', async () => {
    listApplications.mockResolvedValue([])
    listInterviews.mockResolvedValue([])
    listFollowUps.mockResolvedValue([])
    render(page(user))
    await screen.findByRole('region', { name: 'Workspace overview' })
    for (const name of ['Upcoming interviews', 'Pending follow-ups', 'Active applications']) {
      expect(within(metric(name)).getByText('0')).toBeInTheDocument()
    }
  })

  it('shows an overdue warning only for linked pending tasks past their due date', async () => {
    listFollowUps.mockResolvedValue([
      { ...followUp, id: 'late', dueDate: '2000-01-01' },
      { ...followUp, id: 'done', dueDate: '2000-01-01', status: 'COMPLETED' },
      { ...followUp, id: 'orphan', applicationId: 99, dueDate: '2000-01-01' },
      followUp,
    ])
    render(page(user))
    const warning = await screen.findByRole('region', { name: 'Overdue follow-ups' })
    expect(within(warning).getByText('1 overdue follow-up')).toBeInTheDocument()
    expect(within(warning).getByRole('link', { name: /Review follow-ups/ })).toHaveAttribute('href', '/follow-ups?status=OVERDUE')
    expect(within(metric('Pending follow-ups')).getByText('2')).toBeInTheDocument()
  })

  it('hides the warning when no task is overdue or when follow-ups cannot be loaded', async () => {
    const view = render(page(user))
    await screen.findByRole('region', { name: 'Workspace overview' })
    expect(screen.queryByRole('region', { name: 'Overdue follow-ups' })).not.toBeInTheDocument()
    listFollowUps.mockRejectedValueOnce(new Error('API unavailable'))
    view.rerender(page(otherUser))
    await screen.findByRole('alert')
    expect(screen.queryByRole('region', { name: 'Overdue follow-ups' })).not.toBeInTheDocument()
  })

  it('displays only the next three records per type with application labels and the correct detail or day links', async () => {
    listInterviews.mockResolvedValue([
      { ...interview, id: 'late', round: 'Fourth interview', interviewDate: '2099-12-30' },
      { ...interview, id: 'one', round: 'First interview', interviewDate: '2099-12-25' },
      { ...interview, id: 'two', round: 'Second interview', interviewDate: '2099-12-26' },
      { ...interview, id: 'three', round: 'Third interview', interviewDate: '2099-12-27' },
      { ...interview, id: 'done', round: 'Completed interview', status: 'COMPLETED' },
    ])
    listFollowUps.mockResolvedValue([
      { ...followUp, id: 'late', title: 'Fourth follow-up', dueDate: '2099-12-31' },
      { ...followUp, id: 'first', title: 'First follow-up', dueDate: '2099-12-28' },
      { ...followUp, id: 'second', title: 'Second follow-up', dueDate: '2099-12-29' },
      { ...followUp, id: 'third', title: 'Third follow-up', dueDate: '2099-12-30' },
      { ...followUp, id: 'overdue', title: 'Old follow-up', dueDate: '2000-01-01' },
    ])
    render(page(user))
    const interviews = await screen.findByRole('region', { name: 'Upcoming interviews' })
    const followUps = screen.getByRole('region', { name: 'Upcoming follow-ups' })
    expect(within(interviews).getAllByRole('listitem')).toHaveLength(3)
    expect(within(interviews).getAllByRole('listitem')[0]).toHaveTextContent('First interview')
    expect(within(interviews).getByRole('link', { name: /First interview/ })).toHaveAttribute('href', '/interviews/one')
    expect(within(interviews).getAllByText('Workspace Co — QA Intern · 10:00')).toHaveLength(3)
    expect(within(interviews).queryByText('Fourth interview')).not.toBeInTheDocument()
    expect(within(followUps).getAllByRole('listitem')).toHaveLength(3)
    expect(within(followUps).getByRole('link', { name: /First follow-up/ })).toHaveAttribute('href', '/follow-ups?date=2099-12-28')
    expect(within(followUps).queryByText('Old follow-up')).not.toBeInTheDocument()
    expect(within(followUps).queryByText('All day')).not.toBeInTheDocument()
    expect(within(followUps).getAllByText('Workspace Co — QA Intern')).toHaveLength(3)
  })

  it('distinguishes empty and unavailable schedules in the weekly and upcoming panels', async () => {
    listInterviews.mockRejectedValueOnce(new Error('Not ready'))
    listFollowUps.mockResolvedValue([])
    render(page(user))
    const week = await screen.findByRole('region', { name: 'This week at a glance' })
    expect(within(week).getByText('Interview schedule unavailable.')).toBeInTheDocument()
    expect(within(week).getByText('Upcoming only')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Upcoming interviews' })).getByText('Schedule unavailable.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Upcoming follow-ups' })).getByText('No upcoming follow-ups.')).toBeInTheDocument()
  })

  it('resets the workspace when account identity changes', async () => {
    const view = render(page(user))
    await screen.findByRole('region', { name: 'Workspace overview' })
    listApplications.mockResolvedValue([])
    listInterviews.mockResolvedValue([])
    listFollowUps.mockResolvedValue([])
    view.rerender(page(otherUser))
    expect(screen.getByRole('status')).toHaveTextContent('Loading workspace')
    expect(screen.queryByRole('region', { name: 'Workspace overview' })).not.toBeInTheDocument()
    await screen.findByRole('region', { name: 'Workspace overview' })
    expect(within(metric('Active applications')).getByText('0')).toBeInTheDocument()
    expect(listInterviews).toHaveBeenLastCalledWith(getInterviewScope(otherUser))
    expect(listFollowUps).toHaveBeenLastCalledWith(getFollowUpScope(otherUser))
  })
})

const snapshot = {
  counts: { upcomingInterviews: 9, pendingFollowUps: 12, activeApplications: 5, overdueFollowUps: 4 },
  week: { days: Array.from({ length: 7 }, (_, index) => ({
    date: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'][index],
    interviews: index === 2 ? 6 : 0,
    followUps: index === 2 ? 5 : 0,
  })) },
  upcomingInterviews: [{ ...interview, interviewDate: '2026-12-30', application: app }],
  upcomingFollowUps: [{ ...followUp, dueDate: '2026-12-30', application: app }],
}

describe('Workspace aggregate API contract (simulated HTTP)', () => {
  const json = (data, status = 200) => new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  })

  beforeEach(() => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    saveSession({ accessToken: 'workspace-test-token', tokenType: 'Bearer', expiresIn: 900 })
  })
  afterEach(() => {
    clearSession()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('uses server counts, week and preview as independent contract fields', async () => {
    const http = vi.fn().mockResolvedValue(json(snapshot))
    vi.stubGlobal('fetch', http)
    render(page(user))
    await screen.findByRole('region', { name: 'Workspace overview' })
    expect(http).toHaveBeenCalledWith('/api/dashboard/workspace', expect.objectContaining({
      method: 'GET', headers: { Authorization: 'Bearer workspace-test-token' },
    }))
    expect(within(metric('Upcoming interviews')).getByText('9')).toBeInTheDocument()
    expect(within(metric('Pending follow-ups')).getByText('12')).toBeInTheDocument()
    expect(within(metric('Active applications')).getByText('5')).toBeInTheDocument()
    expect(screen.getByText('4 overdue follow-ups')).toBeInTheDocument()
    const week = screen.getByRole('region', { name: 'This week at a glance' })
    expect(within(week).getByRole('link', { name: '6 interviews on 30 Dec 2026' })).toBeInTheDocument()
    expect(within(week).getByRole('link', { name: '5 follow-ups on 30 Dec 2026' })).toBeInTheDocument()
    const previews = screen.getByRole('region', { name: 'Upcoming interviews' })
    expect(within(previews).getAllByRole('listitem')).toHaveLength(1)
    expect(within(previews).getByText('Workspace Co — QA Intern · 10:00')).toBeInTheDocument()
    expect(listApplications).not.toHaveBeenCalled()
    expect(listInterviews).not.toHaveBeenCalled()
    expect(listFollowUps).not.toHaveBeenCalled()
  })

  it.each([404, 501])('uses existing adapters only when aggregate endpoint returns %s', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ code: 'NOT_FOUND' }, status)))
    render(page(user))
    await screen.findByRole('region', { name: 'Workspace overview' })
    expect(within(metric('Upcoming interviews')).getByText('1')).toBeInTheDocument()
    expect(listApplications).toHaveBeenCalledTimes(1)
    expect(listInterviews).toHaveBeenCalledWith(getInterviewScope(user))
    expect(listFollowUps).toHaveBeenCalledWith(getFollowUpScope(user))
  })

  it.each([403, 500])('does not hide real API error %s with fallback totals', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ code: 'SERVER_ERROR' }, status)))
    render(page(user))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load workspace')
    expect(within(metric('Upcoming interviews')).getByText('Unavailable')).toBeInTheDocument()
    expect(listApplications).not.toHaveBeenCalled()
    expect(listInterviews).not.toHaveBeenCalled()
    expect(listFollowUps).not.toHaveBeenCalled()
  })

  it('treats a malformed 200 as an error and retries the aggregate endpoint', async () => {
    const http = vi.fn().mockResolvedValueOnce(json({ counts: {} })).mockResolvedValueOnce(json(snapshot))
    vi.stubGlobal('fetch', http)
    render(page(user))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load workspace')
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('region', { name: 'Workspace overview' })
    expect(within(metric('Upcoming interviews')).getByText('9')).toBeInTheDocument()
    expect(http).toHaveBeenCalledTimes(2)
    expect(listApplications).not.toHaveBeenCalled()
  })
})
