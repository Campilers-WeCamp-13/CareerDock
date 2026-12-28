import { describe, expect, it } from 'vitest'
import { formatInterviewReminder, getDueInterviewReminders } from '../utils/interviewReminders'

const start = Date.parse('2026-12-20T03:00:00Z')
const record = {
  id: 'one', round: 'Technical Interview', interviewDate: '2026-12-20',
  interviewTime: '10:00', status: 'SCHEDULED', reminderMinutes: 5,
}

describe('Interview reminder eligibility', () => {
  it('does not deliver before the reminder threshold', () => {
    expect(getDueInterviewReminders([record], start - 300_001)).toEqual([])
  })

  it('delivers exactly at the threshold using GMT+7', () => {
    // toMatchObject, not toEqual: the reminder also carries the fields the
    // notification centre needs (id, date, time), which this test does not police.
    expect(getDueInterviewReminders([record], start - 300_000))
      .toMatchObject([{ key: JSON.stringify(['one', start, 5]), start, round: record.round }])
  })

  it('catches up during the reminder window', () => {
    expect(getDueInterviewReminders([record], start - 1)).toHaveLength(1)
  })

  it.each([0, 1, 60_000])('ignores an interview at/after the start (+%i ms)', offset => {
    expect(getDueInterviewReminders([record], start + offset)).toEqual([])
  })

  it.each([0, undefined, null, '5', 4, -5, 5.5])('ignores disabled or unsupported reminder %s', reminderMinutes => {
    expect(getDueInterviewReminders([{ ...record, reminderMinutes }], start - 60_000)).toEqual([])
  })

  it.each(['COMPLETED', 'CANCELLED', undefined])('ignores status %s', status => {
    expect(getDueInterviewReminders([{ ...record, status }], start - 60_000)).toEqual([])
  })

  it.each([{ interviewDate: '2026-02-30' }, { interviewTime: '25:00' }, { id: null }])('ignores an invalid record %j', override => {
    expect(getDueInterviewReminders([{ ...record, ...override }], start - 60_000)).toEqual([])
  })

  it('handles reminder windows spanning local midnight', () => {
    expect(getDueInterviewReminders([{ ...record, interviewTime: '00:05', reminderMinutes: 15 }], Date.parse('2026-12-19T16:50:00Z')))
      .toHaveLength(1)
  })

  it('orders reminders by nearest interview', () => {
    const later = { ...record, id: 'two', interviewTime: '10:01', reminderMinutes: 15 }
    expect(getDueInterviewReminders([later, record], start - 60_000).map(item => item.round && item.start))
      .toEqual([start, start + 60_000])
  })

  it('changes keys for rescheduling/offset changes but not for title edits', () => {
    const now = start - 60_000
    const key = item => getDueInterviewReminders([item], now)[0].key
    expect(key({ ...record, round: 'New title' })).toBe(key(record))
    expect(key({ ...record, interviewTime: '10:01' })).not.toBe(key(record))
    expect(key({ ...record, reminderMinutes: 10 })).not.toBe(key(record))
  })

  it.each([
    [300_000, '5 minutes'],
    [60_000, '1 minute'],
    [30_000, 'less than a minute'],
    [3_600_000, '1 hour'],
    [5_400_000, '1 hour 30 minutes'],
    [86_400_000, '24 hours'],
  ])('formats the actual remaining duration (%i ms)', (remaining, time) => {
    expect(formatInterviewReminder({ start, round: record.round }, start - remaining))
      .toBe(`Upcoming interview: Technical Interview starts in ${time}.`)
  })
})
