import { describe, expect, it } from 'vitest'
import { DEFAULT_INTERVIEW_FILTERS, filterInterviews, getInterviewDateRangeError, hasActiveInterviewFilters } from '../utils/interviewFilters'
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
  it('filters by interview type and application independently', () => {
    expect(filterInterviews(records, applications, { ...DEFAULT_INTERVIEW_FILTERS, type: 'ONLINE' }).map(r => r.id)).toEqual([2, 4, 5])
    expect(filterInterviews(records, applications, { ...DEFAULT_INTERVIEW_FILTERS, applicationId: '1' }).map(r => r.id)).toEqual([1, 3, 5])
  })
  it('combines all filters with AND and normalizes application IDs', () => {
    expect(filterInterviews(records, applications, { keyword: 'nova', status: 'SCHEDULED', type: 'ONLINE', applicationId: '1' }).map(r => r.id)).toEqual([5])
    expect(filterInterviews(records, applications, { keyword: 'nova', status: 'COMPLETED', type: 'ONLINE', applicationId: '1' })).toEqual([])
  })
  it('detects only active filters', () => {
    expect(hasActiveInterviewFilters(DEFAULT_INTERVIEW_FILTERS)).toBe(false)
    expect(hasActiveInterviewFilters({ keyword: '  ', status: 'ALL' })).toBe(false)
    expect(hasActiveInterviewFilters({ ...DEFAULT_INTERVIEW_FILTERS, type: 'PHONE' })).toBe(true)
    expect(hasActiveInterviewFilters({ ...DEFAULT_INTERVIEW_FILTERS, applicationId: '1' })).toBe(true)
    expect(hasActiveInterviewFilters({ ...DEFAULT_INTERVIEW_FILTERS, status: 'CANCELLED' })).toBe(true)
    expect(hasActiveInterviewFilters({ ...DEFAULT_INTERVIEW_FILTERS, keyword: 'nova' })).toBe(true)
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

describe('V8 date range filters (GMT+7)', () => {
  const now = Date.parse('2026-12-18T12:00:00+07:00')
  const ids = (filters, data = records, clock = now) => filterInterviews(data, applications, filters, clock).map(record => record.id)
  it.each([
    ['ALL', [1, 2, 3, 4, 5]],
    ['UPCOMING', [1, 2, 4]],
    ['TODAY', [3, 4]],
    ['NEXT_7', [1, 2, 3, 4]],
    ['NEXT_30', [1, 2, 3, 4]],
    ['PAST', [3, 5]],
  ])('matches %s using local calendar and timestamp boundaries', (dateRange, expected) => {
    expect(ids({ dateRange })).toEqual(expected)
  })
  it('uses inclusive seven- and thirty-day dates including today', () => {
    const data = ['2026-12-18', '2026-12-24', '2026-12-25', '2027-01-16', '2027-01-17'].map((interviewDate, index) => ({
      ...records[0], id: index + 1, interviewDate,
    }))
    expect(ids({ dateRange: 'NEXT_7' }, data)).toEqual([1, 2])
    expect(ids({ dateRange: 'NEXT_30' }, data)).toEqual([1, 2, 3, 4])
  })
  it('uses Vietnam midnight regardless of browser timezone', () => {
    expect(ids({ dateRange: 'TODAY' }, records, Date.parse('2026-12-18T17:00:00Z'))).toEqual([1, 2])
  })
  it('excludes cancelled future interviews from Upcoming', () => {
    expect(ids({ dateRange: 'UPCOMING' }, [{ ...records[0], status: 'CANCELLED' }])).toEqual([])
  })
  it('supports inclusive and open-ended custom ranges', () => {
    expect(ids({ dateRange: 'CUSTOM', dateFrom: '2026-12-18', dateTo: '2026-12-18' })).toEqual([3, 4])
    expect(ids({ dateRange: 'CUSTOM', dateFrom: '2026-12-19' })).toEqual([1, 2])
    expect(ids({ dateRange: 'CUSTOM', dateTo: '2026-12-17' })).toEqual([5])
    expect(ids({ dateRange: 'CUSTOM' })).toEqual([1, 2, 3, 4, 5])
  })
  it('rejects inverted or invalid ranges and ignores dormant bounds', () => {
    const invalid = { dateRange: 'CUSTOM', dateFrom: '2026-12-19', dateTo: '2026-12-18' }
    expect(getInterviewDateRangeError(invalid)).toBe('From date must be on or before To date.')
    expect(ids(invalid)).toEqual([])
    expect(ids({ dateRange: 'CUSTOM', dateFrom: '2026-02-30' })).toEqual([])
    expect(ids({ ...invalid, dateRange: 'ALL' })).toEqual([1, 2, 3, 4, 5])
    expect(hasActiveInterviewFilters({ dateRange: 'TODAY' })).toBe(true)
    expect(hasActiveInterviewFilters({ dateRange: 'ALL', dateFrom: '2026-12-18' })).toBe(false)
  })
  it('combines date with all other filters and searches notes and meeting location', () => {
    const data = records.map(record => record.id === 1 ? { ...record, notes: 'Review algorithms', meetingLink: 'Room 305' } : record)
    expect(ids({ dateRange: 'NEXT_7', keyword: 'algorithms', status: 'SCHEDULED', type: 'ON_SITE', applicationId: '1' }, data)).toEqual([1])
    expect(ids({ dateRange: 'TODAY', keyword: 'algorithms' }, data)).toEqual([])
    expect(ids({ keyword: 'room 305' }, data)).toEqual([1])
  })
})
