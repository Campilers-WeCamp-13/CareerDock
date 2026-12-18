import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  cleanup,
  render,
  screen,
} from '@testing-library/react'

import { MemoryRouter } from 'react-router-dom'

import AppRouter from '../../../app/router'
import { AuthContext } from '../../auth/context/AuthContext'

function renderApp(authOverrides = {}) {
  const auth = {
    user: {
      id: 1,
      fullName: 'Test User',
      username: 'testuser',
    },
    isAuthenticated: true,
    isLoading: false,
    isLoggingOut: false,
    logoutError: '',
    login: vi.fn(),
    logout: vi.fn(),
    ...authOverrides,
  }

  return render(
    <MemoryRouter initialEntries={['/interviews']}>
      <AuthContext.Provider value={auth}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

afterEach(cleanup)

describe('Interview Routing - CDK-84', () => {
  it('renders interview page for authenticated users', () => {
    renderApp()

    expect(
      screen.getByRole('heading', {
        name: 'Interview schedule',
      })
    ).toBeInTheDocument()
  })

  it('marks the Interviews navigation link as active', () => {
    renderApp()

    expect(
      screen.getByRole('link', {
        name: 'Interviews',
      })
    ).toHaveAttribute('aria-current', 'page')
  })

  it('redirects unauthenticated users to login', async () => {
    renderApp({
      user: null,
      isAuthenticated: false,
    })

    expect(
      await screen.findByRole('heading', {
        name: 'Welcome back!',
      })
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('heading', {
        name: 'Interview schedule',
      })
    ).not.toBeInTheDocument()
  })

  it('waits for authentication before rendering interviews', () => {
    renderApp({
      user: null,
      isAuthenticated: false,
      isLoading: true,
    })

    expect(
      screen.getByText('Checking your session...')
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('heading', {
        name: 'Interview schedule',
      })
    ).not.toBeInTheDocument()
  })
})
