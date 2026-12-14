import { test, expect, vi, beforeEach, afterEach } from 'vitest'
import { mockRequest } from '../services/mockServer'
import { request } from '../../../shared/api/client'

vi.mock('../services/mockServer', () => ({
  mockRequest: vi.fn(),
}))

vi.mock('../../../shared/api/client', () => ({
  request: vi.fn(),
}))

let listApplications

beforeEach(async () => {
  vi.resetModules()
  vi.resetAllMocks()
  vi.stubEnv('VITE_USE_MOCK', 'true')

  const service = await import('../services/applicationService')
  listApplications = service.listApplications
})

afterEach(() => {
  vi.unstubAllEnvs()
})

const records = Array.from(
  { length: 105 },
  (_, index) => ({ id: index + 1 }),
)

const respondWith = (items) => {
  mockRequest.mockResolvedValue({
    items,
    total: items.length,
  })
}

// 1. Request construction

test('requests applications without filters', async () => {
  respondWith(records.slice(0, 5))

  const result = await listApplications()

  expect(mockRequest).toHaveBeenCalledExactlyOnceWith(
    'GET',
    '/applications?page=1&pageSize=50',
  )

  expect(result).toEqual(records.slice(0, 5))
})

test.each([
  [
    'keyword',
    { keyword: 'Acme' },
    '&keyword=Acme',
  ],
  [
    'trimmed keyword',
    { keyword: '  Acme  ' },
    '&keyword=Acme',
  ],
  [
    'whitespace keyword',
    { keyword: '   ' },
    '',
  ],
  [
    'status',
    { status: 'INTERVIEW' },
    '&status=INTERVIEW',
  ],
  [
    'keyword and status',
    { keyword: 'Acme', status: 'APPLIED' },
    '&keyword=Acme&status=APPLIED',
  ],
  [
    'special characters',
    { keyword: 'C++ & React' },
    '&keyword=C%2B%2B+%26+React',
  ],
])('constructs query for %s', async (_, filters, query) => {
  respondWith([])

  await listApplications(filters)

  expect(mockRequest).toHaveBeenCalledExactlyOnceWith(
    'GET',
    `/applications?page=1&pageSize=50${query}`,
  )
})

// 2. API pagination

test('retrieves all records across three API pages', async () => {
  mockRequest
    .mockResolvedValueOnce({
      items: records.slice(0, 50),
      total: 105,
    })
    .mockResolvedValueOnce({
      items: records.slice(50, 100),
      total: 105,
    })
    .mockResolvedValueOnce({
      items: records.slice(100),
      total: 105,
    })

  const result = await listApplications()

  expect(result).toEqual(records)
  expect(mockRequest).toHaveBeenCalledTimes(3)

  expect(mockRequest).toHaveBeenNthCalledWith(
    1, 'GET', '/applications?page=1&pageSize=50',
  )

  expect(mockRequest).toHaveBeenNthCalledWith(
    2, 'GET', '/applications?page=2&pageSize=50',
  )

  expect(mockRequest).toHaveBeenNthCalledWith(
    3, 'GET', '/applications?page=3&pageSize=50',
  )
})

test('preserves filters across API pages', async () => {
  mockRequest
    .mockResolvedValueOnce({
      items: records.slice(0, 50),
      total: 51,
    })
    .mockResolvedValueOnce({
      items: records.slice(50, 51),
      total: 51,
    })

  const result = await listApplications({
    keyword: 'Acme',
    status: 'INTERVIEW',
  })

  expect(result).toEqual(records.slice(0, 51))

  expect(mockRequest).toHaveBeenNthCalledWith(
    2,
    'GET',
    '/applications?page=2&pageSize=50&keyword=Acme&status=INTERVIEW',
  )
})

test('stops when exactly fifty records are returned', async () => {
  respondWith(records.slice(0, 50))

  expect(await listApplications()).toHaveLength(50)
  expect(mockRequest).toHaveBeenCalledTimes(1)
})

test('returns an empty array when no records match', async () => {
  respondWith([])

  expect(await listApplications()).toEqual([])
  expect(mockRequest).toHaveBeenCalledTimes(1)
})

test('stops when the API returns an unexpected empty page', async () => {
  mockRequest
    .mockResolvedValueOnce({
      items: records.slice(0, 50),
      total: 100,
    })
    .mockResolvedValueOnce({
      items: [],
      total: 100,
    })

  expect(await listApplications()).toEqual(records.slice(0, 50))
  expect(mockRequest).toHaveBeenCalledTimes(2)
})

// 3. Error handling

test('propagates API errors', async () => {
  const error = new Error('Network error')
  mockRequest.mockRejectedValueOnce(error)

  await expect(listApplications()).rejects.toBe(error)
})

test('propagates errors from subsequent API pages', async () => {
  const error = new Error('Second page failed')

  mockRequest
    .mockResolvedValueOnce({
      items: records.slice(0, 50),
      total: 100,
    })
    .mockRejectedValueOnce(error)

  await expect(listApplications()).rejects.toBe(error)
  expect(mockRequest).toHaveBeenCalledTimes(2)
})

// 4. Real API selection

test('uses the real API client when mock mode is disabled', async () => {
  vi.stubEnv('VITE_USE_MOCK', 'false')
  vi.resetModules()

  const service = await import('../services/applicationService')

  request.mockResolvedValueOnce({
    items: [],
    total: 0,
  })

  expect(await service.listApplications()).toEqual([])

  expect(request).toHaveBeenCalledExactlyOnceWith(
    'GET',
    '/applications?page=1&pageSize=50',
  )

  expect(mockRequest).not.toHaveBeenCalled()
})

test.each([
  [{ appliedFrom: '2026-12-01' }, '&appliedFrom=2026-12-01'],
  [{ appliedTo: '2026-12-05' }, '&appliedTo=2026-12-05'],
  [{ appliedFrom: '2026-12-01', appliedTo: '2026-12-05' }, '&appliedFrom=2026-12-01&appliedTo=2026-12-05'],
  [{ appliedFrom: '', appliedTo: '' }, ''],
])('serializes date filters %j', async (filters, suffix) => {
  respondWith([])
  await listApplications(filters)
  expect(mockRequest).toHaveBeenCalledExactlyOnceWith('GET', `/applications?page=1&pageSize=50${suffix}`)
})
