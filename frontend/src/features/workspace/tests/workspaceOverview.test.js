import { describe, expect, it } from 'vitest'
import { getWorkspaceOverview } from '../utils/workspaceOverview'

const now = Date.parse('2026-12-26T10:00:00+07:00')
const applications = [
  { id: 1, status: 'APPLIED' },
  { id: '2', status: 'IN_PROGRESS' },
  { id: 3, status: 'INTERVIEW' },
  { id: 4, status: 'OFFER' },
  { id: 5, status: 'REJECTED' },
]
const interview = (id, applicationId, interviewTime, status = 'SCHEDULED') => ({
  id, applicationId, interviewDate: '2026-12-26', interviewTime, status,
})
const followUp = (id, applicationId, dueDate, status = 'PENDING') => ({
  id, applicationId, dueDate, status,
})

describe('My Workspace overview', () => {
  it('counts active applications only, excluding final stages', () => {
    expect(getWorkspaceOverview({ applications, interviews: [], followUps: [] }, now).activeApplications).toBe(3)
  })

  it('keeps future scheduled, linked interviews in chronological order', () => {
    const interviews = [
      interview('later', 1, '12:00'),
      interview('past', 1, '09:59'),
      interview('now', 2, '10:00'),
      interview('cancelled', 3, '11:00', 'CANCELLED'),
      interview('done', 1, '11:00', 'COMPLETED'),
      interview('orphan', 9, '11:00'),
      interview('invalid', 1, '29:00'),
    ]
    const result = getWorkspaceOverview({ applications, interviews, followUps: [] }, now)
    expect(result.upcomingInterviews.map(item => item.id)).toEqual(['now', 'later'])
  })

  it('includes overdue in pending, matches linked applications across ID types, and excludes completed', () => {
    const followUps = [
      followUp('tomorrow', 1, '2026-12-27'),
      followUp('today', 2, '2026-12-26'),
      followUp('late', '1', '2026-12-25'),
      followUp('complete', 1, '2026-12-24', 'COMPLETED'),
      followUp('orphan', 99, '2026-12-25'),
      followUp('today-later', 1, '2026-12-26'),
    ]
    const result = getWorkspaceOverview({ applications, interviews: [], followUps }, now)
    expect(result.pendingFollowUps.map(item => item.id)).toEqual(['late', 'today', 'today-later', 'tomorrow'])
    expect(result.overdueFollowUps.map(item => item.id)).toEqual(['late'])
    expect(result.upcomingFollowUps.map(item => item.id)).toEqual(['today', 'today-later', 'tomorrow'])
  })

  it('ignores obsolete due times when ordering follow-ups on the same day', () => {
    const followUps = [
      { ...followUp('b', 1, '2026-12-26'), dueTime: '08:00' },
      { ...followUp('a', 1, '2026-12-26'), dueTime: '22:00' },
    ]
    const result = getWorkspaceOverview({ applications, interviews: [], followUps }, now)
    expect(result.upcomingFollowUps.map(item => item.id)).toEqual(['a', 'b'])
  })

  it('uses the GMT+7 day boundary for overdue', () => {
    const followUps = [followUp('late', 1, '2026-12-25')]
    const sources = { applications, interviews: [], followUps }
    expect(getWorkspaceOverview(sources, Date.parse('2026-12-25T16:59:59Z')).overdueFollowUps).toHaveLength(0)
    expect(getWorkspaceOverview(sources, Date.parse('2026-12-25T17:00:00Z')).overdueFollowUps).toHaveLength(1)
  })

  it('distinguishes an unavailable source from zero records', () => {
    expect(getWorkspaceOverview({ applications: [], interviews: [], followUps: [] }, now)).toEqual({
      activeApplications: 0, upcomingInterviews: [], pendingFollowUps: [], overdueFollowUps: [], upcomingFollowUps: [],
    })
    expect(getWorkspaceOverview({ applications, interviews: null, followUps: [] }, now)).toMatchObject({
      activeApplications: 3, upcomingInterviews: null, pendingFollowUps: [],
    })
    expect(getWorkspaceOverview({ applications: null, interviews: [], followUps: [] }, now)).toEqual({
      activeApplications: null, upcomingInterviews: null, pendingFollowUps: null, overdueFollowUps: null, upcomingFollowUps: null,
    })
  })
})
