import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_INACTIVITY_THRESHOLD,
  getInactivityThreshold,
  getNotificationPreferenceScope,
  parseInactivityThreshold,
  saveInactivityThreshold,
  subscribeInactivityThreshold,
} from '../notifications/notificationPreferences'

const scope = getNotificationPreferenceScope({ id: 1 })
const other = getNotificationPreferenceScope({ id: 2 })

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  localStorage.clear()
})

describe('notification inactivity preferences', () => {
  it.each([1, 14, 365, '1', ' 14 ', '365'])('accepts a whole number: %s', value => {
    expect(parseInactivityThreshold(value)).toBe(Number(value))
  })
  it.each(['', ' ', '1.5', '0', '-1', '366', '1e2', 'abc', null, undefined, NaN, Infinity])('rejects invalid value: %s', value => {
    expect(parseInactivityThreshold(value)).toBeNull()
  })
  it('defaults to 14 and isolates users, including numeric and string IDs', () => {
    expect(getInactivityThreshold(scope)).toBe(DEFAULT_INACTIVITY_THRESHOLD)
    expect(saveInactivityThreshold(scope, 23)).toBe(true)
    expect(getInactivityThreshold(getNotificationPreferenceScope({ id: '1', email: 'new@example.com' }))).toBe(23)
    expect(getInactivityThreshold(other)).toBe(14)
    expect(saveInactivityThreshold(other, 7)).toBe(true)
    expect(getInactivityThreshold(scope)).toBe(23)
    expect(getInactivityThreshold(other)).toBe(7)
  })
  it('isolates real and mock mode using the same account ID', () => {
    vi.stubEnv('VITE_USE_MOCK', 'true')
    const mock = getNotificationPreferenceScope({ id: 1 })
    vi.stubEnv('VITE_USE_MOCK', 'false')
    const real = getNotificationPreferenceScope({ id: 1 })
    expect(mock).not.toBe(real)
    expect(saveInactivityThreshold(mock, 20)).toBe(true)
    expect(getInactivityThreshold(real)).toBe(14)
  })
  it('rejects missing scope and invalid values without saving', () => {
    const write = vi.spyOn(localStorage, 'setItem')
    expect(getNotificationPreferenceScope(null)).toBeNull()
    expect(getNotificationPreferenceScope({ email: 'missing-id@example.com' })).toBeNull()
    expect(saveInactivityThreshold(null, 20)).toBe(false)
    expect(saveInactivityThreshold(scope, 400)).toBe(false)
    expect(write).not.toHaveBeenCalled()
  })
  it('falls back to 14 for corrupted values or unreadable storage', () => {
    saveInactivityThreshold(scope, 30)
    const read = vi.spyOn(localStorage, 'getItem').mockReturnValue('1.5')
    expect(getInactivityThreshold(scope)).toBe(14)
    read.mockImplementation(() => { throw new Error('Blocked') })
    expect(getInactivityThreshold(scope)).toBe(14)
  })
  it('does not report success or emit an event when browser storage fails', () => {
    const change = vi.fn()
    const unsubscribe = subscribeInactivityThreshold(scope, change)
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('Quota exceeded') })
    expect(saveInactivityThreshold(scope, 20)).toBe(false)
    expect(change).not.toHaveBeenCalled()
    unsubscribe()
  })
  it('notifies only the subscribed account and handles cross-tab changes', () => {
    const write = vi.spyOn(localStorage, 'setItem')
    const first = vi.fn()
    const second = vi.fn()
    const stopFirst = subscribeInactivityThreshold(scope, first)
    const stopSecond = subscribeInactivityThreshold(other, second)
    saveInactivityThreshold(scope, 20)
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).not.toHaveBeenCalled()
    const [key] = write.mock.calls[0]
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: '21' }))
    expect(first).toHaveBeenCalledTimes(2)
    expect(second).not.toHaveBeenCalled()
    stopFirst()
    stopSecond()
    saveInactivityThreshold(scope, 30)
    expect(first).toHaveBeenCalledTimes(2)
  })
})
