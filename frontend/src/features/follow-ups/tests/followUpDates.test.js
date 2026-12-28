import { describe, expect, it } from 'vitest'
import {
  followUpDaysUntilDue,
  followUpDueEnd,
  followUpDueStart,
  formatFollowUpDueLabel,
  getFollowUpToday,
  isFollowUpOverdue,
  isValidFollowUpDate,
} from '../utils/followUpDates'

describe('follow-up date validation', () => {
  it.each(['2026-12-20', '2024-02-29', '2026-01-01', '2026-12-31'])('accepts %s', date => {
    expect(isValidFollowUpDate(date)).toBe(true)
  })

  it.each([
    '2026-02-30', '2026-13-01', '2026-00-10', '2026-12-32',
    '2025-02-29', '2026-1-1', '20261201', '', null, undefined, 42,
  ])('rejects %s', date => {
    expect(isValidFollowUpDate(date)).toBe(false)
  })
})

describe('GMT+7 today', () => {
  it('rolls over at 00:00 GMT+7, not at UTC midnight', () => {
    expect(getFollowUpToday(Date.parse('2026-12-20T16:59:59Z'))).toBe('2026-12-20')
    expect(getFollowUpToday(Date.parse('2026-12-20T17:00:00Z'))).toBe('2026-12-21')
  })

  it.each([NaN, Infinity, '2026-12-20', null])('returns null for %s', value => {
    expect(getFollowUpToday(value)).toBe(null)
  })
})

describe('the bounds of a due day', () => {
  it('starts the due day at 00:00 GMT+7, not at UTC midnight', () => {
    expect(followUpDueStart('2026-12-20')).toBe(Date.parse('2026-12-19T17:00:00.000Z'))
  })

  it('ends the due day at 23:59:59.999 GMT+7', () => {
    expect(followUpDueEnd('2026-12-20')).toBe(Date.parse('2026-12-20T16:59:59.999Z'))
  })

  it('spans exactly one day', () => {
    expect(followUpDueEnd('2026-12-20') - followUpDueStart('2026-12-20')).toBe(86_400_000 - 1)
  })

  it.each([followUpDueStart, followUpDueEnd])('returns null for an invalid date', read => {
    expect(read('2026-02-30')).toBe(null)
  })
})

describe('overdue derivation', () => {
  const now = Date.parse('2026-12-20T03:00:00+07:00')

  it('is not overdue while the due day is still running', () => {
    expect(isFollowUpOverdue({ status: 'PENDING', dueDate: '2026-12-20' }, now)).toBe(false)
  })

  it('is overdue once the due date is before today', () => {
    expect(isFollowUpOverdue({ status: 'PENDING', dueDate: '2026-12-19' }, now)).toBe(true)
  })

  it.each(['COMPLETED', 'CANCELLED'])('never marks a %s task overdue', status => {
    expect(isFollowUpOverdue({ status, dueDate: '2020-01-01' }, now)).toBe(false)
  })

  it.each([null, undefined, { status: 'PENDING', dueDate: 'nope' }])('handles %s safely', record => {
    expect(isFollowUpOverdue(record, now)).toBe(false)
  })
})

describe('due labels', () => {
  const now = Date.parse('2026-12-20T09:00:00+07:00')

  it.each([
    ['2026-12-20', 0, 'Due today'],
    ['2026-12-21', 1, 'Due tomorrow'],
    ['2026-12-25', 5, 'Due in 5 days'],
    ['2026-12-19', -1, 'Overdue by 1 day'],
    ['2026-12-17', -3, 'Overdue by 3 days'],
  ])('describes %s', (dueDate, days, label) => {
    expect(followUpDaysUntilDue(dueDate, now)).toBe(days)
    expect(formatFollowUpDueLabel(dueDate, now)).toBe(label)
  })

  it('falls back when the date is unusable', () => {
    expect(followUpDaysUntilDue('nope', now)).toBe(null)
    expect(formatFollowUpDueLabel('nope', now)).toBe('No due date')
  })
})
