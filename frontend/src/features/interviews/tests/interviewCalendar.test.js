import { describe, it, expect } from 'vitest'
import {
  addCalendarDays, calendarWeekStart, calendarPeriodDates, shiftCalendarPeriod,
  calendarRangeLabel, calendarMonthCells, calendarYearMonths, calendarSlotTime,
  calendarEventColor, groupCalendarRecords, layoutCalendarDay, isCalendarSlotAvailable,
} from '../utils/interviewCalendar'

const record = (id, time, duration = 60, status = 'SCHEDULED') => ({
  id, interviewDate: '2026-12-17', interviewTime: time, durationMinutes: duration, status,
})

describe('interview calendar dates', () => {
  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2028-02-29', 1, '2028-03-01'],
    ['2027-02-28', 1, '2027-03-01'],
  ])('adds days without local timezone drift: %s', (date, amount, expected) => {
    expect(addCalendarDays(date, amount)).toBe(expected)
  })
  it('starts Monday even at a Sunday or a cross-year boundary', () => {
    expect(calendarWeekStart('2026-12-20')).toBe('2026-12-14')
    expect(calendarWeekStart('2027-01-01')).toBe('2026-12-28')
    expect(calendarPeriodDates('2027-01-01', 'week')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ])
    expect(calendarPeriodDates('2027-01-01', 'day')).toEqual(['2027-01-01'])
  })
  it.each([
    ['2026-12-31', 'day', 1, '2027-01-01'],
    ['2026-12-31', 'week', 1, '2027-01-07'],
    ['2028-01-31', 'month', 1, '2028-02-01'],
    ['2027-01-31', 'month', -1, '2026-12-01'],
    ['2028-02-29', 'year', 1, '2029-01-01'],
    ['2027-05-01', 'year', -1, '2026-01-01'],
  ])('navigates %s in %s view', (anchor, view, amount, expected) => {
    expect(shiftCalendarPeriod(anchor, view, amount)).toBe(expected)
  })
  it('formats ranges deterministically including both years', () => {
    expect(calendarRangeLabel('2027-01-01', 'week')).toBe('28 Dec 2026 – 3 Jan 2027')
    expect(calendarRangeLabel('2027-01-01', 'month')).toBe('January 2027')
    expect(calendarRangeLabel('2027-01-01', 'day')).toBe('Friday, 1 January 2027')
    expect(calendarRangeLabel('2027-01-01', 'year')).toBe('2027')
  })
  it('fills leap month with correctly aligned blank cells', () => {
    const cells = calendarMonthCells('2028-02-29')
    expect(cells[0]).toBeNull()
    expect(cells[1]).toBe('2028-02-01')
    expect(cells.filter(Boolean)).toHaveLength(29)
    expect(cells).toContain('2028-02-29')
    expect(cells.length % 7).toBe(0)
  })
  it('does not show adjacent month records', () => {
    expect(calendarMonthCells('2026-12-17').filter(Boolean)).toHaveLength(31)
    expect(calendarMonthCells('2027-02-17')).not.toContain('2027-03-01')
    expect(calendarYearMonths('2028-02-29')).toHaveLength(12)
    expect(calendarYearMonths('2028-02-29').at(-1)).toBe('2028-12-01')
  })
  it('formats first and last slot', () => {
    expect(calendarSlotTime(0)).toBe('00:00')
    expect(calendarSlotTime(1430)).toBe('23:50')
  })
})

describe('interview calendar records and availability', () => {
  it('groups all statuses by date in chronological order without mutating input', () => {
    const records = [record(1, '14:00'), record(2, '08:00', 60, 'COMPLETED'), { ...record(3, '12:00', 60, 'CANCELLED'), interviewDate: '2026-12-18' }]
    const groups = groupCalendarRecords(records)
    expect(groups.get('2026-12-17').map(item => item.id)).toEqual([2, 1])
    expect(groups.get('2026-12-18').map(item => item.id)).toEqual([3])
    expect(records.map(item => item.id)).toEqual([1, 2, 3])
  })
  it('uses saved color or blue fallback', () => {
    expect(calendarEventColor({ color: 'purple' })).toBe('purple')
    expect(calendarEventColor({})).toBe('blue')
    expect(calendarEventColor({ color: 'invalid' })).toBe('blue')
  })
  it('preserves all overlaps including nested intervals, with adjacent events reusing lanes', () => {
    const events = layoutCalendarDay([
      record(1, '09:00', 120), record(2, '09:30', 30, 'CANCELLED'),
      record(3, '09:45', 30, 'COMPLETED'), record(4, '10:15', 30),
      record(5, '11:00', 60),
    ])
    expect(events.map(({ record: item, lane, lanes }) => [item.id, lane, lanes])).toEqual([
      [1, 0, 3], [2, 1, 3], [3, 2, 3], [4, 1, 3], [5, 0, 1],
    ])
    expect(events[0]).toMatchObject({ start: 540, end: 660 })
  })
  it('includes valid early-morning and late-night events, regardless of status', () => {
    const events = layoutCalendarDay([record(1, '00:00', 30), record(2, '22:00', 90, 'COMPLETED')])
    expect(events.map(({ start, end }) => [start, end])).toEqual([[0, 30], [1320, 1410]])
  })
  it('checks past, boundary, minimum duration, cancelled and occupied slots', () => {
    const now = Date.parse('2026-12-17T10:00:00+07:00')
    const records = [record(1, '10:30', 45), record(2, '13:00', 60, 'CANCELLED'), record(3, '14:00', 60, 'COMPLETED')]
    const available = minutes => isCalendarSlotAvailable('2026-12-17', minutes, records, now)
    expect(available(570)).toBe(false)
    expect(available(600)).toBe(true)
    expect(available(630)).toBe(false)
    expect(available(660)).toBe(false)
    expect(available(690)).toBe(true)
    expect(available(780)).toBe(true)
    expect(available(840)).toBe(false)
    expect(available(1380)).toBe(true)
    expect(available(1410)).toBe(false)
  })
})
