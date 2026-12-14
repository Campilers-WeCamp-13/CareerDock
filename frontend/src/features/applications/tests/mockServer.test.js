import { test, expect, beforeEach, afterEach } from 'vitest'
import { mockRequest } from '../services/mockServer'

const KEY = 'careerdock.mock.applications'

beforeEach(() => {
  localStorage.removeItem(KEY)
})

afterEach(() => {
  localStorage.removeItem(KEY)
})

const list = (query = '') =>
  mockRequest('GET', `/applications${query ? `?${query}` : ''}`)

const ids = (result) =>
  result.items.map((item) => item.id)

// 1. Default response

test('returns all applications with default pagination', async () => {
  const result = await list()

  expect(result).toMatchObject({
    page: 1,
    pageSize: 10,
    total: 5,
  })

  expect(ids(result)).toEqual([1, 2, 4, 3, 5])
})

// 2. Keyword search

test.each([
  ['company name', 'Acme', [1, 3]],
  ['job title', 'Analyst', [1, 3]],
  ['partial company name', 'cme', [1, 3]],
  ['partial job title', 'velop', [4]],
  ['case insensitive', 'aCmE', [1, 3]],
  ['surrounding spaces', '  Acme  ', [1, 3]],
  ['whitespace only', '   ', [1, 2, 4, 3, 5]],
  ['empty keyword', '', [1, 2, 4, 3, 5]],
  ['no matching keyword', 'UnknownCompany', []],
  ['100-character keyword', 'x'.repeat(100), []],
])('searches by %s', async (_, keyword, expected) => {
  const query = new URLSearchParams({ keyword })
  const result = await list(query.toString())

  expect(ids(result)).toEqual(expected)
  expect(result.total).toBe(expected.length)
})

// 3. Status filter

test.each([
  ['APPLIED', [1]],
  ['IN_PROGRESS', [4]],
  ['INTERVIEW', [2]],
  ['REJECTED', [3]],
  ['OFFER', [5]],
])('filters by status %s', async (status, expected) => {
  const result = await list(`status=${status}`)

  expect(ids(result)).toEqual(expected)
  expect(result.total).toBe(expected.length)
})

// 4. Combined filters

test('combines keyword and status using AND', async () => {
  const result = await list('keyword=Acme&status=APPLIED')

  expect(ids(result)).toEqual([1])
  expect(result.total).toBe(1)
})

test('returns no records when combined filters do not match', async () => {
  const result = await list('keyword=Acme&status=INTERVIEW')

  expect(result.items).toEqual([])
  expect(result.total).toBe(0)
})

// 5. Query validation

test.each([
  [`keyword=${'x'.repeat(101)}`, 'keyword'],
  ['status=UNKNOWN', 'status'],
  ['status=interview', 'status'],
  ['status=', 'status'],
  ['page=0', 'page'],
  ['page=-1', 'page'],
  ['page=1.5', 'page'],
  ['page=abc', 'page'],
  ['pageSize=0', 'pageSize'],
  ['pageSize=51', 'pageSize'],
  ['pageSize=1.5', 'pageSize'],
  ['pageSize=abc', 'pageSize'],
])('rejects invalid query %s', async (query, field) => {
  await expect(list(query)).rejects.toMatchObject({
    status: 400,
    code: 'VALIDATION_ERROR',
    fields: {
      [field]: expect.any(String),
    },
  })
})

test('reports multiple invalid query parameters', async () => {
  await expect(
    list('status=UNKNOWN&page=0&pageSize=51'),
  ).rejects.toMatchObject({
    status: 400,
    code: 'VALIDATION_ERROR',
    fields: {
      status: expect.any(String),
      page: expect.any(String),
      pageSize: expect.any(String),
    },
  })
})

// 6. API pagination

test('returns the first page with two records', async () => {
  const result = await list('page=1&pageSize=2')

  expect(ids(result)).toEqual([1, 2])

  expect(result).toMatchObject({
    page: 1,
    pageSize: 2,
    total: 5,
  })
})

test('returns the second page with two records', async () => {
  const result = await list('page=2&pageSize=2')

  expect(ids(result)).toEqual([4, 3])
  expect(result.total).toBe(5)
})

test('returns remaining records on the last page', async () => {
  const result = await list('page=3&pageSize=2')

  expect(ids(result)).toEqual([5])
  expect(result.total).toBe(5)
})

test('returns empty items for a page beyond the last page', async () => {
  const result = await list('page=99&pageSize=2')

  expect(result.items).toEqual([])
  expect(result.total).toBe(5)
})

test.each([1, 50])('accepts page size %i', async (pageSize) => {
  const result = await list(`pageSize=${pageSize}`)

  expect(result.pageSize).toBe(pageSize)
  expect(result.total).toBe(5)
  expect(result.items).toHaveLength(Math.min(pageSize, 5))
})

test('applies filters before pagination', async () => {
  const result = await list('keyword=Acme&page=2&pageSize=1')

  expect(ids(result)).toEqual([3])

  expect(result).toMatchObject({
    page: 2,
    pageSize: 1,
    total: 2,
  })
})

// 7. Sorting

test('sorts by applied date in descending order', async () => {
  const result = await list()

  expect(
    result.items.map((item) => item.appliedDate),
  ).toEqual([
    '2026-12-09',
    '2026-12-05',
    '2026-12-01',
    '2026-11-28',
    '2026-11-20',
  ])
})

test('sorts by createdAt when applied dates are equal', async () => {
  const records = [
    {
      id: 1,
      companyName: 'Company A',
      jobTitle: 'Developer',
      appliedDate: '2026-12-01',
      createdAt: '2026-12-01T08:00:00Z',
      status: 'APPLIED',
    },
    {
      id: 2,
      companyName: 'Company B',
      jobTitle: 'Developer',
      appliedDate: '2026-12-01',
      createdAt: '2026-12-01T10:00:00Z',
      status: 'APPLIED',
    },
    {
      id: 3,
      companyName: 'Company C',
      jobTitle: 'Developer',
      appliedDate: '2026-12-02',
      createdAt: '2026-12-01T07:00:00Z',
      status: 'APPLIED',
    },
  ]

  localStorage.setItem(KEY, JSON.stringify(records))

  const result = await list()

  expect(ids(result)).toEqual([3, 2, 1])
})

test('returns an empty page when stored applications are empty', async () => {
  localStorage.setItem(KEY, JSON.stringify([]))

  expect(await list()).toEqual({
    items: [],
    page: 1,
    pageSize: 10,
    total: 0,
  })
})

test.each([
  ['appliedFrom=2026-12-05', [1, 2]],
  ['appliedTo=2026-12-01', [4, 3, 5]],
  ['appliedFrom=2026-12-01&appliedTo=2026-12-05', [2, 4]],
  ['appliedFrom=2026-12-05&appliedTo=2026-12-05', [2]],
  ['keyword=Acme&status=APPLIED&appliedFrom=2026-12-09', [1]],
  ['keyword=Acme&appliedTo=2026-12-01', [3]],
  ['appliedFrom=&appliedTo=', [1, 2, 4, 3, 5]],
])('filters dates: %s', async (query, expected) => {
  const result = await list(query)
  expect(ids(result)).toEqual(expected)
  expect(result.total).toBe(expected.length)
})

test.each([
  ['appliedFrom=2026-02-30', 'appliedFrom'],
  ['appliedTo=9999-12-31', 'appliedTo'],
  ['appliedFrom=2026-12-09&appliedTo=2026-12-01', 'appliedFrom'],
  ['appliedTo=2026-2-01', 'appliedTo'],
])('rejects invalid date query %s', async (query, field) => {
  await expect(list(query)).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR', fields: { [field]: expect.any(String) } })
})
