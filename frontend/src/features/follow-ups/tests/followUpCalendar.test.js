import { describe, expect, it } from 'vitest'
import {
  addCalendarDays,
  calendarMonthCells,
  calendarPeriodDates,
  calendarPeriodRange,
  calendarRangeLabel,
  calendarWeekStart,
  calendarYearMonths,
  groupCalendarFollowUps,
  shiftCalendarPeriod,
} from '../utils/followUpCalendar'

describe('calendar arithmetic', () => {
  it('adds days across month and year boundaries', () => {
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addCalendarDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addCalendarDays('2024-02-28', 1)).toBe('2024-02-29')
  })

  it('starts the week on Monday', () => {
    expect(calendarWeekStart('2026-12-20')).toBe('2026-12-14') // a Sunday
    expect(calendarWeekStart('2026-12-14')).toBe('2026-12-14')
  })

  it('lists the dates of a day and a week view', () => {
    expect(calendarPeriodDates('2026-12-20', 'day')).toEqual(['2026-12-20'])
    expect(calendarPeriodDates('2026-12-20', 'week')).toEqual([
      '2026-12-14', '2026-12-15', '2026-12-16',
      '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20',
    ])
    expect(calendarPeriodDates('2026-12-20', 'month')).toEqual([])
  })

  it.each([
    ['day', 1, '2026-12-21'],
    ['day', -1, '2026-12-19'],
    ['week', 1, '2026-12-27'],
    ['month', 1, '2027-01-01'],
    ['month', -1, '2026-11-01'],
    ['year', 1, '2027-01-01'],
  ])('shifts the %s view by %s', (view, amount, expected) => {
    expect(shiftCalendarPeriod('2026-12-20', view, amount)).toBe(expected)
  })

  it('reports the inclusive range each view covers', () => {
    expect(calendarPeriodRange('2026-12-20', 'day')).toEqual({ from: '2026-12-20', to: '2026-12-20' })
    expect(calendarPeriodRange('2026-12-20', 'week')).toEqual({ from: '2026-12-14', to: '2026-12-20' })
    expect(calendarPeriodRange('2026-12-20', 'month')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(calendarPeriodRange('2026-02-10', 'month')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(calendarPeriodRange('2024-02-10', 'month')).toEqual({ from: '2024-02-01', to: '2024-02-29' })
    expect(calendarPeriodRange('2026-12-20', 'year')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })

  it('labels each view', () => {
    expect(calendarRangeLabel('2026-12-20', 'year')).toBe('2026')
    expect(calendarRangeLabel('2026-12-20', 'month')).toBe('December 2026')
    expect(calendarRangeLabel('2026-12-20', 'day')).toContain('December')
    expect(calendarRangeLabel('2026-12-20', 'week')).toContain('–')
  })
})

describe('month and year grids', () => {
  it('pads the month to whole weeks and keeps every day once', () => {
    const cells = calendarMonthCells('2026-12-20')
    expect(cells.length % 7).toBe(0)
    const days = cells.filter(Boolean)
    expect(days).toHaveLength(31)
    expect(days[0]).toBe('2026-12-01')
    expect(days[30]).toBe('2026-12-31')
    expect(new Set(days).size).toBe(31)
  })

  it('does not leak adjacent-month dates into the padding', () => {
    expect(calendarMonthCells('2026-12-20').every(cell => cell === null || cell.startsWith('2026-12'))).toBe(true)
  })

  it('lists twelve month anchors for the year view', () => {
    const months = calendarYearMonths('2026-12-20')
    expect(months).toHaveLength(12)
    expect(months[0]).toBe('2026-01-01')
    expect(months[11]).toBe('2026-12-01')
  })
})

describe('grouping', () => {
  it('groups tasks by due date in chronological order', () => {
    const groups = groupCalendarFollowUps([
      { id: 2, dueDate: '2026-12-21' },
      { id: 1, dueDate: '2026-12-20' },
      { id: 3, dueDate: '2026-12-20' },
    ])
    expect([...groups.keys()]).toEqual(['2026-12-20', '2026-12-21'])
    expect(groups.get('2026-12-20').map(record => record.id)).toEqual([1, 3])
  })
})
