import { describe, expect, it } from 'vitest'
import {
  TIMELINE_STAGES,
  getStatusTimeline,
  isRejected,
  timelineProgress,
} from '../utils/statusTimeline'

const base = {
  appliedDate: '2026-12-01',
  inProgressDate: null,
  interviewDate: null,
  offerDate: null,
  status: 'APPLIED',
}

const states = application => getStatusTimeline(application).map(stage => stage.state)

describe('status timeline', () => {
  it('always reports the four ladder stages in order', () => {
    expect(getStatusTimeline(base).map(stage => stage.status))
      .toEqual(['APPLIED', 'IN_PROGRESS', 'INTERVIEW', 'OFFER'])
    expect(TIMELINE_STAGES).toHaveLength(4)
  })

  it.each([
    ['APPLIED', ['current', 'upcoming', 'upcoming', 'upcoming']],
    ['IN_PROGRESS', ['done', 'current', 'upcoming', 'upcoming']],
    ['INTERVIEW', ['done', 'done', 'current', 'upcoming']],
    ['OFFER', ['done', 'done', 'done', 'current']],
  ])('marks progress for status %s', (status, expected) => {
    expect(states({ ...base, status })).toEqual(expected)
  })

  it('exposes each stage date, and null when the stage is empty', () => {
    const timeline = getStatusTimeline({
      ...base, status: 'INTERVIEW', inProgressDate: '2026-12-05', interviewDate: '2026-12-10',
    })
    expect(timeline.map(stage => stage.date))
      .toEqual(['2026-12-01', '2026-12-05', '2026-12-10', null])
  })

  it('shows a rejected application at the furthest stage it reached', () => {
    const rejected = { ...base, status: 'REJECTED', inProgressDate: '2026-12-05' }
    expect(isRejected(rejected)).toBe(true)
    expect(states(rejected)).toEqual(['done', 'done', 'upcoming', 'upcoming'])
    expect(timelineProgress(rejected)).toEqual({ reached: 1, total: 3 })
  })

  it('never marks a rejected application as being at a current stage', () => {
    expect(states({ ...base, status: 'REJECTED' })).not.toContain('current')
  })

  it('falls back to Applied when a rejection has no milestone dates', () => {
    expect(timelineProgress({ ...base, status: 'REJECTED' })).toEqual({ reached: 0, total: 3 })
  })

  it('reports an offer as the end of the ladder', () => {
    const { reached, total } = timelineProgress({ ...base, status: 'OFFER' })
    expect(reached).toBe(total)
  })

  it.each([null, undefined, {}])('handles %s without crashing', application => {
    expect(getStatusTimeline(application)).toHaveLength(4)
    expect(isRejected(application)).toBe(false)
  })
})
