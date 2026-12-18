import { describe, expect, it } from 'vitest'

import {
  DEFAULT_INTERVIEW_COLOR,
  DEFAULT_INTERVIEW_STATUS,
  DEFAULT_TIME_FORMAT,
  INTERVIEW_COLORS,
  INTERVIEW_DURATIONS,
  INTERVIEW_STATUSES,
  INTERVIEW_TYPES,
  TIME_FORMATS,
} from '../interviewConstants'

import {
  formatInterviewTime,
  getInterviewDateTime,
  getInterviewToday,
  interviewTimeToMinutes,
  isValidInterviewDate,
  parseInterviewTime,
  toInterviewTimestamp,
} from '../utils/interviewDateTime'

describe('Interview options - CDK-84', () => {
  it('defines all PRD options and defaults', () => {
    expect(INTERVIEW_TYPES.map(({ label }) => label))
      .toEqual(['Online', 'On-site', 'Phone'])
    expect(INTERVIEW_STATUSES.map(({ label }) => label))
      .toEqual(['Scheduled', 'Completed', 'Cancelled'])
    expect(INTERVIEW_DURATIONS).toEqual([30, 45, 60, 90, 120])
    expect(INTERVIEW_COLORS.map(({ label }) => label))
      .toEqual(['Blue', 'Green', 'Red', 'Purple', 'Orange', 'Teal', 'Gray'])
    expect(TIME_FORMATS.map(({ value }) => value)).toEqual(['24h', '12h'])
    expect(DEFAULT_INTERVIEW_COLOR).toBe('blue')
    expect(DEFAULT_INTERVIEW_STATUS).toBe('SCHEDULED')
    expect(DEFAULT_TIME_FORMAT).toBe('24h')
  })
})

describe('Interview date/time - CDK-84', () => {
  it.each(['2026-12-17', '2028-02-29', '2000-02-29', '2026-01-01'])(
    'accepts real calendar date %s',
    date => expect(isValidInterviewDate(date)).toBe(true),
  )

  it.each([
    '2026-02-29', '1900-02-29', '2026-04-31', '2026-13-01',
    '2026-00-01', '2026-12-00', '2026-2-01', '0000-01-01', '', null,
  ])('rejects invalid calendar date %s', date => {
    expect(isValidInterviewDate(date)).toBe(false)
  })

  it.each(['00:00', '09:30', '14:30', '23:59'])(
    'accepts 24-hour time %s',
    time => expect(parseInterviewTime(time)).toBe(time),
  )

  it.each(['24:00', '12:60', '9:30', '14:30 PM', '09:30:00', '', null])(
    'rejects invalid 24-hour time %s',
    time => expect(parseInterviewTime(time)).toBeNull(),
  )

  it.each([
    ['12:00 AM', '00:00'],
    ['12:00 PM', '12:00'],
    ['2:30 PM', '14:30'],
    ['09:05 am', '09:05'],
    ['11:59 PM', '23:59'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(parseInterviewTime(input, '12h')).toBe(expected)
  })

  it.each(['00:30 AM', '13:00 PM', '9:60 AM', '9:30', '9:30 XM'])(
    'rejects invalid 12-hour time %s',
    time => expect(parseInterviewTime(time, '12h')).toBeNull(),
  )

  it.each([
    ['00:00', '12:00 AM'],
    ['12:00', '12:00 PM'],
    ['14:30', '2:30 PM'],
    ['23:59', '11:59 PM'],
  ])('formats %s as %s and preserves the instant', (input, expected) => {
    expect(formatInterviewTime(input, '12h')).toBe(expected)
    expect(parseInterviewTime(expected, '12h')).toBe(input)
    expect(formatInterviewTime(input)).toBe(input)
  })

  it('rejects unsupported formats and invalid canonical values', () => {
    expect(parseInterviewTime('09:30', 'other')).toBeNull()
    expect(formatInterviewTime('09:30', 'other')).toBeNull()
    expect(formatInterviewTime('25:00', '12h')).toBeNull()
  })

  it('calculates minutes since midnight without rounding', () => {
    expect(interviewTimeToMinutes('00:00')).toBe(0)
    expect(interviewTimeToMinutes('14:30')).toBe(870)
    expect(interviewTimeToMinutes('11:59 PM', '12h')).toBe(1439)
    expect(interviewTimeToMinutes('24:00')).toBeNull()
  })

  it('converts local GMT+7 interview time to the correct UTC instant', () => {
    const utc = Date.UTC(2026, 11, 17, 7, 30)

    expect(toInterviewTimestamp('2026-12-17', '14:30')).toBe(utc)
    expect(toInterviewTimestamp('2026-12-17', '2:30 PM', '12h')).toBe(utc)
    expect(getInterviewDateTime(utc)).toEqual({
      date: '2026-12-17',
      time: '14:30',
    })
  })

  it('handles midnight in GMT+7 even when UTC is still the previous date', () => {
    const beforeMidnight = Date.UTC(2026, 11, 17, 16, 59)
    const midnight = Date.UTC(2026, 11, 17, 17, 0)

    expect(getInterviewDateTime(beforeMidnight))
      .toEqual({ date: '2026-12-17', time: '23:59' })
    expect(getInterviewDateTime(midnight))
      .toEqual({ date: '2026-12-18', time: '00:00' })
    expect(getInterviewToday(midnight)).toBe('2026-12-18')
    expect(toInterviewTimestamp('2026-12-18', '00:00')).toBe(midnight)
  })

  it('does not silently normalize invalid input into another date or time', () => {
    expect(toInterviewTimestamp('2026-02-30', '14:30')).toBeNull()
    expect(toInterviewTimestamp('2026-12-17', '24:00')).toBeNull()
    expect(getInterviewDateTime(NaN)).toBeNull()
    expect(getInterviewDateTime('2026-12-17')).toBeNull()
    expect(getInterviewDateTime(1e20)).toBeNull()
    expect(getInterviewToday(NaN)).toBeNull()
  })
})
