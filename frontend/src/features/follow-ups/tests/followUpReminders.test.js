import { describe, expect, it } from 'vitest'
import { followUpNotification, formatFollowUpReminder, getDueFollowUpReminders } from '../utils/followUpReminders'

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

  it.each([
    ['On the due date', 1440, '2026-12-20'],
    ['1 day before', 2880, '2026-12-19'],
    ['2 days before', 4320, '2026-12-18'],
    ['1 week before', 11520, '2026-12-13'],
  ])('opens %s at exact 00:00:00.000+07:00 of the day it names', (_label, reminderMinutes, day) => {
    const dayStart = Date.parse(`${day}T00:00:00.000+07:00`)
    expect(due({ ...base, reminderMinutes }, dayStart - 1)).toHaveLength(0)
    expect(due({ ...base, reminderMinutes }, dayStart)).toHaveLength(1)
  })

  it('counts a clock offset back from the end of a whole day', () => {
    const record = { ...base, reminderMinutes: 15 }
    expect(due(record, DUE_END - 15 * 60_000 - 1)).toHaveLength(0)
    expect(due(record, DUE_END - 15 * 60_000)).toHaveLength(1)
    expect(due(record, DUE_END)).toHaveLength(0)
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
    const [moved] = due({ ...base, dueDate: '2026-12-21', reminderMinutes: 11520 }, now)
    expect(first.key).toBe(sameAgain.key)
    expect(moved.key).not.toBe(first.key)
  })

  it('sorts the earliest deadline first', () => {
    const now = DUE_END - 1000
    const reminders = getDueFollowUpReminders([
      { ...base, id: 2, dueDate: '2026-12-21', reminderMinutes: 11520 },
      { ...base, id: 1, reminderMinutes: 1440 },
    ], now)
    expect(reminders.map(reminder => reminder.title)).toHaveLength(2)
    expect(reminders[0].end).toBeLessThan(reminders[1].end)
  })
})

describe('overdue follow-ups', () => {
  const kinds = (record, now) => due(record, now).map(reminder => reminder.kind)
  const pending = { ...base, reminderMinutes: 1440 }
  const NEXT_DAY = Date.parse('2026-12-21T00:00:00.000+07:00')

  it('says nothing until the due day is over', () => {
    expect(kinds(pending, DUE_END - 1)).toEqual(['before'])
    expect(kinds(pending, DUE_END)).toEqual([])
    expect(kinds(pending, DUE_END + 1)).toEqual(['overdue'])
  })

  it('keeps saying it while the task is still pending', () => {
    expect(kinds(pending, NEXT_DAY + 7 * 24 * 60 * 60_000)).toEqual(['overdue'])
  })

  it.each(['COMPLETED', 'CANCELLED'])('drops the alert once the task is %s', status => {
    expect(due({ ...pending, status }, NEXT_DAY)).toHaveLength(0)
  })

  it('respects an opt-out, like every other follow-up alert', () => {
    expect(due({ ...pending, reminderMinutes: 0 }, NEXT_DAY)).toHaveLength(0)
  })

  it('delivers once per due moment, so a reschedule earns a new alert', () => {
    const [first] = due(pending, NEXT_DAY)
    const [again] = due(pending, NEXT_DAY + 60_000)
    const [moved] = due({ ...pending, dueDate: '2026-12-18' }, NEXT_DAY)
    expect(first.key).toBe(again.key)
    expect(moved.key).not.toBe(first.key)
  })

  it('still fires for an appointment whose day has passed', () => {
    const timed = { ...base, dueTime: '14:30', reminderMinutes: 15 }
    expect(kinds(timed, NEXT_DAY)).toEqual(['overdue'])
  })

  it('counts the days late', () => {
    const [reminder] = due(pending, NEXT_DAY)
    expect(formatFollowUpReminder(reminder, NEXT_DAY))
      .toBe('Follow-up overdue by 1 day: Send thank-you email.')

    const later = NEXT_DAY + 2 * 24 * 60 * 60_000
    expect(formatFollowUpReminder(due(pending, later)[0], later))
      .toBe('Follow-up overdue by 3 days: Send thank-you email.')
  })

  it('lets a task happening now jump the queue of tasks already missed', () => {
    const now = Date.parse('2026-12-22T09:00:00+07:00')
    const reminders = getDueFollowUpReminders([
      { ...base, id: 1, dueDate: '2026-12-20', reminderMinutes: 1440 },
      { ...base, id: 2, dueDate: '2026-12-22', reminderMinutes: 1440, title: 'Call the recruiter' },
    ], now)
    expect(reminders.map(reminder => reminder.kind)).toEqual(['before', 'overdue'])
  })
})

describe('notification centre entries', () => {
  it('turns a reminder into an entry the bell can keep', () => {
    const [reminder] = due({ ...base, reminderMinutes: 1440 }, DUE_END - 1000)
    const entry = followUpNotification(reminder, DUE_END - 1000)
    expect(entry.id).toBe(`follow-up-${reminder.key}`)
    expect(entry.kind).toBe('reminder')
    expect(entry.title).toBe('Follow-up reminder')
    expect(entry.meta).toBe('Due 20 Dec 2026')
    expect(entry.target).toEqual({ kind: 'follow-up', id: '1' })
  })

  it('files an overdue task as a warning, not a heads-up', () => {
    const now = Date.parse('2026-12-21T00:00:00.000+07:00')
    const entry = followUpNotification(due({ ...base, reminderMinutes: 1440 }, now)[0], now)
    expect(entry.kind).toBe('warning')
    expect(entry.title).toBe('Follow-up overdue')
  })

  it('names the appointment time when the task has one', () => {
    const appointment = Date.parse('2026-12-20T14:30:00+07:00')
    const timed = { ...base, dueTime: '14:30', reminderMinutes: 15 }
    expect(followUpNotification(due(timed, appointment)[0], appointment).meta)
      .toBe('Due 20 Dec 2026 at 14:30')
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

describe('appointment alerts', () => {
  const APPOINTMENT = Date.parse('2026-12-20T14:30:00+07:00')
  const timed = { ...base, dueTime: '14:30', reminderMinutes: 15 }
  const kinds = (record, now) => due(record, now).map(reminder => reminder.kind)

  it('warns ahead of the appointment, then announces it when it arrives', () => {
    expect(kinds(timed, APPOINTMENT - 16 * 60_000)).toEqual([])
    expect(kinds(timed, APPOINTMENT - 15 * 60_000)).toEqual(['before'])
    expect(kinds(timed, APPOINTMENT - 1)).toEqual(['before'])
    expect(kinds(timed, APPOINTMENT)).toEqual(['due'])
  })

  it('keeps the due alert for an hour so a hidden tab does not miss it', () => {
    expect(kinds(timed, APPOINTMENT + 59 * 60_000)).toEqual(['due'])
    expect(kinds(timed, APPOINTMENT + 60 * 60_000)).toEqual([])
  })

  it('counts back from the appointment, not from the end of the day', () => {
    const [reminder] = due(timed, APPOINTMENT - 60_000)
    expect(reminder.end).toBe(APPOINTMENT)
    expect(reminder.end).toBeLessThan(DUE_END)
  })

  it('delivers the warning and the due alert under different keys', () => {
    const [before] = due(timed, APPOINTMENT - 60_000)
    const [atTime] = due(timed, APPOINTMENT)
    expect(before.key).not.toBe(atTime.key)
    expect(atTime.expiresAt).toBe(APPOINTMENT + 60 * 60_000)
  })

  it('says nothing at all when the user opted out', () => {
    expect(due({ ...timed, reminderMinutes: 0 }, APPOINTMENT)).toHaveLength(0)
  })

  it.each(['COMPLETED', 'CANCELLED'])('never announces a %s appointment', status => {
    expect(due({ ...timed, status }, APPOINTMENT)).toHaveLength(0)
  })

  it('anchors a whole-day offset to exact midnight of the named day, not to the appointment', () => {
    const record = { ...timed, reminderMinutes: 1440 }
    const dayStart = Date.parse('2026-12-20T00:00:00.000+07:00')
    expect(due(record, dayStart - 1)).toHaveLength(0)
    expect(due(record, dayStart)).toHaveLength(1)

    // The window still closes at the appointment, which the due alert takes over.
    const [reminder] = due(record, APPOINTMENT - 1)
    expect(reminder.kind).toBe('before')
    expect(reminder.end).toBe(APPOINTMENT)
  })

  it.each([
    ['On the due date', 1440, '2026-12-20T00:00:00.000+07:00'],
    ['1 day before', 2880, '2026-12-19T00:00:00.000+07:00'],
    ['2 days before', 4320, '2026-12-18T00:00:00.000+07:00'],
    ['1 week before', 11520, '2026-12-13T00:00:00.000+07:00'],
  ])('starts timed appointment %s at exact %s', (_label, reminderMinutes, expectedStart) => {
    const record = { ...base, dueTime: '09:30', reminderMinutes }
    const start = Date.parse(expectedStart)
    expect(due(record, start - 1)).toHaveLength(0)
    expect(kinds(record, start)).toEqual(['before'])
  })

  it('preserves exact cross-midnight minute-based offset (00:03 with 5m -> prev day 23:58)', () => {
    const record = { ...base, dueTime: '00:03', reminderMinutes: 5 }
    const start = Date.parse('2026-12-19T23:58:00.000+07:00')
    expect(due(record, start - 1)).toHaveLength(0)
    expect(kinds(record, start)).toEqual(['before'])
  })

  it('omits zero-width advance reminder for 00:00 due time with reminder 1440 while keeping due alert', () => {
    const record = { ...base, dueTime: '00:00', reminderMinutes: 1440 }
    const midnight = Date.parse('2026-12-20T00:00:00.000+07:00')
    expect(due(record, midnight - 1)).toHaveLength(0)
    expect(kinds(record, midnight)).toEqual(['due'])
    expect(kinds(record, midnight + 59 * 60_000)).toEqual(['due'])
    expect(due(record, midnight + 60 * 60_000)).toHaveLength(0)
  })

  it('accepts every whole-day offset on an appointment too', () => {
    expect(due({ ...timed, reminderMinutes: 11520 }, APPOINTMENT - 60_000)).toHaveLength(1)
    expect(due({ ...timed, reminderMinutes: 2880 }, APPOINTMENT - 60_000)).toHaveLength(1)
  })

  it('treats an unusable time as a whole-day task', () => {
    const broken = { ...base, dueTime: '25:00', reminderMinutes: 1440 }
    const [reminder] = due(broken, DUE_END - 1000)
    expect(reminder.end).toBe(DUE_END)
    expect(reminder.dueTime).toBeNull()
  })

  it('reads in days while the appointment is more than a day away', () => {
    const now = APPOINTMENT - 36 * 60 * 60_000
    const [reminder] = due({ ...timed, reminderMinutes: 2880 }, now)
    expect(formatFollowUpReminder(reminder, now))
      .toBe('Follow-up at 14:30 tomorrow: Send thank-you email.')
  })

  it('reads as a countdown before the appointment and as an alert at the time', () => {
    const [before] = due(timed, APPOINTMENT - 15 * 60_000)
    expect(formatFollowUpReminder(before, APPOINTMENT - 15 * 60_000))
      .toBe('Follow-up at 14:30 in 15 minutes: Send thank-you email.')

    const [atTime] = due(timed, APPOINTMENT)
    expect(formatFollowUpReminder(atTime, APPOINTMENT))
      .toBe('Follow-up due now (14:30): Send thank-you email.')
  })
})
