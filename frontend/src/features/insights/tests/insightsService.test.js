import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getInsights, INSIGHTS_MOCK_MODE } from '../services/insightsService'

// Mock mode is the default in tests, as it is in local development, so this
// runs the whole path the page runs: the three feature stores, the cohort rule,
// and the payload the page reads.
const USER = { id: 1, email: 'tester@example.com' }
const MOCK_APPLICATIONS = 'careerdock.mock.applications'

// The seeded workspace holds five applications, one per stage, the oldest
// applied for on 2026-11-20 - inside 30 days of the date pinned below.
const seedWith = records =>
  localStorage.setItem(MOCK_APPLICATIONS, JSON.stringify(records))

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-10T09:00:00+07:00'))
})

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('insights in mock mode', () => {
  it('is in mock mode unless the real API is switched on', () => {
    expect(INSIGHTS_MOCK_MODE).toBe(true)
  })

  it('answers from the seeded workspace, in the shape the page reads', async () => {
    const insights = await getInsights(USER, '30')

    expect(insights.to).toBe('2026-12-10')
    expect(insights.from).toBe('2026-11-11')
    expect(insights.applications).toBe(5)
    expect(insights.breakdown.pipeline).toEqual({
      APPLIED: 1, IN_PROGRESS: 1, INTERVIEW: 1, OFFER: 1, REJECTED: 1,
    })
    expect(insights.offers).toEqual({ count: 1, percent: 20 })
    expect(insights.awaiting.thresholdDays).toBe(14)
  })

  it('widens the cohort when the range does', async () => {
    seedWith([
      { id: 1, companyName: 'Old Co', jobTitle: 'Analyst', platform: 'TOPCV',
        platformOtherName: null, appliedDate: '2020-01-05', status: 'OFFER' },
      { id: 2, companyName: 'New Co', jobTitle: 'Analyst', platform: 'TOPCV',
        platformOtherName: null, appliedDate: '2026-12-05', status: 'APPLIED' },
    ])

    const narrow = await getInsights(USER, '30')
    expect(narrow.from).toBe('2026-11-11')
    expect(narrow.applications).toBe(1)
    expect(narrow.offers).toEqual({ count: 0, percent: 0 })

    const all = await getInsights(USER, 'all')
    expect(all.from).toBeNull()
    expect(all.applications).toBe(2)
    expect(all.offers).toEqual({ count: 1, percent: 50 })
  })

  it('covers every application in momentum, whatever the range', async () => {
    seedWith([
      { id: 1, companyName: 'Old Co', jobTitle: 'Analyst', platform: 'TOPCV',
        platformOtherName: null, appliedDate: '2020-01-05', status: 'OFFER' },
      { id: 2, companyName: 'New Co', jobTitle: 'Analyst', platform: 'TOPCV',
        platformOtherName: null, appliedDate: '2026-12-05', status: 'APPLIED' },
    ])

    const narrow = await getInsights(USER, '30')
    expect(narrow.applications).toBe(1)
    // Momentum ignores the range, so the 2020 application is still plotted.
    expect(narrow.momentum).toEqual([
      { date: '2020-01-05', count: 1 },
      { date: '2026-12-05', count: 1 },
    ])
  })

  it('reads the platform of each application in the seed', async () => {
    const insights = await getInsights(USER, 'all')
    expect(insights.breakdown.platforms.map(item => item.label)).toContain('LINKEDIN')
    expect(insights.breakdown.platformsTotal)
      .toBe(insights.breakdown.platforms.length)
  })

  it('has no interviews or follow-ups in a fresh workspace', async () => {
    const insights = await getInsights(USER, 'all')
    expect(insights.interviews).toEqual({ count: 0, applications: 0 })
    expect(insights.followUpCompletion).toEqual({ completed: 0, tracked: 0, percent: null })
    expect(insights.breakdown.followUpStatus).toEqual({ OPEN: 0, OVERDUE: 0, COMPLETED: 0 })
  })

  it('refuses to read anything without a user', async () => {
    await expect(getInsights(null, '30')).rejects.toThrow()
  })
})
