import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from '../../../app/router'
import { AuthContext } from '../../auth/context/AuthContext'

function renderApp(path = '/settings', overrides = {}) {
  const auth = {
    user: { id: 1, fullName: 'Test User', email: 'testuser@example.com' },
    isAuthenticated: true,
    isLoading: false,
    isLoggingOut: false,
    logoutError: '',
    login: vi.fn(),
    logout: vi.fn(),
    ...overrides,
  }

  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={auth}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

let initialTheme
let savedTheme

beforeEach(() => {
  initialTheme = document.documentElement.dataset.theme
  savedTheme = localStorage.getItem('careerdock.theme')
  document.documentElement.dataset.theme = 'light'
  localStorage.removeItem('careerdock.theme')
})

afterEach(() => {
  cleanup()
  if (initialTheme === undefined) delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = initialTheme
  if (savedTheme === null) localStorage.removeItem('careerdock.theme')
  else localStorage.setItem('careerdock.theme', savedTheme)
})

describe('Settings routing - CDK-92', () => {
  it('renders the protected page with an active sidebar link', () => {
    renderApp()
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Notification preferences' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Applications' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Kanban board' })).toBeInTheDocument()
  })

  it('navigates to settings from the existing dashboard', async () => {
    renderApp('/applications')
    await screen.findByText('Acme Vietnam')
    const user = userEvent.setup()
    await user.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  })

  it('redirects guests to login without exposing settings', async () => {
    renderApp('/settings', { user: null, isAuthenticated: false })
    expect(await screen.findByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Settings' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
  })

  it('waits for session restoration before rendering settings', () => {
    renderApp('/settings', { user: null, isAuthenticated: false, isLoading: true })
    expect(screen.getByText('Checking your session...')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Settings' })).not.toBeInTheDocument()
  })
})

describe('Settings appearance - CDK-92', () => {
  it('places Settings in the sidebar account group, not main navigation', () => {
    renderApp()
    const account = screen.getByRole('group', { name: 'Account' })
    expect(within(account).getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
    expect(within(account).getByRole('button', { name: 'Log out' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Main' })).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
  })

  it('shows the signed-in profile in the Account card', () => {
    renderApp()
    const account = screen.getByRole('region', { name: 'Account' })
    expect(within(account).getByText('Full name')).toBeInTheDocument()
    expect(within(account).getByText('Test User')).toBeInTheDocument()
    expect(within(account).getByText('Email address')).toBeInTheDocument()
    expect(within(account).getByText('testuser@example.com')).toBeInTheDocument()
    expect(within(account).getByText('Your current signed-in profile.')).toBeInTheDocument()
  })

  it('keeps one global theme toggle available across protected pages, including Settings', async () => {
    renderApp()
    const user = userEvent.setup()
    const tools = screen.getByRole('group', { name: 'Workspace controls' })
    expect(screen.queryByRole('region', { name: 'Appearance' })).not.toBeInTheDocument()
    expect(within(tools).getAllByRole('button', { name: /Switch to (light|dark) mode/ })).toHaveLength(1)
    expect(within(tools).getByRole('button', { name: /^Notifications/ })).toBeInTheDocument()

    await user.click(within(tools).getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('careerdock.theme')).toBe('dark')
    expect(within(tools).getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Applications' }))
    await screen.findByText('Acme Vietnam')
    expect(screen.getByRole('group', { name: 'Workspace controls' })).toBe(tools)
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('careerdock.theme')).toBe('light')
    await user.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument()

    for (const [link, heading] of [['Interviews', 'Interview schedule'], ['Follow-ups', 'Follow-up tasks']]) {
      await user.click(screen.getByRole('link', { name: link }))
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'Workspace controls' })).toBe(tools)
      expect(within(tools).getAllByRole('button', { name: /Switch to (light|dark) mode/ })).toHaveLength(1)
      expect(within(tools).getByRole('button', { name: /^Notifications/ })).toBeInTheDocument()
    }
  })

  it('initializes the global icon from the theme already applied by the document', () => {
    document.documentElement.dataset.theme = 'dark'
    localStorage.setItem('careerdock.theme', 'dark')
    renderApp()
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Switch to dark mode' })).not.toBeInTheDocument()
  })

  it('keeps the guest theme control and does not mount the dashboard tools on login', async () => {
    renderApp('/settings', { user: null, isAuthenticated: false })
    await screen.findByRole('heading', { name: 'Welcome back!' })
    expect(screen.queryByRole('group', { name: 'Workspace controls' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Switch to (light|dark) mode/ })).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Make every application move you closer.' })).toBeInTheDocument()
    expect(screen.getByText('CareerDock', { exact: true })).toBeInTheDocument()
    expect(screen.queryByText(/demo account/i)).not.toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('careerdock.theme')).toBe('dark')
    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('careerdock.theme')).toBe('light')
  })
})
