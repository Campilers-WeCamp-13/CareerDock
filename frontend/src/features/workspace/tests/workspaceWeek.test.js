import { describe, expect, it } from 'vitest'
import { getWorkspaceWeek, workspaceDayPath } from '../utils/workspaceWeek'

describe('workspace week', () => {
  const overview = {
    upcomingInterviews: [
      { interviewDate: '2026-12-30' },
      { interviewDate: '2026-12-30' },
      { interviewDate: '2027-01-03' },
      { interviewDate: '2027-01-04' },
    ],
    upcomingFollowUps: [
      { dueDate: '2026-12-30' },
      { dueDate: '2027-01-01' },
      { dueDate: '2027-01-04' },
    ],
  }

  it('starts Monday and ends Sunday across a year boundary, counting only dates in the week', () => {
    const week = getWorkspaceWeek(overview, Date.parse('2026-12-30T10:00:00+07:00'))
    expect(week.start).toBe('2026-12-28')
    expect(week.end).toBe('2027-01-03')
    expect(week.days).toEqual([
      { date: '2026-12-28', interviews: 0, followUps: 0 },
      { date: '2026-12-29', interviews: 0, followUps: 0 },
      { date: '2026-12-30', interviews: 2, followUps: 1 },
      { date: '2026-12-31', interviews: 0, followUps: 0 },
      { date: '2027-01-01', interviews: 0, followUps: 1 },
      { date: '2027-01-02', interviews: 0, followUps: 0 },
      { date: '2027-01-03', interviews: 1, followUps: 0 },
    ])
  })

  it('switches week at Monday midnight GMT+7 rather than UTC', () => {
    expect(getWorkspaceWeek(overview, Date.parse('2027-01-03T16:59:59Z')).start).toBe('2026-12-28')
    expect(getWorkspaceWeek(overview, Date.parse('2027-01-03T17:00:00Z')).start).toBe('2027-01-04')
  })

  it('keeps unavailable sources distinct from zero and creates date deep links', () => {
    const week = getWorkspaceWeek({ upcomingInterviews: null, upcomingFollowUps: [] }, Date.parse('2026-12-30T00:00:00Z'))
    expect(week.days.every(day => day.interviews === null && day.followUps === 0)).toBe(true)
    expect(workspaceDayPath('interview', '2026-12-30')).toBe('/interviews?date=2026-12-30')
    expect(workspaceDayPath('followup', '2026-12-30')).toBe('/follow-ups?date=2026-12-30')
  })
})
