import { describe, expect, it } from 'vitest'
import { DEFAULT_INTERVIEW_FILTERS, filterInterviews } from '../utils/interviewFilters'
import { getInterviewSummary, getUpcomingInterviews } from '../utils/interviewRecords'

const applications = [
  { id: 1, companyName: 'Nova Tech', jobTitle: 'Backend Intern' },
  { id: 2, companyName: 'Acme Labs', jobTitle: 'QA Engineer' },
]
const records = [
  { id: 1, applicationId: '1', round: 'Technical Round', type: 'ON_SITE', skills: ['React', 'SQL'], status: 'SCHEDULED', interviewDate: '2026-12-19', interviewTime: '14:00' },
  { id: 2, applicationId: 2, round: 'HR Round', type: 'ONLINE', skills: ['Communication'], status: 'COMPLETED', interviewDate: '2026-12-19', interviewTime: '08:00' },
  { id: 3, applicationId: 1, round: 'Phone Screen', type: 'PHONE', skills: [], status: 'CANCELLED', interviewDate: '2026-12-18', interviewTime: '09:00' },
  { id: 4, applicationId: 2, round: 'Final Round', type: 'ONLINE', skills: [], preparationCategory: 'Technical knowledge', status: 'SCHEDULED', interviewDate: '2026-12-18', interviewTime: '12:00' },
  { id: 5, applicationId: 1, round: 'Earlier Round', type: 'ONLINE', skills: [], status: 'SCHEDULED', interviewDate: '2026-12-17', interviewTime: '08:00' },
]
const filter = (keyword, status = 'ALL') =>
  filterInterviews(records, applications, { keyword, status }).map(record => record.id)

describe('interview filters', () => {
  it('returns all records for default filters without mutation', () => {
    const before = structuredClone(records)
    expect(filterInterviews(records, applications, DEFAULT_INTERVIEW_FILTERS)).toEqual(records)
    expect(records).toEqual(before)
  })
  it.each([
    [' TECHNICAL round ', [1]],
    ['nova', [1, 3, 5]],
    ['backend intern', [1, 3, 5]],
    ['on-site', [1]],
    ['on_site', [1]],
    ['react', [1]],
    ['technical knowledge', [4]],
    ['nonexistent', []],
    ['  ', [1, 2, 3, 4, 5]],
  ])('matches keyword %s', (keyword, expected) => {
    expect(filter(keyword)).toEqual(expected)
  })
  it.each([
    ['SCHEDULED', [1, 4, 5]],
    ['COMPLETED', [2]],
    ['CANCELLED', [3]],
  ])('filters by %s', (status, expected) => {
    expect(filter('', status)).toEqual(expected)
  })
  it('combines keyword and status using AND', () => {
    expect(filter('nova', 'CANCELLED')).toEqual([3])
    expect(filter('nova', 'COMPLETED')).toEqual([])
  })
  it('handles unavailable applications without crashing or matching invented information', () => {
    expect(filterInterviews([records[0]], [], { keyword: 'react', status: 'ALL' })).toEqual([records[0]])
    expect(filterInterviews([records[0]], [], { keyword: 'nova', status: 'ALL' })).toEqual([])
  })
})

describe('upcoming derivation', () => {
  const now = Date.parse('2026-12-18T12:00:00+07:00')
  it('includes scheduled records at or after the current instant, sorted chronologically', () => {
    expect(getUpcomingInterviews(records, now).map(record => record.id)).toEqual([4, 1])
    expect(getUpcomingInterviews(records, now + 1).map(record => record.id)).toEqual([1])
  })
  it('excludes past, completed and cancelled entries, even when filters match them', () => {
    expect(getUpcomingInterviews(filterInterviews(records, applications, { keyword: '', status: 'COMPLETED' }), now)).toEqual([])
    expect(getUpcomingInterviews(filterInterviews(records, applications, { keyword: '', status: 'CANCELLED' }), now)).toEqual([])
  })
  it('counts distinct linked application IDs and uses all records for summary', () => {
    expect(getInterviewSummary(records, now)).toEqual({ total: 5, upcoming: 2, completed: 1, applications: 2 })
  })
})
