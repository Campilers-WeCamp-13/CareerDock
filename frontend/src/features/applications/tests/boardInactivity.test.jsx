import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../../auth/context/AuthContext'
import AppRouter from '../../../app/router'
import { resetNotificationCache } from '../../../shared/notifications/notificationStore'

// The mock seed applies 1 to 27 days before this instant, so the board has
// cards on both sides of the 14-day threshold without any fixture of its own.
const TODAY = Date.parse('2026-12-28T09:00:00+07:00')

beforeEach(() => {
  localStorage.clear()
  resetNotificationCache()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(TODAY)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function open(entry = '/board') {
function open() {
  const auth = {
    user: { id: 1, fullName: 'Test User', username: 'testuser', createdAt: '2026-12-13T00:00:00Z' },
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }

  render(
    <MemoryRouter initialEntries={[entry]}>
    <MemoryRouter initialEntries={['/board']}>
      <AuthContext.Provider value={auth}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const card = name => screen.getByText(name).closest('article')
const review = () => within(screen.getByRole('group', { name: 'Board review filter' }))

async function ready() {
  open()
  await screen.findByText('Acme Vietnam')
}

test('marks an open application that has had no status change, and says how long', async () => {
  await ready()

  // Applied 9 Dec, status never moved: 19 days without an update.
  const stale = card('Acme Vietnam')
  expect(stale).toHaveAttribute('data-awaiting', 'true')
  expect(within(stale).getByText('Awaiting update · 19d')).toBeInTheDocument()

  expect(within(card('Orion Software')).getByText('Awaiting update · 27d')).toBeInTheDocument()
  expect(within(card('Nova Tech')).getByText('Awaiting update · 23d')).toBeInTheDocument()
})

test('leaves a rejected or accepted application unmarked', async () => {
  await ready()
  expect(card('Acme Labs')).not.toHaveAttribute('data-awaiting')
  expect(card('Bluewave')).not.toHaveAttribute('data-awaiting')
  expect(within(card('Bluewave')).queryByText(/Awaiting update/)).not.toBeInTheDocument()
})

test('counts the awaiting cards and explains that it is a review filter', async () => {
  await ready()
  expect(review().getByRole('button', { name: 'All applications · 5' })).toHaveAttribute('aria-pressed', 'true')
  expect(review().getByRole('button', { name: 'Awaiting · 3' })).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByText(/Awaiting is a review filter, not a status\. Threshold: 14 days\./))
    .toBeInTheDocument()
})

test('the Awaiting filter shows only the stale cards, longest wait first', async () => {
  await ready()
  fireEvent.click(review().getByRole('button', { name: 'Awaiting · 3' }))

  expect(screen.getByText('Acme Vietnam')).toBeInTheDocument()
  expect(screen.queryByText('Acme Labs')).not.toBeInTheDocument()
  expect(screen.queryByText('Bluewave')).not.toBeInTheDocument()

  expect(screen.getByText(/no recorded status change for 14\+ days, longest wait first/))
    .toBeInTheDocument()
})

test('the mark goes away as soon as the status is changed', async () => {
  await ready()
  const stale = card('Acme Vietnam')
  expect(stale).toHaveAttribute('data-awaiting', 'true')

  fireEvent.change(within(stale).getByRole('combobox'), { target: { value: 'IN_PROGRESS' } })

  // The optimistic update moves the card; the status change resets the clock
  // once the mock server has answered.
  await screen.findByText('Application status updated.')
  expect(card('Acme Vietnam')).not.toHaveAttribute('data-awaiting')
})

test('a board with nothing stale says so instead of showing an empty filter', async () => {
  vi.setSystemTime(Date.parse('2026-12-10T09:00:00+07:00'))
  await ready()

  expect(review().getByRole('button', { name: 'Awaiting · 0' })).toBeInTheDocument()
  fireEvent.click(review().getByRole('button', { name: 'Awaiting · 0' }))
  expect(screen.getByText('Nothing is waiting on you')).toBeInTheDocument()
})

test('every stale application reaches the notification centre, once', async () => {
  await ready()
  const bell = screen.getByRole('button', { name: /^Notifications/ })

  // Three open applications are past the threshold; the two finished ones are not.
  await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 3 unread'))

  // Re-checking finds the same three cards and records nothing new: the entry
  // id carries the day the inactivity clock counts from.
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  expect(bell).toHaveAccessibleName('Notifications, 3 unread')

  fireEvent.click(bell)
  expect(screen.getAllByText('Awaiting application update')).toHaveLength(3)
  expect(screen.getByText(
    'Junior Developer at Orion Software has no recorded status change for 27 days.',
  )).toBeInTheDocument()
})

test('the warning is filed under the application it is about', async () => {
  await ready()
  const bell = screen.getByRole('button', { name: /^Notifications/ })
  await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 3 unread'))

  fireEvent.click(bell)
  const warning = screen.getByText(
    'Junior Developer at Orion Software has no recorded status change for 27 days.',
  ).closest('article')
  fireEvent.click(within(warning).getByRole('button', { name: 'View details' }))

  expect(await screen.findByRole('heading', { name: 'Orion Software' })).toBeInTheDocument()
  expect(bell).toHaveAccessibleName('Notifications, 2 unread')
})

// AC-NT-15: a warning is a claim about the record, so it cannot outlive it.
test('the warning leaves the bell when the status is changed', async () => {
  await ready()
  const bell = screen.getByRole('button', { name: /^Notifications/ })
  await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 3 unread'))

  fireEvent.change(within(card('Acme Vietnam')).getByRole('combobox'), {
    target: { value: 'IN_PROGRESS' },
  })
  await screen.findByText('Application status updated.')

  await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 2 unread'))
  fireEvent.click(bell)
  expect(screen.queryByText(
    'Backend Engineer at Acme Vietnam has no recorded status change for 19 days.',
  )).not.toBeInTheDocument()
  expect(screen.getAllByText('Awaiting application update')).toHaveLength(2)
})

test('the warning leaves the bell when the application is deleted', async () => {
  await ready()
  const bell = screen.getByRole('button', { name: /^Notifications/ })
  await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 3 unread'))

  fireEvent.click(within(card('Orion Software')).getByRole('button', { name: 'Delete Orion Software' }))
  fireEvent.click(screen.getByRole('button', { name: 'Delete application' }))
  await screen.findByText('Application deleted.')

  await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 2 unread'))
  fireEvent.click(bell)
  expect(screen.queryByText(
    'Junior Developer at Orion Software has no recorded status change for 27 days.',
  )).not.toBeInTheDocument()
})

// BR-NT-07: the bell leads with the application that has waited longest, not
// with whichever one the check happened to look at last.
test('lists the warnings longest wait first', async () => {
  await ready()
  const bell = screen.getByRole('button', { name: /^Notifications/ })
  await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 3 unread'))

  fireEvent.click(bell)
  expect(screen.getAllByText(/has no recorded status change for/)
    .map(node => node.textContent.match(/for (\d+) days/)[1]))
    .toEqual(['27', '23', '19'])
})

// AC-KANB-02: the threshold is a choice, so the board says where it is made.
test('points at the setting that decides the threshold', async () => {
  await ready()
  expect(review().getByRole('link', { name: 'Configure threshold' }))
    .toHaveAttribute('href', '/settings')
})

test('measures against the threshold this account chose', async () => {
  localStorage.setItem(
    'careerdock.settings.inactivity-threshold.' + encodeURIComponent(JSON.stringify(['1', 'testuser'])),
    '24',
  )
  await ready()

  // Only the 27-day card clears 24 days; the 23-day and 19-day ones no longer do.
  expect(review().getByRole('button', { name: 'Awaiting · 1' })).toBeInTheDocument()
  expect(card('Orion Software')).toHaveAttribute('data-awaiting', 'true')
  expect(card('Nova Tech')).not.toHaveAttribute('data-awaiting')
  expect(card('Acme Vietnam')).not.toHaveAttribute('data-awaiting')
  expect(screen.getByText(/Threshold: 24 days\./)).toBeInTheDocument()
})

// AC-KANB-04, 08: the mark says something is waiting, so the card offers the
// one action that answers it.
test('a marked card offers the follow-up it is asking for', async () => {
  await ready()

  const link = within(card('Acme Vietnam')).getByRole('link', { name: /Review the follow-up/ })
  expect(link).toHaveTextContent('Review follow-up →')
  expect(link).toHaveAttribute('href', '/follow-ups?application=1')

  // An application nobody is waiting on is not asked about.
  expect(within(card('Bluewave')).queryByText(/Review follow-up/)).not.toBeInTheDocument()
})

// AC-INS-14, 15: the Insights page links straight at this filter, so the board
// has to open on it rather than leave the reader to find the toggle.
test('opens on the Awaiting filter when the link asks for it', async () => {
  open('/board?awaiting=1')
  await screen.findByText('Acme Vietnam')

  expect(review().getByRole('button', { name: 'Awaiting \u00b7 3' }))
    .toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByText('Bluewave')).not.toBeInTheDocument()
  expect(screen.getByText(/no recorded status change for 14\+ days, longest wait first/))
    .toBeInTheDocument()
})

test('switching back to All is not undone by the address it opened at', async () => {
  open('/board?awaiting=1')
  await screen.findByText('Acme Vietnam')

  fireEvent.click(review().getByRole('button', { name: 'All applications \u00b7 5' }))
  expect(screen.getByText('Bluewave')).toBeInTheDocument()
})

test('opens on every card when the link does not ask for the filter', async () => {
  await ready()
  expect(review().getByRole('button', { name: 'All applications \u00b7 5' }))
    .toHaveAttribute('aria-pressed', 'true')
test('saving inactivity preferences updates both the board and bell without a reload', async () => {
  await ready()
  const bell = screen.getByRole('button', { name: /^Notifications/ })
  await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 3 unread'))

  fireEvent.click(review().getByRole('link', { name: 'Configure threshold' }))
  const panel = within(await screen.findByRole('region', { name: 'Notification preferences' }))
  fireEvent.change(panel.getByRole('spinbutton', { name: 'Inactivity threshold in days' }), { target: { value: '24' } })
  fireEvent.click(panel.getByRole('button', { name: 'Save' }))

  expect(await screen.findByText('Application inactivity warning set to 24 days.')).toBeInTheDocument()
  await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 1 unread'))
  fireEvent.click(screen.getByRole('link', { name: 'Kanban board' }))
  await screen.findByText('Orion Software')
  expect(review().getByRole('button', { name: 'Awaiting · 1' })).toBeInTheDocument()
  expect(card('Acme Vietnam')).not.toHaveAttribute('data-awaiting')
})
