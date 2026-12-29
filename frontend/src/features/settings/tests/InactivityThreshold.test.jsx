import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from '../../../app/router'
import { AuthContext } from '../../auth/context/AuthContext'
import { readInactivityThreshold } from '../../../shared/settings/inactivityThreshold'
import { buildAccountScope } from '../../../shared/account/accountScope'

// Where the Kanban board's "Configure threshold" link lands (AC-KANB-02).
const USER = { id: 1, fullName: 'Test User', email: 'testuser@example.com' }
const SCOPE = buildAccountScope(USER.id, USER.email)

beforeEach(() => {
  localStorage.clear()
})

afterEach(cleanup)

function open() {
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <AuthContext.Provider value={{
        user: USER, isAuthenticated: true, isLoading: false, isLoggingOut: false,
        logoutError: '', logout: vi.fn(), updateAccount: vi.fn(),
      }}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

const panel = () => within(screen.getByRole('region', { name: 'Notifications' }))
const field = () => panel().getByRole('spinbutton', { name: /inactive for/ })
const panel = () => within(screen.getByRole('region', { name: 'Notification preferences' }))
const field = () => panel().getByRole('spinbutton', { name: 'Inactivity threshold in days' })

test('offers the contract default and says what the alert is for', () => {
  open()
  expect(field()).toHaveValue(14)
  expect(panel().getByText(/no recorded status change for 14 days/)).toBeInTheDocument()
  expect(panel().getByText(/This is an inactivity\s+warning, not a rejection\./))
  expect(panel().getByText(/no status update for 14 days/)).toBeInTheDocument()
  expect(panel().getByText(/This is an inactivity warning, not an automatic rejection decision\./))
    .toBeInTheDocument()
})

test('keeps a new threshold and updates the example with it', async () => {
  const user = open()

  await user.clear(field())
  await user.type(field(), '30')
  await user.click(panel().getByRole('button', { name: 'Save' }))

  expect(readInactivityThreshold(SCOPE)).toBe(30)
  expect(panel().getByText(/no recorded status change for 30 days/)).toBeInTheDocument()
  expect(panel().getByText(/no status update for 30 days/)).toBeInTheDocument()
})

test('reads one day back in the singular', async () => {
  const user = open()

  await user.clear(field())
  await user.type(field(), '1')
  await user.click(panel().getByRole('button', { name: 'Save' }))

  expect(panel().getByText(/no recorded status change for 1 day\./)).toBeInTheDocument()
  expect(panel().getByText(/no status update for 1 day\./)).toBeInTheDocument()
})

test('names a value outside the bounds instead of rounding it away', async () => {
  const user = open()

  await user.clear(field())
  await user.type(field(), '400')
  await user.click(panel().getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert'))
    .toHaveTextContent('Enter a whole number between 1 and 365 days.')
  expect(field()).toHaveAttribute('aria-invalid', 'true')
  // Nothing was stored, so the board still measures against the old number.
  expect(readInactivityThreshold(SCOPE)).toBe(14)
  expect(panel().getByText(/no recorded status change for 14 days/)).toBeInTheDocument()
  expect(panel().getByText(/no status update for 14 days/)).toBeInTheDocument()
})

test('shows the value this account saved earlier, not another account\'s', () => {
  localStorage.setItem(`careerdock.settings.inactivity-threshold.${SCOPE}`, '21')
  localStorage.setItem(
    `careerdock.settings.inactivity-threshold.${buildAccountScope(2, 'other@example.com')}`, '60',
  )
  open()
  expect(field()).toHaveValue(21)
})
