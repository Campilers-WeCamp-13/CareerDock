import { describe, expect, it } from 'vitest'

import { buildSampleWorkspace } from '../dev/sampleWorkspace'
import { computeInsights } from '../../features/insights/utils/insightsCompute'

// The sample exists to make the pages readable, so what it has to prove is
// that every panel has something in it - not that any one number is a
// particular value. These run the real Insights computation over it.

const NOW = Date.parse('2026-12-28T09:00:00+07:00')
const sample = buildSampleWorkspace(NOW)

const insights = (range = '60') => computeInsights({
  applications: sample.applications,
  interviews: sample.interviews,
  followUps: sample.followUps,
  range,
  now: NOW,
})

describe('the sample workspace', () => {
  it('dates everything relative to today, so it never goes stale', () => {
    const later = buildSampleWorkspace(NOW + 30 * 86_400_000)
    expect(later.applications[0].appliedDate)
      .toBe('2027-01-25') // still two days before that day
    expect(sample.applications[0].appliedDate).toBe('2026-12-26')
  })

  it('links every interview and follow-up to an application it has', () => {
    const ids = new Set(sample.applications.map(application => application.id))
    expect(sample.interviews.every(record => ids.has(record.applicationId))).toBe(true)
    expect(sample.followUps.every(record => ids.has(record.applicationId))).toBe(true)
  })

  // An interview dated before its application is dropped by the contract's
  // own rule, which would quietly empty the panel.
  it('never dates an interview before the application was sent', () => {
    const appliedOn = new Map(sample.applications.map(a => [a.id, a.appliedDate]))
    for (const interview of sample.interviews) {
      expect(interview.interviewDate >= appliedOn.get(interview.applicationId)).toBe(true)
    }
  })

  it('fills all five pipeline stages in the default range', () => {
    const { pipeline } = insights().breakdown
    for (const count of Object.values(pipeline)) expect(count).toBeGreaterThan(0)
  })

  // Platforms are one of four codes, so that list is never cut; job titles are
  // free text, so they are what has to overflow for the "Top 8 of N" note.
  it('uses every platform code, and more job titles than the top list holds', () => {
    const { breakdown } = insights()
    expect(breakdown.platforms.map(row => row.label).sort())
      .toEqual(['ITVIEC', 'LINKEDIN', 'OTHER', 'TOPCV'])
    expect(breakdown.positions).toHaveLength(8)
    expect(breakdown.positionsTotal).toBeGreaterThan(8)
  })

  it('fills every interview and follow-up state', () => {
    const { interviewStatus, followUpStatus } = insights().breakdown
    expect(interviewStatus.SCHEDULED).toBeGreaterThan(0)
    expect(interviewStatus.COMPLETED).toBeGreaterThan(0)
    expect(interviewStatus.CANCELLED).toBeGreaterThan(0)
    expect(followUpStatus.OPEN).toBeGreaterThan(0)
    expect(followUpStatus.OVERDUE).toBeGreaterThan(0)
    expect(followUpStatus.COMPLETED).toBeGreaterThan(0)
  })

  it('leaves some applications waiting, so the awaiting tile is not zero', () => {
    expect(insights().awaiting.count).toBeGreaterThan(0)
  })

  it('has offers and follow-ups to divide by, so no rate is a dash', () => {
    const data = insights()
    expect(data.offers.percent).toBeGreaterThan(0)
    expect(data.followUpCompletion.percent).toBeGreaterThan(0)
  })

  // The range picker is pointless if every range answers the same.
  it('grows as the range widens', () => {
    expect(insights('30').applications).toBeLessThan(insights('60').applications)
    expect(insights('60').applications).toBeLessThan(insights('all').applications)
  })

  it('spreads momentum over more than a year, so every grouping has buckets', () => {
    const { momentum } = insights()
    const years = new Set(momentum.map(entry => entry.date.slice(0, 4)))
    const months = new Set(momentum.map(entry => entry.date.slice(0, 7)))
    expect(years.size).toBeGreaterThan(1)
    expect(months.size).toBeGreaterThan(8)
    expect(momentum.filter(entry => entry.date >= '2026-12-15').length).toBeGreaterThan(2)
  })
})
