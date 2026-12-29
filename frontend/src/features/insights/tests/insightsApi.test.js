import { describe, expect, it } from 'vitest'
import { fromWire } from '../services/insightsApi'

const PAYLOAD = {
  range: '60',
  from: '2026-10-30',
  to: '2026-12-28',
  applications: 12,
  interviews: { count: 4, applications: 3 },
  offers: { count: 1, percent: 8 },
  followUpCompletion: { completed: 3, tracked: 5, percent: 60 },
  breakdown: {
    pipeline: { APPLIED: 6, IN_PROGRESS: 2, INTERVIEW: 2, REJECTED: 1, OFFER: 1 },
    platforms: [{ label: 'LINKEDIN', count: 7 }],
    positions: [{ label: 'Backend Intern', count: 9 }],
    platformsTotal: 3,
    positionsTotal: 1,
    interviewStatus: { SCHEDULED: 2, COMPLETED: 2, CANCELLED: 0 },
    followUpStatus: { COMPLETED: 3, OVERDUE: 1, OPEN: 1 },
  },
  awaiting: { thresholdDays: 14, count: 2 },
  momentum: [{ date: '2026-12-01', count: 3 }],
}

describe('reading the insights response', () => {
  it('passes a complete payload through unchanged', () => {
    const result = fromWire(PAYLOAD)
    expect(result.applications).toBe(12)
    expect(result.breakdown.pipeline).toEqual(PAYLOAD.breakdown.pipeline)
    expect(result.awaiting).toEqual({ thresholdDays: 14, count: 2 })
    expect(result.momentum).toEqual([{ date: '2026-12-01', count: 3 }])
  })

  it('keeps a null percentage null, so the page can tell it from zero', () => {
    const result = fromWire({
      ...PAYLOAD,
      offers: { count: 0, percent: null },
      followUpCompletion: { completed: 0, tracked: 0, percent: null },
    })
    expect(result.offers.percent).toBeNull()
    expect(result.followUpCompletion.percent).toBeNull()
  })

  it('fills in a stage the response leaves out rather than rendering undefined', () => {
    const result = fromWire({ ...PAYLOAD, breakdown: { ...PAYLOAD.breakdown, pipeline: { APPLIED: 2 } } })
    expect(result.breakdown.pipeline).toEqual({
      APPLIED: 2, IN_PROGRESS: 0, INTERVIEW: 0, OFFER: 0, REJECTED: 0,
    })
  })

  it('drops a breakdown row or a momentum entry that is not usable', () => {
    const result = fromWire({
      ...PAYLOAD,
      breakdown: {
        ...PAYLOAD.breakdown,
        platforms: [{ label: 'LINKEDIN', count: 7 }, { label: 'TopCV' }, { count: 2 }],
      },
      momentum: [{ date: '2026-12-01', count: 3 }, { date: '2026-12-02' }, { count: 1 }],
    })
    expect(result.breakdown.platforms).toEqual([{ label: 'LINKEDIN', count: 7 }])
    expect(result.momentum).toEqual([{ date: '2026-12-01', count: 3 }])
  })

  it('survives a response with the optional blocks missing', () => {
    const result = fromWire({ to: '2026-12-28' })
    expect(result.applications).toBe(0)
    expect(result.breakdown.platforms).toEqual([])
    expect(result.momentum).toEqual([])
    expect(result.from).toBeNull()
  })

  it.each([null, undefined, 'nope', {}, { to: 7 }])('refuses the response %s', payload => {
    expect(() => fromWire(payload)).toThrow('Unexpected insights API response.')
  })
})
