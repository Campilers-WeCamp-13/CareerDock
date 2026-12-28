import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, Link, useOutletContext } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/context/AuthContext'
import DashboardLayout from '../../../shared/layouts/DashboardLayout'
import { useInterviewReminders } from '../hooks/useInterviewReminders'
import { getInterviewScope, listInterviews } from '../services/interviewService'

const mode = vi.hoisted(() => ({ mock: true, api: false }))
vi.mock('../services/interviewService', async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    get INTERVIEW_MOCK_MODE() { return mode.mock },
    get INTERVIEW_API_ENABLED() { return mode.api },
    listInterviews: vi.fn(actual.listInterviews),
  }
})

const USER = { id: 1, username: 'user1', fullName: 'Test User' }
const OTHER = { id: 2, username: 'user2', fullName: 'Other User' }
const now = Date.parse('2026-12-20T02:55:00Z')
const RECORD = {
  id: 'one', round: 'Technical Interview', interviewDate: '2026-12-20',
  interviewTime: '10:00', status: 'SCHEDULED', reminderMinutes: 5,
}
const MESSAGE = 'Upcoming interview: Technical Interview starts in 5 minutes.'
const storedKey = user => 'careerdock.mock.interviews.' + getInterviewScope(user)
const deliveredKey = user => 'careerdock.interviews.reminders.delivered.' + getInterviewScope(user)
const store = (records, user = USER) => localStorage.setItem(storedKey(user), JSON.stringify(records))
let showToast

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  mode.mock = true
  mode.api = false
  localStorage.clear()
  sessionStorage.clear()
  listInterviews.mockClear()
  showToast = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

function open(overrides = {}) {
  return renderHook(props => useInterviewReminders(props), {
    initialProps: { user: USER, enabled: true, paused: false, showToast, ...overrides },
  })
}

async function flush() {
  await act(async () => {})
}

async function advance(ms) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
}

async function focus() {
  await act(async () => { window.dispatchEvent(new Event('focus')) })
}

describe('Interview reminders in a protected workspace', () => {
  it('delivers a due reminder once despite polling and focus events', async () => {
    store([RECORD])
    open()
    await flush()
    expect(showToast).toHaveBeenCalledExactlyOnceWith(MESSAGE, expect.objectContaining({ title: 'Interview reminder' }))
    await advance(30_000)
    await focus()
    expect(showToast).toHaveBeenCalledTimes(1)
  })

  it('does not show early and detects the reminder threshold', async () => {
    vi.setSystemTime(now - 5_000)
    store([RECORD])
    open()
    await flush()
    expect(showToast).not.toHaveBeenCalled()
    await advance(5_000)
    expect(showToast).toHaveBeenCalledExactlyOnceWith(MESSAGE, expect.objectContaining({ title: 'Interview reminder' }))
  })

  it('does not repeat after unmount and reload in the same tab', async () => {
    store([RECORD])
    const first = open()
    await flush()
    expect(showToast).toHaveBeenCalledTimes(1)
    first.unmount()
    open()
    await flush()
    expect(showToast).toHaveBeenCalledTimes(1)
    expect(JSON.parse(sessionStorage.getItem(deliveredKey(USER)))).toHaveLength(1)
  })

  it('does not deliver while hidden, catches up upon visibility', async () => {
    vi.mocked(Object.getOwnPropertyDescriptor(document, 'visibilityState').get).mockReturnValue('hidden')
    store([RECORD])
    open()
    await advance(15_000)
    expect(showToast).not.toHaveBeenCalled()
    vi.mocked(Object.getOwnPropertyDescriptor(document, 'visibilityState').get).mockReturnValue('visible')
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(showToast).toHaveBeenCalledTimes(1)
  })

  it('does not deliver missed reminders after the interview starts', async () => {
    vi.setSystemTime(now + 300_000)
    store([RECORD])
    open()
    await flush()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('uses the latest schedule after rescheduling', async () => {
    store([RECORD])
    open()
    await flush()
    expect(showToast).toHaveBeenCalledTimes(1)
    store([{ ...RECORD, interviewTime: '10:15' }])
    await advance(5_000)
    expect(showToast).toHaveBeenCalledTimes(1)
    await advance(895_000)
    expect(showToast).toHaveBeenCalledTimes(2)
  })

  it.each([
    [],
    [{ ...RECORD, reminderMinutes: 0 }],
    [{ ...RECORD, status: 'CANCELLED' }],
    [{ ...RECORD, status: 'COMPLETED' }],
  ])('does not emit when an upcoming record was deleted, disabled or closed (%j)', async records => {
    vi.setSystemTime(now - 5_000)
    store([RECORD])
    open()
    await flush()
    store(records)
    await advance(5_000)
    expect(showToast).not.toHaveBeenCalled()
  })

  it('waits while a toast is already visible', async () => {
    store([RECORD])
    const props = { user: USER, enabled: true, paused: true, showToast }
    const view = open({ paused: true })
    await advance(5_000)
    expect(showToast).not.toHaveBeenCalled()
    view.rerender({ ...props, paused: false })
    await flush()
    expect(showToast).toHaveBeenCalledTimes(1)
  })

  it('never reads the mock store in real backend mode', async () => {
    mode.mock = false
    store([RECORD])
    open()
    await advance(10_000)
    expect(listInterviews).not.toHaveBeenCalled()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('polls upcoming server records at a 30-second interval only when explicitly enabled', async () => {
    mode.mock = false
    mode.api = true
    listInterviews.mockResolvedValueOnce([RECORD]).mockResolvedValueOnce([RECORD])
    open()
    await flush()
    expect(listInterviews).toHaveBeenCalledExactlyOnceWith(getInterviewScope(USER), { upcoming: true })
    expect(showToast).toHaveBeenCalledExactlyOnceWith(MESSAGE, expect.objectContaining({ title: 'Interview reminder' }))
    await advance(29_999)
    expect(listInterviews).toHaveBeenCalledTimes(1)
    await advance(1)
    expect(listInterviews).toHaveBeenCalledTimes(2)
    expect(showToast).toHaveBeenCalledTimes(1)
  })

  it('keeps separate delivery state for different authenticated users', async () => {
    store([RECORD])
    store([{ ...RECORD, round: 'Other interview' }], OTHER)
    const view = open()
    await flush()
    expect(showToast).toHaveBeenCalledExactlyOnceWith(MESSAGE, expect.objectContaining({ title: 'Interview reminder' }))
    view.rerender({ user: OTHER, enabled: true, paused: false, showToast })
    await flush()
    expect(showToast).toHaveBeenLastCalledWith('Upcoming interview: Other interview starts in 5 minutes.', expect.any(Object))
    view.rerender({ user: USER, enabled: true, paused: false, showToast })
    await flush()
    expect(showToast).toHaveBeenCalledTimes(2)
  })

  it('cancels pending async results when logout begins', async () => {
    let resolve
    listInterviews.mockImplementationOnce(() => new Promise(done => { resolve = done }))
    const view = open()
    expect(listInterviews).toHaveBeenCalledTimes(1)
    view.rerender({ user: USER, enabled: false, paused: false, showToast })
    await act(async () => { resolve([RECORD]) })
    await advance(10_000)
    expect(showToast).not.toHaveBeenCalled()
    expect(listInterviews).toHaveBeenCalledTimes(1)
  })

  it('does not continue checking after unmount', async () => {
    const view = open()
    await flush()
    expect(listInterviews).toHaveBeenCalledTimes(1)
    view.unmount()
    await advance(10_000)
    await focus()
    expect(listInterviews).toHaveBeenCalledTimes(1)
  })

  it('recovers from a failed read without crashing the page', async () => {
    store([RECORD])
    listInterviews.mockRejectedValueOnce(new Error('Read failed'))
    open()
    await flush()
    expect(showToast).not.toHaveBeenCalled()
    await advance(5_000)
    expect(showToast).toHaveBeenCalledTimes(1)
  })

  it('ignores malformed dedup storage', async () => {
    sessionStorage.setItem(deliveredKey(USER), '{invalid')
    store([RECORD])
    open()
    await flush()
    expect(showToast).toHaveBeenCalledExactlyOnceWith(MESSAGE, expect.objectContaining({ title: 'Interview reminder' }))
  })

  it('deduplicates in memory even if saving delivery state fails', async () => {
    store([RECORD])
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage denied')
    })
    open()
    await flush()
    await advance(10_000)
    expect(showToast).toHaveBeenCalledTimes(1)
  })
})

function Workspace() {
  const { showToast } = useOutletContext()
  return <>
    <button onClick={() => showToast('Saved successfully.')}>Save</button>
    <Link to="/board">Go to board</Link>
  </>
}

describe('Reminder integration with the existing dashboard toast', () => {
  it('queues due reminders one at a time and does not repeat on route navigation', async () => {
    store([RECORD, { ...RECORD, id: 'two', round: 'HR Interview', interviewTime: '10:01', reminderMinutes: 10 }])
    render(
      <MemoryRouter initialEntries={['/applications']}>
        <AuthContext.Provider value={{ user: USER, isAuthenticated: true, logout: vi.fn() }}>
          <Routes>
            <Route element={<DashboardLayout />}>
              <Route path="/applications" element={<Workspace />} />
              <Route path="/board" element={<h1>Board</h1>} />
            </Route>
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    )
    await flush()
    expect(screen.getByText(MESSAGE)).toBeInTheDocument()
    expect(screen.queryByText(/Upcoming interview: HR Interview/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Go to board' }))
    expect(screen.getByRole('heading', { name: 'Board' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    await flush()
    expect(screen.getByText(/Upcoming interview: HR Interview/)).toBeInTheDocument()
    await advance(10_000)
    expect(screen.queryByText(/Upcoming interview:/)).not.toBeInTheDocument()
  })

  it('does not replace an existing CRUD toast', async () => {
    vi.setSystemTime(now - 5_000)
    store([RECORD])
    render(
      <MemoryRouter initialEntries={['/applications']}>
        <AuthContext.Provider value={{ user: USER, isAuthenticated: true, logout: vi.fn() }}>
          <Routes>
            <Route element={<DashboardLayout />}>
              <Route path="/applications" element={<Workspace />} />
            </Route>
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    )
    await flush()
    await advance(3_000)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await advance(2_000)
    expect(screen.getByText('Saved successfully.')).toBeInTheDocument()
    expect(screen.queryByText(/Upcoming interview:/)).not.toBeInTheDocument()
    await advance(3_000)
    expect(screen.getByText(MESSAGE)).toBeInTheDocument()
  })
})
