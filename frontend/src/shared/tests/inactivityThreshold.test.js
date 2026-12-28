import { beforeEach, describe, expect, it, vi } from 'vitest'
import { acceptServerInactivityThreshold, getNotificationPreferenceScope, saveInactivityThreshold as savePreference } from '../notifications/notificationPreferences'
import { buildAccountScope } from '../account/accountScope'
import {
  DEFAULT_INACTIVITY_THRESHOLD_DAYS,
  isInactivityThresholdInput,
  normalizeInactivityThreshold,
  readInactivityThreshold,
  saveInactivityThreshold,
  subscribeToInactivityThreshold,
} from '../settings/inactivityThreshold'

const SCOPE = buildAccountScope(1, 'test@example.com')
const OTHER = buildAccountScope(2, 'other@example.com')

beforeEach(() => {
  localStorage.clear()
})

describe('the stored inactivity threshold', () => {
  it('starts at the contract default', () => {
    expect(readInactivityThreshold(SCOPE)).toBe(DEFAULT_INACTIVITY_THRESHOLD_DAYS)
    expect(DEFAULT_INACTIVITY_THRESHOLD_DAYS).toBe(14)
  })

  it('keeps a saved value and hands it back', () => {
    expect(saveInactivityThreshold(SCOPE, '30')).toBe(30)
    expect(readInactivityThreshold(SCOPE)).toBe(30)
  })

  it('keeps one value per account', () => {
    saveInactivityThreshold(SCOPE, 30)
    expect(readInactivityThreshold(OTHER)).toBe(DEFAULT_INACTIVITY_THRESHOLD_DAYS)
  })

  it('refuses a value outside the bounds and keeps the one in force', () => {
    saveInactivityThreshold(SCOPE, 30)
    for (const bad of ['0', '366', '-1', '7.5', '', 'twelve', null]) {
      expect(saveInactivityThreshold(SCOPE, bad)).toBe(30)
    }
    expect(readInactivityThreshold(SCOPE)).toBe(30)
  })

  // A value that reached storage some other way is not trusted on the way out
  // either: the board would otherwise mark every card or none.
  it('reads a corrupted stored value as the default', () => {
    localStorage.setItem(`careerdock.settings.inactivity-threshold.${SCOPE}`, '9999')
    expect(readInactivityThreshold(SCOPE)).toBe(DEFAULT_INACTIVITY_THRESHOLD_DAYS)
  })

  it('answers with the default when there is no account', () => {
    expect(readInactivityThreshold(null)).toBe(DEFAULT_INACTIVITY_THRESHOLD_DAYS)
    expect(saveInactivityThreshold(null, 30)).toBe(DEFAULT_INACTIVITY_THRESHOLD_DAYS)
  })

  it('tells its readers when the value changes', () => {
    const listener = vi.fn()
    const stop = subscribeToInactivityThreshold(listener)

    saveInactivityThreshold(SCOPE, 21)
    expect(listener).toHaveBeenCalledTimes(1)

    stop()
    saveInactivityThreshold(SCOPE, 28)
    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('what the form may accept', () => {
  it('takes a whole number inside the bounds, padding and all', () => {
    expect(isInactivityThresholdInput(' 14 ')).toBe(true)
    expect(isInactivityThresholdInput(1)).toBe(true)
    expect(isInactivityThresholdInput(365)).toBe(true)
  })

  it('refuses anything else, rather than rounding it to the default', () => {
    for (const bad of ['0', '366', '-7', '7.5', '', '  ', 'ten', null, undefined]) {
      expect(isInactivityThresholdInput(bad)).toBe(false)
    }
  })
})

// The same helper the board uses to read a threshold it was handed.
describe('normalizing a threshold', () => {
  it('passes a value inside the bounds through', () => {
    expect(normalizeInactivityThreshold(30)).toBe(30)
    expect(normalizeInactivityThreshold(1)).toBe(1)
    expect(normalizeInactivityThreshold(365)).toBe(365)
  })

  it('falls back to the default for anything outside them', () => {
    for (const bad of [0, 366, -1, 7.5, NaN, null, undefined, 'ten']) {
      expect(normalizeInactivityThreshold(bad)).toBe(DEFAULT_INACTIVITY_THRESHOLD_DAYS)
    }
  })
})

describe('common notification preference store', () => {
  it('shares new Settings writes with existing Kanban and bell readers, overriding old mock storage', () => {
    localStorage.setItem(`careerdock.settings.inactivity-threshold.${SCOPE}`, '21')
    expect(readInactivityThreshold(SCOPE)).toBe(21)
    const listener = vi.fn()
    const stop = subscribeToInactivityThreshold(listener)
    try {
      expect(savePreference(getNotificationPreferenceScope({ id: 1 }), 30)).toBe(true)
      expect(readInactivityThreshold(SCOPE)).toBe(30)
      expect(readInactivityThreshold(OTHER)).toBe(14)
      expect(listener).toHaveBeenCalledOnce()
    } finally {
      stop()
    }
  })

  it('uses only a server-confirmed real preference and never the mock or legacy value', () => {
    localStorage.setItem(`careerdock.settings.inactivity-threshold.${SCOPE}`, '21')
    savePreference(getNotificationPreferenceScope({ id: 1 }), 40)
    vi.stubEnv('VITE_USE_MOCK', 'false')
    try {
      const scope = getNotificationPreferenceScope({ id: 1 })
      expect(readInactivityThreshold(SCOPE)).toBe(14)
      acceptServerInactivityThreshold(scope, 32)
      expect(readInactivityThreshold(SCOPE)).toBe(32)
      expect(saveInactivityThreshold(SCOPE, 50)).toBe(32)
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
