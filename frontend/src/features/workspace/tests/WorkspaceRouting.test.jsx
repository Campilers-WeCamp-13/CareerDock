import { cleanup, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from '../../../app/router'
import { getInterviewScope } from '../../interviews/services/interviewService'
import { getFollowUpScope } from '../../follow-ups/services/followUpService'
import { AuthContext } from '../../auth/context/AuthContext'

const user = { id: 1, username: 'workspace-test', fullName: 'Workspace Test' }

function open(path, authenticated) {
  const auth = {
    user: authenticated ? user : null,
    isAuthenticated: authenticated,
    isLoading: false,
    logout: vi.fn(),
  }
  return render(<MemoryRouter initialEntries={[path]}><AuthContext.Provider value={auth}><AppRouter /></AuthContext.Provider></MemoryRouter>)
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

it('shows workspace in the authenticated sidebar and opens it', async () => {
  open('/applications', true)
  await userEvent.click(screen.getByRole('link', { name: 'My Workspace' }))
  expect(await screen.findByRole('heading', { name: 'My Workspace' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'My Workspace' })).toHaveAttribute('aria-current', 'page')
  expect(await screen.findByRole('region', { name: 'Workspace overview' })).toBeInTheDocument()
})

it('protects direct workspace links for guests', async () => {
  open('/workspace', false)
  expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'My Workspace' })).not.toBeInTheDocument()
})


it('creates an application in the existing form and refreshes the workspace total', async () => {
  open('/workspace', true)
  await screen.findByRole('region', { name: 'Workspace overview' })
  const total = () => Number(within(screen.getByRole('link', { name: 'Active applications' })).getByText(/^\d+$/).textContent)
  const before = total()
  await userEvent.click(screen.getByRole('button', { name: 'Add application' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add application' })
  await userEvent.type(within(dialog).getByLabelText('Company name *'), 'Workspace Demo Co')
  await userEvent.type(within(dialog).getByLabelText('Job title *'), 'QA intern')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save application' }))
  expect(await screen.findByText('Application created.')).toBeInTheDocument()
  await waitFor(() => expect(total()).toBe(before + 1))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('review opens only overdue records across all dates, and the sidebar resets to all statuses', async () => {
  const base = { applicationId: 1, status: 'PENDING', reminderMinutes: 0, description: '' }
  localStorage.setItem('careerdock.mock.follow-ups.' + getFollowUpScope(user), JSON.stringify([
    { ...base, id: 'late', title: 'Late task', dueDate: '2000-01-01' },
    { ...base, id: 'future', title: 'Future task', dueDate: '2099-01-01' },
    { ...base, id: 'done', title: 'Completed task', dueDate: '2000-01-01', status: 'COMPLETED' },
  ]))
  open('/workspace', true)
  await userEvent.click(await screen.findByRole('link', { name: /Review follow-ups/ }))
  expect(await screen.findByLabelText('Task status')).toHaveValue('OVERDUE')
  const taskList = screen.getByRole('region', { name: 'Task list' })
  expect(within(taskList).getByText('Late task')).toBeInTheDocument()
  expect(within(taskList).queryByText('Future task')).not.toBeInTheDocument()
  expect(within(taskList).queryByText('Completed task')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Follow-ups', exact: true }))
  expect(await screen.findByLabelText('Task status')).toHaveValue('ALL')
  expect(within(screen.getByRole('region', { name: 'Task list' })).getByText('Future task')).toBeInTheDocument()
})


it('opens the exact interview day from the week overview and resets on sidebar navigation', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-30T08:00:00+07:00'))
  try {
    localStorage.setItem('careerdock.mock.interviews.' + getInterviewScope(user), JSON.stringify([
      { id: 'weekly-interview', applicationId: 1, round: 'Weekly technical', status: 'SCHEDULED',
        type: 'ONLINE', interviewDate: '2026-12-31', interviewTime: '10:00', durationMinutes: 30, reminderMinutes: 0 },
    ]))
    open('/workspace', true)
    const week = await screen.findByRole('region', { name: 'This week at a glance' })
    expect(week.querySelector('[aria-current="date"]')).toHaveTextContent('30')
    await userEvent.click(within(week).getByRole('link', { name: '1 interview on 31 Dec 2026' }))
    expect(await screen.findByLabelText('Calendar view')).toHaveValue('day')
    expect(screen.getByTestId('calendar-period')).toHaveTextContent('31 December 2026')
    await userEvent.click(screen.getByRole('link', { name: 'Interviews', exact: true }))
    await waitFor(() => expect(screen.getByLabelText('Calendar view')).toHaveValue('week'))
  } finally {
    clock.mockRestore()
  }
})

it('opens the exact follow-up day with no overdue filter', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-30T08:00:00+07:00'))
  try {
    localStorage.setItem('careerdock.mock.follow-ups.' + getFollowUpScope(user), JSON.stringify([
      { id: 'weekly-task', applicationId: 1, title: 'Weekly task', status: 'PENDING', dueDate: '2027-01-01', reminderMinutes: 0 },
    ]))
    open('/workspace', true)
    const week = await screen.findByRole('region', { name: 'This week at a glance' })
    await userEvent.click(within(week).getByRole('link', { name: '1 follow-up on 1 Jan 2027' }))
    expect(await screen.findByTestId('follow-up-calendar-period')).toHaveTextContent('1 January 2027')
    expect(screen.getByLabelText('Calendar view')).toHaveValue('day')
    expect(screen.getByLabelText('Task status')).toHaveValue('ALL')
  } finally {
    clock.mockRestore()
  }
})

it('opens current Week view from the pending follow-ups KPI', async () => {
  open('/workspace', true)
  await screen.findByRole('region', { name: 'Workspace overview' })
  await userEvent.click(screen.getByRole('link', { name: 'Pending follow-ups' }))
  expect(await screen.findByLabelText('Calendar view')).toHaveValue('week')
  expect(screen.getByLabelText('Task status')).toHaveValue('ALL')
})

it('opens the due day from a follow-up preview', async () => {
  localStorage.setItem('careerdock.mock.follow-ups.' + getFollowUpScope(user), JSON.stringify([
    { id: 'preview-task', applicationId: 1, title: 'Preview task', status: 'PENDING', dueDate: '2099-01-02', reminderMinutes: 0 },
  ]))
  open('/workspace', true)
  const preview = await screen.findByRole('region', { name: 'Upcoming follow-ups' })
  await userEvent.click(within(preview).getByRole('link', { name: /Preview task/ }))
  expect(await screen.findByTestId('follow-up-calendar-period')).toHaveTextContent('2 January 2099')
  expect(screen.getByLabelText('Calendar view')).toHaveValue('day')
  expect(screen.getByLabelText('Task status')).toHaveValue('ALL')
})

it('ignores invalid deep-link dates and preserves each calendar default', async () => {
  const view = open('/interviews?date=2026-02-31', true)
  expect(await screen.findByLabelText('Calendar view')).toHaveValue('week')
  view.unmount()
  open('/follow-ups?date=not-a-date', true)
  expect(await screen.findByLabelText('Calendar view')).toHaveValue('month')
})


function appAt(path, authenticated) {
  const auth = {
    user: authenticated ? user : null,
    isAuthenticated: authenticated,
    isLoading: false,
    logout: vi.fn(),
  }
  return <MemoryRouter initialEntries={[path]}><AuthContext.Provider value={auth}><AppRouter /></AuthContext.Provider></MemoryRouter>
}

it.each(['/', '/login', '/register', '/unknown-route'])('defaults a signed-in visitor at %s to My Workspace', async path => {
  render(appAt(path, true))
  expect(await screen.findByRole('heading', { name: 'My Workspace' })).toBeInTheDocument()
})

it('returns a guest to an exact protected calendar deep link after signing in', async () => {
  const path = '/follow-ups?date=2026-12-31'
  const view = render(appAt(path, false))
  expect(await screen.findByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument()
  view.rerender(appAt(path, true))
  expect(await screen.findByTestId('follow-up-calendar-period')).toHaveTextContent('31 December 2026')
  expect(screen.getByLabelText('Calendar view')).toHaveValue('day')
})

it('does not reopen an old protected route after sign-out and another login', async () => {
  const path = '/settings'
  const view = render(appAt(path, true))
  expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  view.rerender(appAt(path, false))
  expect(await screen.findByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument()
  view.rerender(appAt(path, true))
  expect(await screen.findByRole('heading', { name: 'My Workspace' })).toBeInTheDocument()
})

it('does not follow an external return target in login state', async () => {
  render(appAt({ pathname: '/login', state: { returnTo: { pathname: '//example.test' } } }, true))
  expect(await screen.findByRole('heading', { name: 'My Workspace' })).toBeInTheDocument()
})

it('groups the sidebar into V8 Applications and Schedule sections with Workspace first and Settings under Account', async () => {
  open('/workspace', true)
  await screen.findByRole('heading', { name: 'My Workspace' })
  const nav = screen.getByRole('navigation', { name: 'Main' })
  const applications = within(nav).getByRole('group', { name: 'Applications' })
  const schedule = within(nav).getByRole('group', { name: 'Schedule' })
  expect(within(nav).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
    '/workspace', '/applications', '/board', '/interviews', '/follow-ups', '/insights',
  ])
  expect(within(applications).getByRole('link', { name: 'Applications' })).toBeInTheDocument()
  expect(within(applications).getByRole('link', { name: 'Kanban board' })).toBeInTheDocument()
  expect(within(schedule).getByRole('link', { name: 'Interviews' })).toBeInTheDocument()
  expect(within(schedule).getByRole('link', { name: 'Follow-ups' })).toBeInTheDocument()
  expect(within(screen.getByRole('group', { name: 'Account' })).getByRole('link', { name: 'Settings' })).toBeInTheDocument()
  expect(within(nav).getByRole('link', { name: 'Job search insights' })).toBeInTheDocument()
  expect(within(applications).queryByRole('link', { name: 'Job search insights' })).not.toBeInTheDocument()
  expect(within(schedule).queryByRole('link', { name: 'Job search insights' })).not.toBeInTheDocument()
})
