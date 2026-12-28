import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import FollowUpNotifications from '../components/FollowUpNotifications'
import { loadReadReminders, markRemindersRead } from '../utils/followUpNotifications'

const NOW = Date.parse('2026-12-20T09:00:00+07:00')
const SCOPE = 'user-1'
const DUE_END = Date.parse('2026-12-20T23:59:59.999+07:00')

const RECORD = {
  id: 1, applicationId: 1, title: 'Send thank-you email',
  dueDate: '2026-12-20', status: 'PENDING', reminderMinutes: 1440,
}

function renderPanel(records, now = NOW) {
  render(
    <MemoryRouter>
      <FollowUpNotifications records={records} scope={SCOPE} now={now} />
    </MemoryRouter>,
  )
}

const items = () => screen.getAllByRole('listitem')

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('follow-up reminders panel', () => {
  it('says nothing when no reminder is live', () => {
    renderPanel([{ ...RECORD, reminderMinutes: 0 }])
    expect(screen.queryByRole('region', { name: 'Reminders' })).not.toBeInTheDocument()
  })

  it('lists a live reminder as unread, with its own wording', () => {
    renderPanel([RECORD])
    expect(screen.getByRole('heading', { name: /Reminders/ })).toBeInTheDocument()
    expect(screen.getByText('1 new')).toBeInTheDocument()
    expect(screen.getByText('Follow-up due today: Send thank-you email.')).toBeInTheDocument()
    expect(items()[0]).not.toHaveAttribute('data-read')
  })

  it('links each reminder to the task it is about', () => {
    renderPanel([RECORD])
    expect(within(items()[0]).getByRole('link')).toHaveAttribute('href', '/follow-ups/1')
  })

  it('marks one as read and keeps it on the list', async () => {
    renderPanel([RECORD])
    await userEvent.click(screen.getByRole('button', { name: /Mark the reminder for Send thank-you email as read/ }))

    expect(items()[0]).toHaveAttribute('data-read')
    expect(screen.queryByText('1 new')).not.toBeInTheDocument()
    expect(screen.getByText('Follow-up due today: Send thank-you email.')).toBeInTheDocument()
  })

  it('remembers what was read, per browser, until the reminder expires', async () => {
    renderPanel([RECORD])
    await userEvent.click(screen.getByRole('button', { name: /Mark the reminder for Send thank-you email as read/ }))

    const stored = loadReadReminders(SCOPE, NOW)
    expect(stored.size).toBe(1)
    expect([...stored.values()]).toEqual([DUE_END])

    cleanup()
    renderPanel([RECORD])
    expect(items()[0]).toHaveAttribute('data-read')
  })

  it('marks everything as read at once', async () => {
    renderPanel([RECORD, { ...RECORD, id: 2, title: 'Chase the referral' }])
    expect(screen.getByText('2 new')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))

    expect(items().every(item => item.hasAttribute('data-read'))).toBe(true)
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument()
  })

  // A reschedule is a new reminder, so the old marker must not silence it.
  // Both dates sit inside a seven-day window, so only the date changes here.
  it('treats a rescheduled task as unread again', async () => {
    const early = { ...RECORD, dueDate: '2026-12-21', reminderMinutes: 11520 }
    renderPanel([early])
    await userEvent.click(screen.getByRole('button', { name: /Mark the reminder for Send thank-you email as read/ }))
    expect(items()[0]).toHaveAttribute('data-read')
    cleanup()

    renderPanel([{ ...early, dueDate: '2026-12-22' }])
    expect(items()[0]).not.toHaveAttribute('data-read')
  })

  it('drops a marker once its reminder can no longer fire', async () => {
    renderPanel([RECORD])
    await userEvent.click(screen.getByRole('button', { name: /Mark the reminder for Send thank-you email as read/ }))
    cleanup()

    // The next day: the reminder is gone, and so is the marker for it.
    renderPanel([{ ...RECORD, dueDate: '2026-12-25' }], Date.parse('2026-12-21T09:00:00+07:00'))
    expect(loadReadReminders(SCOPE, Date.parse('2026-12-21T09:00:00+07:00')).size).toBe(0)
  })

  it('prunes an expired marker as it writes a new one', () => {
    const stale = new Map([['old', NOW - 1000]])
    const next = markRemindersRead(stale, [{ key: 'new', expiresAt: DUE_END }], NOW)
    expect([...next.keys()]).toEqual(['new'])
  })

  it('shows a reminder for every pending task that has one', () => {
    renderPanel([RECORD, { ...RECORD, id: 2, title: 'Chase the referral', reminderMinutes: 11520 }])
    expect(items()).toHaveLength(2)
    expect(screen.getByText('2 reminders are due now.')).toBeInTheDocument()
  })
})
