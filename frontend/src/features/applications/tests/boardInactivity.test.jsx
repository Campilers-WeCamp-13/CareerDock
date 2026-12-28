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

function open() {
  const auth = {
    user: { id: 1, fullName: 'Test User', username: 'testuser', createdAt: '2026-12-13T00:00:00Z' },
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }

  render(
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
