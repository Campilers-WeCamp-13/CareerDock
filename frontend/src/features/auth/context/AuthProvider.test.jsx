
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
  Route,
  Routes,
} from 'react-router-dom'

import AuthProvider from './AuthProvider'
import { useAuth } from '../hooks/useAuth'
import ProtectedRoute from '../components/ProtectedRoute'

import {
  login,
  getCurrentUser,
} from '../services/authService'

import {
  saveSession,
  getSession,
} from '../utils/authSession'

vi.mock('../services/authService', () => ({
  login: vi.fn(),
  getCurrentUser: vi.fn(),
}))

const TEST_USER = {
  id: 1,
  fullName: 'Test User',
  username: 'testuser',
  createdAt: '2026-12-13T00:00:00Z',
}

const LOGIN_RESPONSE = {
  message: 'Login successful.',
  accessToken: 'test-access-token',
  tokenType: 'Bearer',
  expiresIn: 900,
}

function TestDashboard() {
  const { user, logout } = useAuth()

  return (
    <div>
      <h1>Protected dashboard</h1>
      <p>{user?.fullName}</p>

      <button type="button" onClick={logout}>
        Log out
      </button>
    </div>
  )
}

function TestLogin() {
  const { login: signIn } = useAuth()

  return (
    <div>
      <h1>Login page</h1>

      <button
        type="button"
        onClick={() =>
          signIn({
            username: 'testuser',
            password: 'password123',
          })
        }
      >
        Sign in
      </button>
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

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(
    new Date('2026-12-13T12:00:00Z')
  )

  vi.resetAllMocks()
  sessionStorage.clear()

  vi.mocked(login).mockResolvedValue(LOGIN_RESPONSE)

  vi.mocked(getCurrentUser)
    .mockResolvedValue(TEST_USER)
})

afterEach(() => {
  cleanup()
  vi.clearAllTimers()
  vi.useRealTimers()
  sessionStorage.clear()
})

describe('AuthProvider integration', () => {
  it('restores a valid session', async () => {
    saveSession(LOGIN_RESPONSE)

    await renderApp()

    expect(
      screen.getByRole('heading', {
        name: 'Protected dashboard',
      })
    ).toBeInTheDocument()

    expect(
      screen.getByText('Test User')
    ).toBeInTheDocument()

    expect(getCurrentUser).toHaveBeenCalled()
  })

  it('keeps the user authenticated before expiration', async () => {
    saveSession(LOGIN_RESPONSE)

    await renderApp()

    await advanceTime(899_000)

    expect(
      screen.getByRole('heading', {
        name: 'Protected dashboard',
      })
    ).toBeInTheDocument()

    expect(getSession()).not.toBeNull()
  })

  it('automatically logs out when the token expires', async () => {
    saveSession(LOGIN_RESPONSE)

    await renderApp()

    await advanceTime(900_000)

    expect(
      screen.getByRole('heading', {
        name: 'Login page',
      })
    ).toBeInTheDocument()

    expect(getSession()).toBeNull()

    expect(
      screen.queryByRole('heading', {
        name: 'Protected dashboard',
      })
    ).not.toBeInTheDocument()
  })

  it('rejects an expired session during initialization', async () => {
    saveSession(LOGIN_RESPONSE)

    vi.advanceTimersByTime(900_000)

    await renderApp()

    expect(
      screen.getByRole('heading', {
        name: 'Login page',
      })
    ).toBeInTheDocument()

    expect(getSession()).toBeNull()

    expect(getCurrentUser).not.toHaveBeenCalled()
  })

  it('redirects an unauthenticated user from the board', async () => {
    await renderApp('/board')

    expect(
      screen.getByRole('heading', {
        name: 'Login page',
      })
    ).toBeInTheDocument()
  })

  it('clears the session when the user logs out', async () => {
    saveSession(LOGIN_RESPONSE)

    await renderApp()

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: 'Log out',
        })
      )
    })

    expect(getSession()).toBeNull()

    expect(
      screen.getByRole('heading', {
        name: 'Login page',
      })
    ).toBeInTheDocument()
  })

  it('logs out after an unauthorized event', async () => {
    saveSession(LOGIN_RESPONSE)

    await renderApp()

    await act(async () => {
      window.dispatchEvent(
        new Event('careerdock:unauthorized')
      )
    })

    expect(getSession()).toBeNull()

    expect(
      screen.getByRole('heading', {
        name: 'Login page',
      })
    ).toBeInTheDocument()
  })

  it('clears the session if user restoration fails', async () => {
    saveSession(LOGIN_RESPONSE)

    vi.mocked(getCurrentUser)
      .mockRejectedValueOnce(
        new Error('Invalid token')
      )

    await renderApp()

    expect(getSession()).toBeNull()

    expect(
      screen.getByRole('heading', {
        name: 'Login page',
      })
    ).toBeInTheDocument()
  })
})
