
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react'

import {
  MemoryRouter,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom'

import { useState } from 'react'

import AuthProvider from './AuthProvider'
import { useAuth } from '../hooks/useAuth'
import ProtectedRoute from '../components/ProtectedRoute'

import {
  login,
  getCurrentUser,
  updateCurrentUser,
  refresh,
  logout,
} from '../services/authService'

import {
  saveSession,
  getSession,
  clearSession,
  setLogoutPending,
  isLogoutPending,
} from '../utils/authSession'

vi.mock('../services/authService', () => ({
  login: vi.fn(),
  getCurrentUser: vi.fn(),
  updateCurrentUser: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
}))

const TEST_USER = {
  id: 1,
  fullName: 'Test User',
  username: 'testuser',
  createdAt: '2026-12-13T00:00:00Z',
}

const LOGIN_VALUES = {
  username: 'testuser',
  password: 'password123',
}

const LOGIN_RESPONSE = {
  message: 'Login successful.',
  accessToken: 'test-access-token',
  tokenType: 'Bearer',
  expiresIn: 900,
}

const REFRESH_RESPONSE = {
  message: 'Token refreshed',
  accessToken: 'refreshed-access-token',
  tokenType: 'Bearer',
  expiresIn: 900,
}

const LOGOUT_RESPONSE = {
  message: 'Logout successful',
}

function unauthorizedError(
  code = 'AUTHENTICATION_REQUIRED'
) {
  return Object.assign(
    new Error('Authentication required'),
    {
      status: 401,
      code,
    }
  )
}

function deferred() {
  let resolve
  let reject

  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })

  return { promise, resolve, reject }
}

// Test component exposing AuthProvider state.
function TestDashboard() {
  const {
    user,
    logout: signOut,
    updateAccount,
    isLoggingOut,
    logoutError,
  } = useAuth()

  return (
    <div>
      <h1>Protected dashboard</h1>

      <p>{user?.fullName}</p>
      <button type="button" onClick={() => updateAccount({ fullName: 'Updated User' }).catch(() => {})}>
        Update account
      </button>

      <button
        type="button"
        onClick={signOut}
        disabled={isLoggingOut}
      >
        {isLoggingOut ? 'Logging out...' : 'Log out'}
      </button>

      {logoutError && (
        <p role="alert">{logoutError}</p>
      )}
    </div>
  )
}

// Test component exposing the login flow.
function TestLogin() {
  const {
    login: signIn,
    isAuthenticated,
    isLoading,
  } = useAuth()

  const [error, setError] = useState('')

  async function handleLogin() {
    setError('')

    try {
      await signIn(LOGIN_VALUES)
    } catch (err) {
      setError(err.message)
    }
  }

  if (isLoading) {
    return (
      <div role="status">
        Checking your session...
      </div>
    )
  }

  if (isAuthenticated) {
    return <Navigate to="/applications" replace />
  }

  return (
    <div>
      <h1>Login page</h1>

      <button
        type="button"
        onClick={handleLogin}
      >
        Sign in
      </button>

      {error && (
        <p role="alert">{error}</p>
      )}
    </div>
  )
}

async function renderApp(path = '/applications') {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <Routes>
            <Route
              path="/login"
              element={<TestLogin />}
            />

            <Route element={<ProtectedRoute />}>
              <Route
                path="/applications"
                element={<TestDashboard />}
              />

              <Route
                path="/board"
                element={<TestDashboard />}
              />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    )
  })
}

async function advanceTime(milliseconds) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds)
  })
}

async function clickButton(name) {
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name })
    )
  })
}

function mockSuccessfulRefresh() {
  vi.mocked(refresh).mockImplementation(async () => {
    const session = saveSession(REFRESH_RESPONSE)

    window.dispatchEvent(
      new Event('careerdock:session-refreshed')
    )

    return session
  })
}

function expectDashboard() {
  expect(
    screen.getByRole('heading', {
      name: 'Protected dashboard',
    })
  ).toBeInTheDocument()
}

function expectLoginPage() {
  expect(
    screen.getByRole('heading', {
      name: 'Login page',
    })
  ).toBeInTheDocument()
}

beforeEach(() => {
  vi.useFakeTimers()

  vi.setSystemTime(
    new Date('2026-12-13T12:00:00Z')
  )

  vi.resetAllMocks()

  sessionStorage.clear()
  setLogoutPending(false)

  vi.mocked(login)
    .mockResolvedValue(LOGIN_RESPONSE)

  vi.mocked(getCurrentUser)
    .mockResolvedValue(TEST_USER)

  // By default, no valid refresh session exists.
  vi.mocked(refresh)
    .mockRejectedValue(unauthorizedError())

  vi.mocked(logout)
    .mockResolvedValue(LOGOUT_RESPONSE)
})

afterEach(() => {
  cleanup()

  vi.clearAllTimers()
  vi.useRealTimers()

  clearSession()
  setLogoutPending(false)

  sessionStorage.clear()
})

describe('AuthProvider integration', () => {
  // AP-01
  it('restores a valid session', async () => {
    saveSession(LOGIN_RESPONSE)

    await renderApp()

    expectDashboard()

    expect(
      screen.getByText('Test User')
    ).toBeInTheDocument()

    expect(getCurrentUser)
      .toHaveBeenCalledTimes(1)

    expect(refresh)
      .not.toHaveBeenCalled()
  })

  // AP-02
  it('keeps the user authenticated before expiration', async () => {
    saveSession(LOGIN_RESPONSE)

    await renderApp()

    await advanceTime(899_000)

    expectDashboard()

    expect(getSession()?.accessToken)
      .toBe('test-access-token')

    expect(refresh)
      .not.toHaveBeenCalled()
  })

  // AP-03
  it('automatically refreshes the access token when it expires', async () => {
    saveSession(LOGIN_RESPONSE)

    mockSuccessfulRefresh()

    await renderApp()

    await advanceTime(900_000)

    expectDashboard()

    expect(refresh)
      .toHaveBeenCalledTimes(1)

    expect(getSession()?.accessToken)
      .toBe('refreshed-access-token')

    expect(getSession()?.expiresAt)
      .toBe(Date.now() + 900_000)

    expect(
      screen.queryByRole('heading', {
        name: 'Login page',
      })
    ).not.toBeInTheDocument()
  })

  // AP-04
  it('redirects to login when an expired session cannot be refreshed during initialization', async () => {
    saveSession(LOGIN_RESPONSE)

    vi.advanceTimersByTime(900_000)

    vi.mocked(refresh).mockRejectedValue(
      unauthorizedError('TOKEN_EXPIRED')
    )

    await renderApp()

    expectLoginPage()

    expect(getSession()).toBeNull()

    expect(refresh)
      .toHaveBeenCalledTimes(1)

    expect(getCurrentUser)
      .not.toHaveBeenCalled()
  })

  // AP-05
  it('redirects an unauthenticated user from the board', async () => {
    await renderApp('/board')

    expectLoginPage()

    expect(refresh)
      .toHaveBeenCalledTimes(1)

    expect(getCurrentUser)
      .not.toHaveBeenCalled()

    expect(getSession()).toBeNull()
  })

  // AP-06
  it('clears the session when the user logs out successfully', async () => {
    saveSession(LOGIN_RESPONSE)

    await renderApp()

    await clickButton('Log out')

    expect(logout)
      .toHaveBeenCalledTimes(1)

    expect(getSession()).toBeNull()

    expect(isLogoutPending()).toBe(false)

    expectLoginPage()

    expect(
      screen.queryByRole('heading', {
        name: 'Protected dashboard',
      })
    ).not.toBeInTheDocument()
  })

  // AP-07
  it('logs out after an unauthorized event', async () => {
    saveSession(LOGIN_RESPONSE)

    await renderApp()

    await act(async () => {
      window.dispatchEvent(
        new Event('careerdock:unauthorized')
      )
    })

    expect(getSession()).toBeNull()

    expectLoginPage()

    expect(logout)
      .not.toHaveBeenCalled()
  })

  // AP-08
  it('clears the session if user restoration fails', async () => {
    saveSession(LOGIN_RESPONSE)

    vi.mocked(getCurrentUser)
      .mockRejectedValueOnce(
        unauthorizedError('INVALID_TOKEN')
      )

    await renderApp()

    expect(getSession()).toBeNull()

    expectLoginPage()

    expect(getCurrentUser)
      .toHaveBeenCalledTimes(1)
  })

  // AP-09
  it('restores authentication through refresh when no access token is stored', async () => {
    mockSuccessfulRefresh()

    expect(getSession()).toBeNull()

    await renderApp()

    expectDashboard()

    expect(refresh)
      .toHaveBeenCalledTimes(1)

    expect(getCurrentUser)
      .toHaveBeenCalledTimes(1)

    expect(getSession()?.accessToken)
      .toBe('refreshed-access-token')

    expect(
      screen.getByText('Test User')
    ).toBeInTheDocument()
  })

  // AP-10
  it('redirects to login when automatic refresh fails with 401', async () => {
    saveSession(LOGIN_RESPONSE)

    vi.mocked(refresh).mockRejectedValue(
      unauthorizedError('TOKEN_EXPIRED')
    )

    await renderApp()

    expectDashboard()

    await advanceTime(900_000)

    expect(refresh)
      .toHaveBeenCalledTimes(1)

    expect(getSession()).toBeNull()

    expectLoginPage()

    expect(
      screen.queryByRole('heading', {
        name: 'Protected dashboard',
      })
    ).not.toBeInTheDocument()
  })

  // AP-11
  it('authenticates the user after successful login', async () => {
    await renderApp('/login')

    expectLoginPage()

    await clickButton('Sign in')

    expect(login)
      .toHaveBeenCalledWith(LOGIN_VALUES)

    expect(getCurrentUser)
      .toHaveBeenCalledTimes(1)

    expect(getSession()?.accessToken)
      .toBe('test-access-token')

    expectDashboard()

    expect(
      screen.getByText('Test User')
    ).toBeInTheDocument()
  })

  // AP-12
  it('keeps the user unauthenticated when login fails', async () => {
    const error = Object.assign(
      new Error('Invalid username or password'),
      {
        status: 401,
        code: 'INVALID_CREDENTIALS',
      }
    )

    vi.mocked(login).mockRejectedValueOnce(error)

    await renderApp('/login')

    await clickButton('Sign in')

    expectLoginPage()

    expect(
      screen.getByRole('alert')
    ).toHaveTextContent(
      'Invalid username or password'
    )

    expect(getSession()).toBeNull()

    expect(getCurrentUser)
      .not.toHaveBeenCalled()

    expect(
      screen.queryByRole('heading', {
        name: 'Protected dashboard',
      })
    ).not.toBeInTheDocument()
  })

  // AP-13
  it('exposes a logout error when the server logout fails', async () => {
    saveSession(LOGIN_RESPONSE)

    vi.mocked(logout).mockRejectedValueOnce(
      new TypeError('Failed to fetch')
    )

    await renderApp()

    await clickButton('Log out')

    expect(logout)
      .toHaveBeenCalledTimes(1)

    expect(getSession()).toBeNull()

    expect(isLogoutPending()).toBe(true)

    expect(
      screen.getByRole('alert')
    ).toHaveTextContent(
      'Unable to complete logout. Please try again.'
    )

    expect(
      screen.getByRole('button', {
        name: 'Log out',
      })
    ).toBeEnabled()

    expect(
      screen.queryByRole('heading', {
        name: 'Login page',
      })
    ).not.toBeInTheDocument()
  })

  // AP-14
  it('allows the user to retry a failed logout', async () => {
    saveSession(LOGIN_RESPONSE)

    vi.mocked(logout)
      .mockRejectedValueOnce(
        new TypeError('Failed to fetch')
      )
      .mockResolvedValueOnce(LOGOUT_RESPONSE)

    await renderApp()

    await clickButton('Log out')

    expect(
      screen.getByRole('alert')
    ).toBeInTheDocument()

    expect(isLogoutPending()).toBe(true)

    await clickButton('Log out')

    expect(logout)
      .toHaveBeenCalledTimes(2)

    expect(getSession()).toBeNull()

    expect(isLogoutPending()).toBe(false)

    expectLoginPage()

    expect(
      screen.queryByRole('alert')
    ).not.toBeInTheDocument()
  })

  // AP-15
  it('does not restore authentication when a pending refresh completes after logout', async () => {
    saveSession(LOGIN_RESPONSE)

    const refreshGate = deferred()

    vi.mocked(refresh)
      .mockReturnValueOnce(refreshGate.promise)

    await renderApp()

    expectDashboard()

    // Access token expires and refresh starts.
    await advanceTime(900_000)

    expect(refresh)
      .toHaveBeenCalledTimes(1)

    // User logs out before refresh completes.
    await clickButton('Log out')

    expect(logout)
      .toHaveBeenCalledTimes(1)

    expectLoginPage()

    expect(getSession()).toBeNull()

    // A stale refresh result reaches the provider.
    await act(async () => {
      refreshGate.resolve({
        accessToken: 'stale-access-token',
        expiresAt: Date.now() + 900_000,
      })

      await refreshGate.promise
    })

    expectLoginPage()

    expect(getSession()).toBeNull()

    expect(
      screen.queryByRole('heading', {
        name: 'Protected dashboard',
      })
    ).not.toBeInTheDocument()
  })
})

describe('CDK-92 account synchronization', () => {
  it('updates the shared user without replacing the token', async () => {
    saveSession(LOGIN_RESPONSE)
    vi.mocked(updateCurrentUser).mockResolvedValue({ ...TEST_USER, fullName: 'Updated User' })
    await renderApp()
    await clickButton('Update account')
    expect(screen.getByText('Updated User')).toBeInTheDocument()
    expect(getSession()?.accessToken).toBe(LOGIN_RESPONSE.accessToken)
  })

  it('ignores a late account response after logout and login', async () => {
    saveSession(LOGIN_RESPONSE)
    const pending = deferred()
    vi.mocked(updateCurrentUser).mockReturnValue(pending.promise)
    await renderApp()
    await clickButton('Update account')
    await clickButton('Log out')
    expectLoginPage()
    await clickButton('Sign in')
    expectDashboard()
    await act(async () => pending.resolve({ ...TEST_USER, fullName: 'Updated User' }))
    expect(screen.getByText('Test User')).toBeInTheDocument()
    expect(screen.queryByText('Updated User')).not.toBeInTheDocument()
  })

  it('suppresses concurrent account writes in the same session', async () => {
    saveSession(LOGIN_RESPONSE)
    const pending = deferred()
    vi.mocked(updateCurrentUser).mockReturnValue(pending.promise)
    await renderApp()
    await clickButton('Update account')
    await clickButton('Update account')
    expect(updateCurrentUser).toHaveBeenCalledTimes(1)
    await act(async () => pending.resolve({ ...TEST_USER, fullName: 'Updated User' }))
    expect(screen.getByText('Updated User')).toBeInTheDocument()
  })
})
