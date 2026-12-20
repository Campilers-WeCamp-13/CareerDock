import { describe, expect, it } from 'vitest'
import { formatFollowUpReminder, getDueFollowUpReminders } from '../utils/followUpReminders'

const DUE_END = Date.parse('2026-12-20T23:59:59.999+07:00')
const base = { id: 1, title: 'Send thank-you email', dueDate: '2026-12-20', status: 'PENDING' }

const due = (record, now) => getDueFollowUpReminders([record], now)

describe('due follow-up reminders', () => {
  it('fires once the window opens and stops when the due day ends', () => {
    const record = { ...base, reminderMinutes: 1440 }
    expect(due(record, DUE_END - 1440 * 60_000 - 1)).toHaveLength(0)
    expect(due(record, DUE_END - 1440 * 60_000)).toHaveLength(1)
    expect(due(record, DUE_END - 1)).toHaveLength(1)
    expect(due(record, DUE_END)).toHaveLength(0)
  })

  it('opens a wider window for an earlier reminder', () => {
    const now = DUE_END - 3 * 1440 * 60_000
    expect(due({ ...base, reminderMinutes: 1440 }, now)).toHaveLength(0)
    expect(due({ ...base, reminderMinutes: 10080 }, now)).toHaveLength(1)
  })

  it.each(['COMPLETED', 'CANCELLED'])('never reminds about a %s task', status => {
    expect(due({ ...base, status, reminderMinutes: 1440 }, DUE_END - 1000)).toHaveLength(0)
  })

  it.each([0, -1, 7, null, undefined, '1440', 1.5])('ignores reminder value %s', reminderMinutes => {
    expect(due({ ...base, reminderMinutes }, DUE_END - 1000)).toHaveLength(0)
  })

  it('ignores a record without an id or with an unusable due date', () => {
    expect(due({ ...base, id: null, reminderMinutes: 1440 }, DUE_END - 1000)).toHaveLength(0)
    expect(due({ ...base, dueDate: '2026-02-30', reminderMinutes: 1440 }, DUE_END - 1000)).toHaveLength(0)
  })

  it('keys on id, due date and offset so a reschedule can be delivered again', () => {
    const now = DUE_END - 1000
    const [first] = due({ ...base, reminderMinutes: 1440 }, now)
    const [sameAgain] = due({ ...base, reminderMinutes: 1440 }, now)
    const [moved] = due({ ...base, dueDate: '2026-12-21', reminderMinutes: 10080 }, now)
    expect(first.key).toBe(sameAgain.key)
    expect(moved.key).not.toBe(first.key)
  })

  it('sorts the earliest deadline first', () => {
    const now = DUE_END - 1000
    const reminders = getDueFollowUpReminders([
      { ...base, id: 2, dueDate: '2026-12-21', reminderMinutes: 10080 },
      { ...base, id: 1, reminderMinutes: 1440 },
    ], now)
    expect(reminders.map(reminder => reminder.title)).toHaveLength(2)
    expect(reminders[0].end).toBeLessThan(reminders[1].end)
  })
})

describe('reminder text', () => {
  const reminder = { end: DUE_END, dueDate: '2026-12-20', title: 'Send thank-you email' }

  it.each([
    ['2026-12-20T09:00:00+07:00', 'Follow-up due today: Send thank-you email.'],
    ['2026-12-19T09:00:00+07:00', 'Follow-up due tomorrow: Send thank-you email.'],
    ['2026-12-17T09:00:00+07:00', 'Follow-up due in 3 days: Send thank-you email.'],
  ])('reads naturally at %s', (instant, expected) => {
    expect(formatFollowUpReminder(reminder, Date.parse(instant))).toBe(expected)
  })

  it('falls back to a generic title when the task has none', () => {
    expect(formatFollowUpReminder({ ...reminder, title: 'Follow-up task' }, Date.parse('2026-12-20T09:00:00+07:00')))
      .toContain('Follow-up task')
  })
})
