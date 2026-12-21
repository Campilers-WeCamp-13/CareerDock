import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toTimelinePayload, validateTimelineDates } from '../utils/applicationValidation'

const valid = {
  appliedDate: '2026-12-01',
  inProgressDate: '',
  interviewDate: '',
  offerDate: '',
}
const check = changes => validateTimelineDates({ ...valid, ...changes })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 11, 6, 0))
})
afterEach(() => vi.useRealTimers())

describe('timeline date validation', () => {
  it('accepts the applied date on its own', () => {
    expect(check({})).toEqual({})
  })

  it('accepts milestones on or after the applied date', () => {
    expect(check({
      inProgressDate: '2026-12-01', interviewDate: '2026-12-05', offerDate: '2026-12-10',
    })).toEqual({})
  })

  it('requires the applied date', () => {
    expect(check({ appliedDate: '' })).toEqual({ appliedDate: 'Applied date is required.' })
  })

  it('rejects an applied date in the future', () => {
    expect(check({ appliedDate: '2026-12-12' }).appliedDate)
      .toBe('Applied date cannot be in the future.')
  })

  it('rejects a milestone before the applied date', () => {
    expect(check({ interviewDate: '2026-11-30' }).interviewDate)
      .toBe('Interview date cannot be before the applied date.')
  })

  it('rejects a milestone that is not a real calendar date', () => {
    expect(check({ offerDate: '2026-02-31' }).offerDate).toBe('Enter a valid offer date.')
  })

  it('allows a milestone in the future: a date can be scheduled ahead', () => {
    expect(check({ interviewDate: '2027-01-05' })).toEqual({})
  })

  it('reports every bad field at once', () => {
    expect(Object.keys(check({ appliedDate: '', inProgressDate: 'nope', offerDate: 'nope' })))
      .toEqual(['appliedDate', 'inProgressDate', 'offerDate'])
  })
})

describe('timeline payload', () => {
  it('sends only the four dates and clears empty milestones', () => {
    expect(toTimelinePayload({ ...valid, interviewDate: '2026-12-05', notes: 'ignored' }))
      .toEqual({
        appliedDate: '2026-12-01',
        inProgressDate: null,
        interviewDate: '2026-12-05',
        offerDate: null,
      })
  })
})
