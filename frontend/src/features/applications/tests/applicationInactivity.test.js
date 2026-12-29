import { describe, expect, it } from 'vitest'
import { DEFAULT_INACTIVITY_THRESHOLD_DAYS } from '../constants'
import {
  applicationActivityDate,
  applicationInactiveDays,
  applicationToday,
  awaitingApplications,
  formatInactivityWarning,
  inactivityNotification,
  isApplicationAwaiting,
  normalizeInactivityThreshold,
} from '../utils/applicationInactivity'

const TODAY = '2026-12-28'

const application = (over = {}) => ({
  id: 1,
  companyName: 'Acme Vietnam',
  jobTitle: 'Junior Business Analyst',
  appliedDate: '2026-12-01',
  status: 'APPLIED',
  statusUpdatedAt: null,
  ...over,
})

describe('the day the clock counts from', () => {
  it('uses the last status change when there is one', () => {
    const record = application({ statusUpdatedAt: '2026-12-20T09:00:00+07:00' })
    expect(applicationActivityDate(record)).toBe('2026-12-20')
    expect(applicationInactiveDays(record, TODAY)).toBe(8)
  })

  it('falls back to the applied date when the status has never moved', () => {
    expect(applicationActivityDate(application())).toBe('2026-12-01')
    expect(applicationInactiveDays(application(), TODAY)).toBe(27)
  })

  it('reads the timestamp in GMT+7, not in UTC', () => {
    // 20 Dec 18:00 UTC is already the 21st in Vietnam, so the clock starts a
    // day later than a naive UTC read would say.
    const record = application({ statusUpdatedAt: '2026-12-20T18:00:00Z' })
    expect(applicationActivityDate(record)).toBe('2026-12-21')
  })

  it('ignores an unusable timestamp and an unusable applied date', () => {
    expect(applicationActivityDate(application({ statusUpdatedAt: 'later' }))).toBe('2026-12-01')
    expect(applicationActivityDate(application({ appliedDate: '2026-02-30' }))).toBeNull()
    expect(applicationInactiveDays(application({ appliedDate: null }), TODAY)).toBeNull()
  })

  it('never reports a negative wait for a date in the future', () => {
    expect(applicationInactiveDays(application({ appliedDate: '2027-01-05' }), TODAY)).toBe(0)
  })

  it('reads today on the fixed GMT+7 calendar', () => {
    // 22:00 UTC on the 27th is 05:00 on the 28th in Vietnam.
    expect(applicationToday(Date.parse('2026-12-27T22:00:00Z'))).toBe('2026-12-28')
    expect(applicationToday(Number.NaN)).toBeNull()
  })
})

describe('what counts as awaiting', () => {
  it('fires on the threshold day, not before it', () => {
    const since = '2026-12-14'
    expect(applicationInactiveDays(application({ appliedDate: since }), TODAY)).toBe(14)
    expect(isApplicationAwaiting(application({ appliedDate: since }), 14, TODAY)).toBe(true)
    expect(isApplicationAwaiting(application({ appliedDate: '2026-12-15' }), 14, TODAY)).toBe(false)
  })

  it.each(['APPLIED', 'IN_PROGRESS', 'INTERVIEW'])('watches an open %s application', status => {
    expect(isApplicationAwaiting(application({ status }), 14, TODAY)).toBe(true)
  })

  it.each(['REJECTED', 'OFFER'])('leaves a finished %s application alone', status => {
    // A rejection is an answer and an offer is a result: neither is waiting.
    expect(isApplicationAwaiting(application({ status }), 14, TODAY)).toBe(false)
  })

  it('stops the moment the status moves', () => {
    const moved = application({ statusUpdatedAt: `${TODAY}T09:00:00+07:00` })
    expect(isApplicationAwaiting(moved, 14, TODAY)).toBe(false)
  })

  it('falls back to the contract default for a threshold out of bounds', () => {
    expect(normalizeInactivityThreshold(30)).toBe(30)
    expect(normalizeInactivityThreshold(1)).toBe(1)
    expect(normalizeInactivityThreshold(365)).toBe(365)
    for (const bad of [0, 366, -5, 1.5, '14', null, undefined, Number.NaN]) {
      expect(normalizeInactivityThreshold(bad)).toBe(DEFAULT_INACTIVITY_THRESHOLD_DAYS)
    }
  })
})

describe('the awaiting list', () => {
  it('puts the longest wait first and leaves the rest out', () => {
    const records = [
      application({ id: 1, appliedDate: '2026-12-10' }),
      application({ id: 2, appliedDate: '2026-12-01' }),
      application({ id: 3, appliedDate: '2026-12-27' }),
      application({ id: 4, appliedDate: '2026-11-01', status: 'REJECTED' }),
    ]
    expect(awaitingApplications(records, 14, TODAY).map(record => record.id)).toEqual([2, 1])
  })

  it('tolerates a missing list', () => {
    expect(awaitingApplications(undefined, 14, TODAY)).toEqual([])
  })
})

describe('what the warning says', () => {
  it('names the record and the number of days', () => {
    const warning = formatInactivityWarning(application(), TODAY)
    expect(warning.days).toBe(27)
    expect(warning.tag).toBe('Awaiting update · 27d')
    expect(warning.body).toBe(
      'Junior Business Analyst at Acme Vietnam has no recorded status change for 27 days.',
    )
  })

  it('says day, not days, after exactly one', () => {
    const warning = formatInactivityWarning(application({ appliedDate: '2026-12-27' }), TODAY)
    expect(warning.body).toContain('for 1 day.')
    expect(warning.meta).toBe('1 day without an update')
  })

  it('keys the notification on the day the clock counts from', () => {
    const quiet = inactivityNotification(application(), TODAY)
    expect(quiet.id).toBe('application-1-awaiting-2026-12-01')
    expect(quiet.kind).toBe('warning')
    expect(quiet.target).toEqual({ kind: 'application', id: 1 })

    // A status change retires that id, so a later stall is a new alert.
    const moved = inactivityNotification(
      application({ statusUpdatedAt: '2026-12-10T09:00:00+07:00' }),
      TODAY,
    )
    expect(moved.id).not.toBe(quiet.id)
  })

  it('says nothing about a record with no usable date', () => {
    expect(formatInactivityWarning(application({ appliedDate: null }), TODAY)).toBeNull()
    expect(inactivityNotification(application({ appliedDate: null }), TODAY)).toBeNull()
  })
})
