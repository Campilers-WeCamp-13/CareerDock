import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FOLLOW_UP_FILTERS,
  filterFollowUps,
  followUpFiltersFromSearch,
  followUpRangeError,
  hasActiveFollowUpFilters,
} from '../utils/followUpFilters'
import {
  getFollowUpSummary,
  getOverdueFollowUps,
  groupFollowUpsByDueDate,
} from '../utils/followUpRecords'

const NOW = Date.parse('2026-12-20T09:00:00+07:00')

const applications = [
  { id: 1, companyName: 'Nova Tech', jobTitle: 'Backend Intern' },
  { id: 2, companyName: 'Acme Labs', jobTitle: 'QA Engineer' },
]

const records = [
  { id: 1, applicationId: '1', title: 'Send thank-you email', description: 'After the HR call', dueDate: '2026-12-18', status: 'PENDING' },
  { id: 2, applicationId: 2, title: 'Ask about salary band', description: '', dueDate: '2026-12-20', status: 'PENDING' },
  { id: 3, applicationId: 1, title: 'Share portfolio', description: 'Link the case study', dueDate: '2026-12-22', status: 'COMPLETED' },
  { id: 4, applicationId: 2, title: 'Chase referral', description: '', dueDate: '2026-12-19', status: 'CANCELLED' },
  { id: 5, applicationId: 1, title: 'Prepare questions', description: '', dueDate: '2026-12-25', status: 'PENDING' },
]

const filter = overrides =>
  filterFollowUps(records, applications, { ...DEFAULT_FOLLOW_UP_FILTERS, ...overrides }, NOW)
    .map(record => record.id)

describe('follow-up filters', () => {
  it('returns all records for default filters without mutation', () => {
    const before = structuredClone(records)
    expect(filterFollowUps(records, applications, DEFAULT_FOLLOW_UP_FILTERS, NOW)).toEqual(records)
    expect(records).toEqual(before)
  })

  it.each([
    [' THANK-you ', [1]],
    ['nova', [1, 3, 5]],
    ['backend intern', [1, 3, 5]],
    ['case study', [3]],
    ['nonexistent', []],
    ['  ', [1, 2, 3, 4, 5]],
  ])('matches keyword %s', (keyword, expected) => {
    expect(filter({ keyword })).toEqual(expected)
  })

  it.each([
    ['PENDING', [1, 2, 5]],
    ['COMPLETED', [3]],
    ['CANCELLED', [4]],
    ['OVERDUE', [1]],
  ])('filters by status %s', (status, expected) => {
    expect(filter({ status })).toEqual(expected)
  })

  it('excludes a task due today from Overdue', () => {
    expect(filter({ status: 'OVERDUE' })).not.toContain(2)
  })

  it('filters by application', () => {
    expect(filter({ applicationId: '1' })).toEqual([1, 3, 5])
    expect(filter({ applicationId: 2 })).toEqual([2, 4])
  })

  it('filters by an inclusive due-date range', () => {
    expect(filter({ dueFrom: '2026-12-19', dueTo: '2026-12-22' })).toEqual([2, 3, 4])
    expect(filter({ dueFrom: '2026-12-22' })).toEqual([3, 5])
    expect(filter({ dueTo: '2026-12-18' })).toEqual([1])
  })

  it('ignores an incomplete or invalid range instead of hiding everything', () => {
    expect(filter({ dueFrom: '2026-13-01' })).toEqual([1, 2, 3, 4, 5])
  })

  it('combines filters using AND', () => {
    expect(filter({ keyword: 'nova', status: 'PENDING' })).toEqual([1, 5])
    expect(filter({ keyword: 'nova', status: 'CANCELLED' })).toEqual([])
    expect(filter({ applicationId: '1', dueFrom: '2026-12-23' })).toEqual([5])
  })

  it('does not match invented information when the application is unavailable', () => {
    expect(filterFollowUps([records[0]], [], { ...DEFAULT_FOLLOW_UP_FILTERS, keyword: 'nova' }, NOW)).toEqual([])
    expect(filterFollowUps([records[0]], [], { ...DEFAULT_FOLLOW_UP_FILTERS, keyword: 'thank' }, NOW)).toEqual([records[0]])
  })

  it('reports a reversed range and detects active filters', () => {
    expect(followUpRangeError({ dueFrom: '2026-12-22', dueTo: '2026-12-20' })).toMatch(/must not be before/)
    expect(followUpRangeError({ dueFrom: '2026-12-20', dueTo: '2026-12-22' })).toBe('')
    expect(followUpRangeError({ dueFrom: '', dueTo: '' })).toBe('')
    expect(hasActiveFollowUpFilters(DEFAULT_FOLLOW_UP_FILTERS)).toBe(false)
    expect(hasActiveFollowUpFilters({ ...DEFAULT_FOLLOW_UP_FILTERS, keyword: 'a' })).toBe(true)
  })
})

describe('follow-up derivations', () => {
  it('lists only pending tasks due before today, sorted by due date', () => {
    expect(getOverdueFollowUps(records, NOW).map(record => record.id)).toEqual([1])
  })

  it('groups by due date in chronological order', () => {
    expect([...groupFollowUpsByDueDate(records).keys()])
      .toEqual(['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-22', '2026-12-25'])
  })

  it('counts open, overdue, completed and the selected period', () => {
    expect(getFollowUpSummary(records, NOW, { from: '2026-12-19', to: '2026-12-22' }))
      .toEqual({ open: 3, overdue: 1, inPeriod: 3, completed: 1 })
  })

  it('counts every record when no period is given', () => {
    expect(getFollowUpSummary(records, NOW).inPeriod).toBe(5)
  })
})

// The board cannot open this page's dialog across features, so it hands the
// page a filter in the URL instead (AC-KANB-04, 08).
describe('filters handed over in the URL', () => {
  const from = search => followUpFiltersFromSearch(new URLSearchParams(search))

  it('starts filtered to the application the board named', () => {
    expect(from('?application=7'))
      .toEqual({ ...DEFAULT_FOLLOW_UP_FILTERS, applicationId: '7' })
  })

  it('starts unfiltered when the URL names nothing', () => {
    expect(from('')).toEqual(DEFAULT_FOLLOW_UP_FILTERS)
    expect(from('?application=')).toEqual(DEFAULT_FOLLOW_UP_FILTERS)
  })

  // Only this one parameter is a documented way in; the rest of the filters
  // are the user's to set from the page.
  it('ignores every other parameter', () => {
    expect(from('?status=COMPLETED&keyword=call&application=7'))
      .toEqual({ ...DEFAULT_FOLLOW_UP_FILTERS, applicationId: '7' })
  })

  it('survives being handed nothing at all', () => {
    expect(followUpFiltersFromSearch(undefined)).toEqual(DEFAULT_FOLLOW_UP_FILTERS)
  })
})
