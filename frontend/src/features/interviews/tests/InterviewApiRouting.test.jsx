import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ApiError, request } from '../../../shared/api/client'

vi.mock('../../../shared/api/client', async importOriginal => ({
  ...await importOriginal(), request: vi.fn(),
}))

const USER = { id: 1, username: 'testuser', fullName: 'Test User' }
const APP = {
  id: 1, companyName: 'Acme Vietnam', jobTitle: 'Developer', status: 'APPLIED',
  platform: 'LINKEDIN', appliedDate: '2026-12-09', createdAt: '2026-12-09T00:00:00Z',
  updatedAt: '2026-12-09T00:00:00Z',
}
const INTERVIEW = {
  id: 5, applicationId: 1, round: 'Technical interview', interviewType: 'ONSITE',
  interviewDate: '2099-12-19', startTime: '14:30', durationMinutes: 60, reminderMinutes: 0,
  color: 'PURPLE', locationOrMeetingUrl: 'Office', skills: ['React'], notes: null,
  lessonsLearned: null, status: 'SCHEDULED',
}

let records
beforeEach(() => {
  vi.stubEnv('VITE_USE_MOCK', 'false')
  vi.stubEnv('VITE_INTERVIEW_API_READY', 'true')
  vi.resetModules()
  localStorage.clear()
  sessionStorage.clear()
  records = [INTERVIEW]
  request.mockReset()
  request.mockImplementation(async (method, path, body) => {
    if (method === 'GET' && path.startsWith('/applications?')) return { items: [APP], total: 1 }
    if (method === 'GET' && path === '/applications/1') return APP
    if (method === 'GET' && path.startsWith('/interviews')) return { items: records }
    if (method === 'PATCH' && path === '/interviews/5') {
      records = [{ ...records[0], ...body }]
      return records[0]
    }
    throw new Error('Unexpected request: ' + method + ' ' + path)
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  localStorage.clear()
  sessionStorage.clear()
  vi.resetModules()
})

async function open(path) {
  const { default: AppRouter } = await import('../../../app/router')
  const { AuthContext } = await import('../../auth/context/AuthContext')
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={{
        user: USER, isAuthenticated: true, isLoading: false, isLoggingOut: false,
        logoutError: '', logout: vi.fn(),
      }}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

describe('CDK-84 opt-in real mode through AppRouter (mocked HTTP client)', () => {
  it('shows linked interviews, opens the detail page and sends only notes on edit', async () => {
    await open('/applications/1')
    const linked = within(await screen.findByRole('region', { name: 'Interviews' }))
    expect(await linked.findByText('1 interview linked to this application.')).toBeInTheDocument()
    fireEvent.click(linked.getByRole('link', { name: 'View details for Technical interview' }))
    expect(await screen.findByRole('heading', { name: 'Technical interview' })).toBeInTheDocument()
    expect(screen.getByText('On-site')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Edit interview' }))
    const form = within(screen.getByRole('dialog', { name: 'Edit interview' }))
    fireEvent.change(form.getByRole('textbox', { name: /^Interview notes/ }), { target: { value: 'Updated notes' } })
    fireEvent.click(form.getByRole('button', { name: 'Save interview' }))
    expect(await screen.findByText('Interview updated.')).toBeInTheDocument()
    expect(screen.getByText('Updated notes')).toBeInTheDocument()
    expect(request).toHaveBeenCalledWith('PATCH', '/interviews/5', { notes: 'Updated notes' })
    expect(localStorage.getItem('careerdock.mock.interviews.' + encodeURIComponent(JSON.stringify(['1','testuser'])))).toBeNull()
  })

  it('shows a retry error rather than an empty list or fallback to mock on backend failure', async () => {
    const original = request.getMockImplementation()
    request.mockImplementation((method, path, body) => {
      if (path === '/interviews') return Promise.reject(new ApiError(503, 'UNAVAILABLE'))
      return original(method, path, body)
    })
    await open('/interviews')
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load your interviews.')
    expect(screen.getByRole('button', { name: 'Add interview' })).toBeDisabled()
    request.mockImplementation(original)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'Upcoming interviews' })).toHaveTextContent('Technical interview')
  })

  it('does not send interview requests when real mode is not opted in', async () => {
    vi.stubEnv('VITE_INTERVIEW_API_READY', 'false')
    await open('/interviews')
    expect(screen.getByText('Interview API integration is not available yet.')).toBeInTheDocument()
    expect(request.mock.calls.some(([, path]) => path.startsWith('/interviews'))).toBe(false)
  })
})
