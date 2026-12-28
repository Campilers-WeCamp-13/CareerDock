import { describe, expect, it } from 'vitest'
import { formatFollowUpReminder, getDueFollowUpReminders } from '../utils/followUpReminders'

const DUE_END = Date.parse('2026-12-20T23:59:59.999+07:00')
const base = { id: 1, title: 'Send thank-you email', dueDate: '2026-12-20', status: 'PENDING' }

const due = (record, now) => getDueFollowUpReminders([record], now)

describe('due follow-up reminders', () => {
  it('fires once the window opens and stops when the due day ends', () => {
    const record = { ...base, reminderMinutes: 1440 }
    const dayStart = Date.parse('2026-12-20T00:00:00.000+07:00')
    expect(due(record, dayStart - 1)).toHaveLength(0)
    expect(due(record, dayStart)).toHaveLength(1)
    expect(due(record, DUE_END - 1)).toHaveLength(1)
    expect(due(record, DUE_END)).toHaveLength(0)
  })

  it('opens a wider window for an earlier reminder', () => {
    const now = Date.parse('2026-12-17T00:00:00.000+07:00')
    expect(due({ ...base, reminderMinutes: 1440 }, now)).toHaveLength(0)
    expect(due({ ...base, reminderMinutes: 11520 }, now)).toHaveLength(1)
  })

  // Every offset in the contract, pinned to the day its own label names. The
  // stored value counts back from 23:59 on the due date, so an offset of n days
  // is n + 1 days of minutes; getting that wrong opens the week a day late.
  it.each([
    ['On the due date', 1440, '2026-12-20'],
    ['1 day before', 2880, '2026-12-19'],
    ['2 days before', 4320, '2026-12-18'],
    ['3 days before', 5760, '2026-12-17'],
    ['7 days before', 11520, '2026-12-13'],
  ])('opens %s at exact 00:00:00.000+07:00 of the day it names', (_label, reminderMinutes, day) => {
    const dayStart = Date.parse(`${day}T00:00:00.000+07:00`)
    expect(due({ ...base, reminderMinutes }, dayStart - 1)).toHaveLength(0)
    expect(due({ ...base, reminderMinutes }, dayStart)).toHaveLength(1)
  })

  it('always ends the window at the end of the due day', () => {
    for (const reminderMinutes of [1440, 2880, 4320, 5760, 11520]) {
      const [reminder] = due({ ...base, reminderMinutes }, DUE_END - 1000)
      expect(reminder.end).toBe(DUE_END)
      expect(reminder.expiresAt).toBe(DUE_END)
    }
  })

  it.each(['COMPLETED', 'CANCELLED'])('never reminds about a %s task', status => {
    expect(due({ ...base, status, reminderMinutes: 1440 }, DUE_END - 1000)).toHaveLength(0)
  })

  // A minute-scale offset was valid before Sprint 3 dropped the due time; a
  // record still carrying one must not produce an alert of its own.
  it.each([0, -1, 5, 15, 30, 60, 7, 10080, null, undefined, '1440', 1.5])(
    'ignores reminder value %s',
    reminderMinutes => {
      expect(due({ ...base, reminderMinutes }, DUE_END - 1000)).toHaveLength(0)
    },
  )

  it('ignores a time left on the record and reminds about the day', () => {
    const [reminder] = due({ ...base, dueTime: '14:30', reminderMinutes: 1440 }, DUE_END - 1000)
    expect(reminder.end).toBe(DUE_END)
    expect(reminder.dueTime).toBeUndefined()
    expect(formatFollowUpReminder(reminder, DUE_END - 1000))
      .toBe('Follow-up due today: Send thank-you email.')
  })

  it('ignores a record without an id or with an unusable due date', () => {
    expect(due({ ...base, id: null, reminderMinutes: 1440 }, DUE_END - 1000)).toHaveLength(0)
    expect(due({ ...base, dueDate: '2026-02-30', reminderMinutes: 1440 }, DUE_END - 1000)).toHaveLength(0)
  })

  it('keys on id, due date and offset so a reschedule can be delivered again', () => {
    const now = DUE_END - 1000
    const [first] = due({ ...base, reminderMinutes: 1440 }, now)
    const [sameAgain] = due({ ...base, reminderMinutes: 1440 }, now)
    const [moved] = due({ ...base, dueDate: '2026-12-21', reminderMinutes: 11520 }, now)
    const [reselected] = due({ ...base, reminderMinutes: 2880 }, now)
    expect(first.key).toBe(sameAgain.key)
    expect(moved.key).not.toBe(first.key)
    expect(reselected.key).not.toBe(first.key)
  })

  it('sorts the earliest deadline first', () => {
    const now = DUE_END - 1000
    const reminders = getDueFollowUpReminders([
      { ...base, id: 2, dueDate: '2026-12-21', reminderMinutes: 11520 },
      { ...base, id: 1, reminderMinutes: 1440 },
    ], now)
    expect(reminders).toHaveLength(2)
    expect(reminders[0].end).toBeLessThan(reminders[1].end)
  })
})

describe('reminder text', () => {
  const reminder = { end: DUE_END, dueDate: '2026-12-20', title: 'Send thank-you email' }

  it.each([
    ['2026-12-20T09:00:00+07:00', 'Follow-up due today: Send thank-you email.'],
    ['2026-12-19T09:00:00+07:00', 'Follow-up due tomorrow: Send thank-you email.'],
    ['2026-12-17T09:00:00+07:00', 'Follow-up due in 3 days: Send thank-you email.'],
    ['2026-12-13T09:00:00+07:00', 'Follow-up due in 7 days: Send thank-you email.'],
  ])('reads naturally at %s', (instant, expected) => {
    expect(formatFollowUpReminder(reminder, Date.parse(instant))).toBe(expected)
  })

  it('falls back to a generic title when the task has none', () => {
    const [reminder] = due({ ...base, title: '   ', reminderMinutes: 1440 }, DUE_END - 1000)
    expect(reminder.title).toBe('Follow-up task')
  })
})
