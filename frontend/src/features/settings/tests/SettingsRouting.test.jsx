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

  it('changes both themes and preserves the choice across navigation', async () => {
    renderApp()
    const user = userEvent.setup()
    const appearance = screen.getByRole('region', { name: 'Appearance' })
    const themeGroup = within(appearance).getByRole('group', { name: 'Appearance preference' })
    const light = within(themeGroup).getByRole('button', { name: 'Light theme' })
    const dark = within(themeGroup).getByRole('button', { name: 'Dark theme' })
    expect(light).toHaveAttribute('aria-pressed', 'true')
    await user.click(dark)
    expect(dark).toHaveAttribute('aria-pressed', 'true')
    expect(light).toHaveAttribute('aria-pressed', 'false')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('careerdock.theme')).toBe('dark')

    await user.click(screen.getByRole('link', { name: 'Applications' }))
    await screen.findByText('Acme Vietnam')
    expect(screen.queryByRole('button', { name: 'Dark theme' })).not.toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('dark')
    await user.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Light theme' }))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('careerdock.theme')).toBe('light')
    expect(screen.getByRole('button', { name: 'Light theme' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('initializes from the theme already applied by the document', () => {
    document.documentElement.dataset.theme = 'dark'
    localStorage.setItem('careerdock.theme', 'dark')
    renderApp()
    expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Light theme' })).toHaveAttribute('aria-pressed', 'false')
  })
})
