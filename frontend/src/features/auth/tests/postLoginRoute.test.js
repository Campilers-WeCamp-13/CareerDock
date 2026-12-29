import { describe, expect, it } from 'vitest'
import { DEFAULT_AUTHENTICATED_ROUTE, getPostLoginRoute } from '../utils/postLoginRoute'

describe('post-login navigation', () => {
  it.each(['/workspace', '/applications', '/applications/123', '/interviews/abc-123', '/follow-ups/7', '/board', '/settings'])('keeps allowed internal route %s', pathname => {
    expect(getPostLoginRoute({ pathname, search: '?date=2026-12-30', hash: '#details' })).toEqual({
      pathname, search: '?date=2026-12-30', hash: '#details',
    })
  })

  it.each([
    undefined, null, 'https://example.test', {},
    { pathname: 'https://example.test' },
    { pathname: '//example.test' },
    { pathname: '/login' },
    { pathname: '/register' },
    { pathname: '/forgot-password' },
    { pathname: '/applications/../../login' },
    { pathname: '/applications/%2F%2Fexample.test' },
    { pathname: '/workspace\n' },
    { pathname: '/workspace', search: '//example.test' },
    { pathname: '/workspace', hash: '\n' },
    { pathname: '/workspace', search: null },
  ])('defaults to workspace for unsafe or missing target %j', value => {
    expect(getPostLoginRoute(value)).toBe(DEFAULT_AUTHENTICATED_ROUTE)
  })
})
