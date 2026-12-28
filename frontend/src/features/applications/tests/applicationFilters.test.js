import { test, expect } from 'vitest'
import {
  INITIAL_FILTERS,
  MAX_KEYWORD_LENGTH,
  APPLICATIONS_PER_PAGE,
  normalizeKeyword,
  hasActiveFilters,
  validateFilters,
  todayInVietnam,
  paginateApplications,
} from '../utils/applicationFilters'

const filters = (changes = {}) => ({
  ...INITIAL_FILTERS,
  ...changes,
})

const records = Array.from(
  { length: 12 },
  (_, index) => ({ id: index + 1 }),
)

// 1. Keyword normalization — 4 cases

test.each([
  ['normal keyword', 'Acme', 'Acme'],
  ['surrounding spaces', '  Acme  ', 'Acme'],
  ['empty keyword', '', ''],
  ['whitespace only', '   ', ''],
])('normalizes %s', (_, input, expected) => {
  expect(normalizeKeyword(input)).toBe(expected)
})

// 2. Active filters — 7 cases

test.each([
  ['default filters', {}, false],
  ['whitespace keyword', { keyword: '   ' }, false],
  ['keyword', { keyword: 'Acme' }, true],
  ['status', { status: 'INTERVIEW' }, true],
  ['platform', { platform: 'ITVIEC' }, true],
  ['start date', { appliedFrom: '2026-12-01' }, true],
  ['end date', { appliedTo: '2026-12-10' }, true],
])('detects active filters: %s', (_, changes, expected) => {
  expect(hasActiveFilters(filters(changes))).toBe(expected)
})

// 3. Filter validation — 7 cases

test.each([
  ['empty filters', {}],
  ['99-character keyword', {
    keyword: 'x'.repeat(MAX_KEYWORD_LENGTH - 1),
  }],
  ['100-character keyword', {
    keyword: 'x'.repeat(MAX_KEYWORD_LENGTH),
  }],
  ['trimmed 100-character keyword', {
    keyword: `  ${'x'.repeat(MAX_KEYWORD_LENGTH)}  `,
  }],
  ['equal start and end dates', {
    appliedFrom: '2026-12-05',
    appliedTo: '2026-12-05',
  }],
])('accepts %s', (_, changes) => {
  expect(validateFilters(filters(changes))).toEqual({})
})

test('rejects a 101-character keyword', () => {
  expect(
    validateFilters(filters({
      keyword: 'x'.repeat(MAX_KEYWORD_LENGTH + 1),
    })),
  ).toEqual({
    keyword: 'Search keyword must not exceed 100 characters.',
  })
})

test('rejects an inverted date range', () => {
  expect(
    validateFilters(filters({
      appliedFrom: '2026-12-10',
      appliedTo: '2026-12-01',
    })),
  ).toEqual({
    appliedFrom: 'Applied From must be on or before Applied To.',
  })
})

test.each(['appliedFrom', 'appliedTo'])('validates %s', (field) => {
  for (const value of ['2026-02-30', '2026-2-01', '0000-01-01', '9999-12-31']) {
    expect(validateFilters(filters({ [field]: value }))[field]).toEqual(expect.any(String))
  }
  expect(validateFilters(filters({ [field]: todayInVietnam() }))).toEqual({})
  expect(validateFilters(filters({ [field]: '2024-02-29' }))).toEqual({})
})

// 5. Pagination — 8 cases

test('uses five applications per page by default', () => {
  const result = paginateApplications(records)

  expect(APPLICATIONS_PER_PAGE).toBe(5)

  expect(result).toEqual({
    items: records.slice(0, 5),
    total: 12,
    totalPages: 3,
    currentPage: 1,
    startRecord: 1,
    endRecord: 5,
  })
})

test('returns the second page', () => {
  expect(paginateApplications(records, 2)).toEqual({
    items: records.slice(5, 10),
    total: 12,
    totalPages: 3,
    currentPage: 2,
    startRecord: 6,
    endRecord: 10,
  })
})

test('returns the remaining records on the last page', () => {
  expect(paginateApplications(records, 3)).toEqual({
    items: records.slice(10),
    total: 12,
    totalPages: 3,
    currentPage: 3,
    startRecord: 11,
    endRecord: 12,
  })
})

test('handles exactly five applications', () => {
  const result = paginateApplications(records.slice(0, 5))

  expect(result).toMatchObject({
    total: 5,
    totalPages: 1,
    currentPage: 1,
    startRecord: 1,
    endRecord: 5,
  })
})

test('creates a second page for six applications', () => {
  const result = paginateApplications(records.slice(0, 6), 2)

  expect(result).toMatchObject({
    items: [{ id: 6 }],
    total: 6,
    totalPages: 2,
    currentPage: 2,
    startRecord: 6,
    endRecord: 6,
  })
})

test('clamps a page below the minimum to page one', () => {
  expect(paginateApplications(records, 0).currentPage).toBe(1)
})

test('clamps a page above the maximum to the last page', () => {
  expect(paginateApplications(records, 99).currentPage).toBe(3)
})

test('handles an empty application list', () => {
  expect(paginateApplications([])).toEqual({
    items: [],
    total: 0,
    totalPages: 1,
    currentPage: 1,
    startRecord: 0,
    endRecord: 0,
  })
})
