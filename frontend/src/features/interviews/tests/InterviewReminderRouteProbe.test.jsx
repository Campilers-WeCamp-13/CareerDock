import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AppRouter from '../../../app/router'
import { AuthContext } from '../../auth/context/AuthContext'
import { getInterviewScope } from '../services/interviewService'

const user = { id: 1, username: 'testuser', fullName: 'Test User' }
const auth = { user, isAuthenticated: true, isLoading: false, isLoggingOut: false, logoutError: '', logout: vi.fn() }
const key = 'careerdock.mock.interviews.' + getInterviewScope(user)
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-18T08:20:00Z'))
  localStorage.clear()
  sessionStorage.clear()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
})
afterEach(() => {
  cleanup()
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

it('actual router: leaves Interviews before threshold then emits on Applications', async () => {
  localStorage.setItem(key, JSON.stringify([{
    id: 'route-probe', applicationId: 1, round: 'Route probe',
    interviewDate: '2026-12-18', interviewTime: '15:26', status: 'SCHEDULED',
    reminderMinutes: 5, type: 'ONLINE', durationMinutes: 30, color: 'blue', skills: [],
  }]))
  render(<MemoryRouter initialEntries={['/interviews']}>
    <AuthContext.Provider value={auth}><AppRouter /></AuthContext.Provider>
  </MemoryRouter>)
  await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
  expect(screen.queryByText(/Upcoming interview: Route probe/)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Applications' }))
  await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
  expect(screen.getByRole('heading', {name: 'Application tracker'})).toBeInTheDocument()
  await act(async () => { await vi.advanceTimersByTimeAsync(58_000) })
  expect(screen.getByText('Upcoming interview: Route probe starts in 5 minutes.')).toBeInTheDocument()
  await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
  expect(screen.queryByText(/Upcoming interview: Route probe/)).not.toBeInTheDocument()
})
