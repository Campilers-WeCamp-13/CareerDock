import { describe, expect, it } from 'vitest'
import { computeInsights } from '../utils/insightsCompute'

// 2026-12-28 in GMT+7, the day this was written against.
const NOW = Date.parse('2026-12-28T09:00:00+07:00')

const application = (id, overrides = {}) => ({
  id,
  companyName: `Company ${id}`,
  jobTitle: 'Backend Intern',
  platform: 'LINKEDIN',
  platformOtherName: null,
  appliedDate: '2026-12-20',
  status: 'APPLIED',
  statusUpdatedAt: null,
  ...overrides,
})

const compute = (parts, range = '30') => computeInsights({ range, now: NOW, ...parts })

describe('the cohort', () => {
  it('takes the applications applied for inside the range, today included', () => {
    const result = compute({
      applications: [
        application(1, { appliedDate: '2026-12-28' }),
        application(2, { appliedDate: '2026-11-29' }),
        application(3, { appliedDate: '2026-11-28' }),
      ],
    })
    expect(result.from).toBe('2026-11-29')
    expect(result.to).toBe('2026-12-28')
    expect(result.applications).toBe(2)
  })

  it('has no start date for all time', () => {
    const result = compute({ applications: [application(1, { appliedDate: '2019-01-01' })] }, 'all')
    expect(result.from).toBeNull()
    expect(result.applications).toBe(1)
  })

  it('leaves out an application dated in the future or with no usable date', () => {
    const result = compute({
      applications: [
        application(1, { appliedDate: '2026-12-29' }),
        application(2, { appliedDate: '' }),
        application(3, { appliedDate: '2026-13-01' }),
      ],
    })
    expect(result.applications).toBe(0)
  })
})

describe('the headline numbers', () => {
  it('counts only interviews linked to the cohort and dated on or after it applied', () => {
    const result = compute({
      applications: [application(1), application(2, { appliedDate: '2026-12-22' })],
      interviews: [
        { id: 1, applicationId: 1, interviewDate: '2026-12-21', status: 'SCHEDULED' },
        { id: 2, applicationId: 1, interviewDate: '2026-12-24', status: 'COMPLETED' },
        // Before application 2 was even sent: an earlier attempt, not this one.
        { id: 3, applicationId: 2, interviewDate: '2026-12-21', status: 'COMPLETED' },
        { id: 4, applicationId: 2, interviewDate: '2026-12-23', status: 'CANCELLED' },
        { id: 5, applicationId: 99, interviewDate: '2026-12-23', status: 'SCHEDULED' },
      ],
    })
    expect(result.interviews).toEqual({ count: 2, applications: 1 })
  })

  it('reads the offer rate against the cohort, and nothing against an empty one', () => {
    const offers = compute({
      applications: [
        application(1, { status: 'OFFER' }),
        application(2, { status: 'REJECTED' }),
        application(3),
        application(4),
      ],
    })
    expect(offers.offers).toEqual({ count: 1, percent: 25 })
    expect(compute({ applications: [] }).offers).toEqual({ count: 0, percent: null })
  })

  it('counts follow-up completion over pending plus completed, leaving cancelled out', () => {
    const result = compute({
      applications: [application(1)],
      followUps: [
        { id: 1, applicationId: 1, dueDate: '2026-12-21', status: 'COMPLETED' },
        { id: 2, applicationId: 1, dueDate: '2026-12-29', status: 'PENDING' },
        { id: 3, applicationId: 1, dueDate: '2026-12-22', status: 'CANCELLED' },
        { id: 4, applicationId: 99, dueDate: '2026-12-22', status: 'COMPLETED' },
      ],
    })
    expect(result.followUpCompletion).toEqual({ completed: 1, tracked: 2, percent: 50 })
  })
})

describe('awaiting a reply', () => {
  it('counts active applications whose status has not moved for the threshold', () => {
    const result = computeInsights({
      range: '30',
      now: NOW,
      thresholdDays: 14,
      applications: [
        // Never moved: counted from the applied date, 14 days ago.
        application(1, { appliedDate: '2026-12-14' }),
        // Moved three days ago.
        application(2, { appliedDate: '2026-12-01', statusUpdatedAt: '2026-12-25T10:00:00+07:00' }),
        // Old, but no longer active.
        application(3, { appliedDate: '2026-12-01', status: 'REJECTED' }),
        application(4, { appliedDate: '2026-12-01', status: 'OFFER' }),
        // Moved long ago, still active.
        application(5, {
          appliedDate: '2026-12-01', status: 'INTERVIEW',
          statusUpdatedAt: '2026-12-02T10:00:00+07:00',
        }),
      ],
    })
    expect(result.awaiting).toEqual({ thresholdDays: 14, count: 2 })
  })

  it('defaults the threshold to the contract value', () => {
    expect(compute({ applications: [] }).awaiting.thresholdDays).toBe(14)
  })
})

describe('the breakdowns', () => {
  it('counts every pipeline stage, including the empty ones', () => {
    const result = compute({
      applications: [
        application(1), application(2),
        application(3, { status: 'OFFER' }),
        application(4, { status: 'INTERVIEW' }),
      ],
    })
    expect(result.breakdown.pipeline).toEqual({
      APPLIED: 2, IN_PROGRESS: 0, INTERVIEW: 1, OFFER: 1, REJECTED: 0,
    })
  })

  it('names a platform by its code, and an "other" one by what the user typed', () => {
    const result = compute({
      applications: [
        application(1, { platform: 'TOPCV' }),
        application(2, { platform: 'OTHER', platformOtherName: ' VietnamWorks ' }),
        application(3, { platform: 'OTHER', platformOtherName: '  ' }),
      ],
    })
    expect(result.breakdown.platforms.map(row => row.label)).toEqual([
      'Other', 'TOPCV', 'VietnamWorks',
    ])
  })

  it('counts interviews and offers beside each platform and title', () => {
    const result = compute({
      applications: [
        application(1, { platform: 'TOPCV', jobTitle: 'Analyst', status: 'OFFER' }),
        application(2, { platform: 'TOPCV', jobTitle: 'Analyst' }),
        application(3, { platform: 'LINKEDIN', jobTitle: 'Builder' }),
      ],
      interviews: [
        { applicationId: 1, status: 'COMPLETED', interviewDate: '2026-12-22' },
        // A second interview for the same application counts the application once.
        { applicationId: 1, status: 'SCHEDULED', interviewDate: '2026-12-26' },
        // Cancelled, so it is not an application that reached an interview.
        { applicationId: 3, status: 'CANCELLED', interviewDate: '2026-12-22' },
      ],
    })

    expect(result.breakdown.platforms).toEqual([
      { label: 'TOPCV', count: 2, interviewApplications: 1, offers: 1 },
      { label: 'LINKEDIN', count: 1, interviewApplications: 0, offers: 0 },
    ])
    expect(result.breakdown.positions[0])
      .toEqual({ label: 'Analyst', count: 2, interviewApplications: 1, offers: 1 })
  })

  it('cuts the top lists to eight but reports how many there were', () => {
    const applications = Array.from({ length: 11 }, (_, index) =>
      application(index + 1, { jobTitle: `Role ${index}`, platform: `P${index}` }))
    const result = compute({ applications })
    expect(result.breakdown.positions).toHaveLength(8)
    expect(result.breakdown.positionsTotal).toBe(11)
    expect(result.breakdown.platformsTotal).toBe(11)
  })

  it('orders the top lists by count, then by label', () => {
    const result = compute({
      applications: [
        application(1, { jobTitle: 'Zebra Keeper' }),
        application(2, { jobTitle: 'Analyst' }),
        application(3, { jobTitle: 'Analyst' }),
        application(4, { jobTitle: 'Builder' }),
      ],
    })
    expect(result.breakdown.positions.map(({ label, count }) => [label, count])).toEqual([
      ['Analyst', 2], ['Builder', 1], ['Zebra Keeper', 1],
    ])
  })

  it('splits follow-ups into open, overdue and completed', () => {
    const result = compute({
      applications: [application(1)],
      followUps: [
        { id: 1, applicationId: 1, dueDate: '2026-12-27', status: 'PENDING' },
        { id: 2, applicationId: 1, dueDate: '2026-12-28', status: 'PENDING' },
        { id: 3, applicationId: 1, dueDate: '2026-12-30', status: 'PENDING' },
        { id: 4, applicationId: 1, dueDate: '2026-12-01', status: 'COMPLETED' },
        { id: 5, applicationId: 1, dueDate: '2026-12-01', status: 'CANCELLED' },
      ],
    })
    // Due today is not overdue; only the one due yesterday is.
    expect(result.breakdown.followUpStatus).toEqual({ OPEN: 2, OVERDUE: 1, COMPLETED: 1 })
  })

  it('counts every interview linked to the cohort by state, cancelled included', () => {
    const result = compute({
      applications: [application(1)],
      interviews: [
        { id: 1, applicationId: 1, interviewDate: '2026-12-21', status: 'SCHEDULED' },
        { id: 2, applicationId: 1, interviewDate: '2026-12-22', status: 'CANCELLED' },
        { id: 3, applicationId: 99, interviewDate: '2026-12-22', status: 'COMPLETED' },
      ],
    })
    expect(result.breakdown.interviewStatus).toEqual({
      SCHEDULED: 1, COMPLETED: 0, CANCELLED: 1,
    })
  })
})

describe('momentum', () => {
  it('covers every application and ignores the range', () => {
    const result = compute({
      applications: [
        application(1, { appliedDate: '2026-12-20' }),
        application(2, { appliedDate: '2026-12-20' }),
        application(3, { appliedDate: '2020-01-05' }),
      ],
    })
    expect(result.applications).toBe(2)
    expect(result.momentum).toEqual([
      { date: '2020-01-05', count: 1 },
      { date: '2026-12-20', count: 2 },
    ])
  })

  it('has one entry per day that has applications, oldest first', () => {
    const result = compute({
      applications: [
        application(1, { appliedDate: '2026-12-22' }),
        application(2, { appliedDate: '2026-12-20' }),
      ],
    })
    expect(result.momentum.map(entry => entry.date)).toEqual(['2026-12-20', '2026-12-22'])
  })
})
