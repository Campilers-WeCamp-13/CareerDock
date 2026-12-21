import { describe, expect, it } from 'vitest'
import {
  createSettingsValues,
  validateSettings,
  toSettingsPayload,
  SETTINGS_NO_CHANGES,
} from '../utils/settingsValidation'

const user = { id: 7, fullName: 'Test User', email: 'testuser@example.com' }
const values = (overrides = {}) => ({ ...createSettingsValues(user), ...overrides })
const password = 'TestPass1!'

describe('CDK-92 Settings business rules', () => {
  it('prefills the name and never prefills passwords', () => {
    expect(createSettingsValues({ ...user, password: 'not-a-real-password' })).toEqual({
      fullName: 'Test User', currentPassword: '', newPassword: '', confirmPassword: '',
    })
  })

  it('AC-SET-01: permits name-only updates', () => {
    const form = values({ fullName: 'New Name' })
    expect(validateSettings(form, user)).toEqual({})
    expect(toSettingsPayload(form, user)).toEqual({ fullName: 'New Name' })
  })

  it('AC-SET-01: trims only full name', () => {
    const form = values({ fullName: '  New Name  ' })
    expect(validateSettings(form, user)).toEqual({})
    expect(toSettingsPayload(form, user)).toEqual({ fullName: 'New Name' })
  })

  it('AC-SET-01: permits password-only updates', () => {
    const form = values({ currentPassword: 'OldPass1!', newPassword: password, confirmPassword: password })
    expect(validateSettings(form, user)).toEqual({})
    expect(toSettingsPayload(form, user)).toEqual({
      currentPassword: 'OldPass1!', newPassword: password, confirmPassword: password,
    })
  })

  it('AC-SET-01: permits updating name and password together', () => {
    const form = values({ fullName: 'New Name', currentPassword: 'OldPass1!', newPassword: password, confirmPassword: password })
    expect(validateSettings(form, user)).toEqual({})
    expect(toSettingsPayload(form, user)).toEqual({
      fullName: 'New Name', currentPassword: 'OldPass1!', newPassword: password, confirmPassword: password,
    })
  })

  it.each(['', '   '])('AC-SET-02: rejects empty name %j', fullName => {
    expect(validateSettings(values({ fullName }), user).fullName).toBe('Please enter your full name.')
  })

  it.each(['A', 'A'.repeat(101)])('AC-SET-03: rejects out-of-range name length', fullName => {
    expect(validateSettings(values({ fullName }), user).fullName).toBe(
      'Enter a name between 2 and 100 characters.',
    )
  })

  it.each(['An', 'A'.repeat(100)])('AC-SET-03: accepts name boundary length', fullName => {
    expect(validateSettings(values({ fullName }), user)).toEqual({})
  })

  it.each(['Aa1!aaa', 'Aa1!' + 'a'.repeat(69)])('AC-SET-04: rejects password length outside 8–72', newPassword => {
    expect(validateSettings(values({ currentPassword: 'OldPass1!', newPassword, confirmPassword: newPassword }), user).newPassword)
      .toBe('Password must be between 8 and 72 characters.')
  })

  it.each(['Aa1!aaaa', 'Aa1!' + 'a'.repeat(68)])('AC-SET-04: accepts password boundary length', newPassword => {
    expect(validateSettings(values({ currentPassword: 'OldPass1!', newPassword, confirmPassword: newPassword }), user)).toEqual({})
  })

  it.each(['testpass1!', 'TESTPASS1!', 'TestPass!!', 'TestPass12', 'TestPass1 '])(
    'AC-SET-04: rejects password missing a required character class', newPassword => {
      expect(validateSettings(values({ currentPassword: 'OldPass1!', newPassword, confirmPassword: newPassword }), user).newPassword)
        .toBe('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.')
    },
  )

  it('AC-SET-04: accepts underscore as a special character', () => {
    const newPassword = 'TestPass1_'
    expect(validateSettings(values({ currentPassword: 'OldPass1!', newPassword, confirmPassword: newPassword }), user)).toEqual({})
  })

  it('AC-SET-05: requires confirmation when changing password', () => {
    expect(validateSettings(values({ currentPassword: 'OldPass1!', newPassword: password }), user).confirmPassword)
      .toBe('Please confirm your new password.')
  })

  it('AC-SET-06: rejects different passwords', () => {
    expect(validateSettings(values({ currentPassword: 'OldPass1!', newPassword: password, confirmPassword: 'Different1!' }), user).confirmPassword)
      .toBe('Passwords do not match.')
  })

  it('rejects a confirmation entered without new password', () => {
    expect(validateSettings(values({ confirmPassword: password }), user).newPassword)
      .toBe('Enter a new password.')
  })

  it('never trims a password or its confirmation', () => {
    const newPassword = ' ' + password + ' '
    const form = values({ currentPassword: 'OldPass1!', newPassword, confirmPassword: newPassword })
    expect(validateSettings(form, user)).toEqual({})
    expect(toSettingsPayload(form, user)).toEqual({ currentPassword: 'OldPass1!', newPassword, confirmPassword: newPassword })
    expect(validateSettings({ ...form, confirmPassword: password }, user).confirmPassword)
      .toBe('Passwords do not match.')
  })

  it('AC-SET-07: rejects a submission without changes', () => {
    expect(validateSettings(values(), user)).toEqual({ form: SETTINGS_NO_CHANGES })
  })

  it('AC-SET-07: treats outer spaces around the same name as no change', () => {
    expect(validateSettings(values({ fullName: '  Test User  ' }), user))
      .toEqual({ form: SETTINGS_NO_CHANGES })
  })

  it('returns multiple independent field errors together', () => {
    expect(validateSettings(values({ fullName: '', currentPassword: 'OldPass1!', newPassword: 'short' }), user)).toEqual({
      fullName: 'Please enter your full name.',
      newPassword: 'Password must be between 8 and 72 characters.',
      confirmPassword: 'Please confirm your new password.',
    })
  })

  it('does not accidentally include read-only or unrelated fields in payload', () => {
    const form = values({ fullName: 'New Name', username: 'another', id: 999, theme: 'dark' })
    expect(toSettingsPayload(form, user)).toEqual({ fullName: 'New Name' })
  })

  it('cannot build a payload from an invalid or unchanged form', () => {
    expect(() => toSettingsPayload(values(), user)).toThrow('Invalid settings form.')
    expect(() => toSettingsPayload(values({ fullName: '' }), user)).toThrow('Invalid settings form.')
  })

  it('never mutates user or form values', () => {
    const current = Object.freeze({ ...user })
    const form = Object.freeze(values({ fullName: ' New Name ' }))
    validateSettings(form, current)
    toSettingsPayload(form, current)
    expect(form.fullName).toBe(' New Name ')
    expect(current.fullName).toBe('Test User')
  })
})

describe('Email authentication password change contract', () => {
  it('requires the current password when the new password is entered', () => {
    expect(validateSettings(values({ newPassword: password, confirmPassword: password }), user))
      .toMatchObject({ currentPassword: 'Please enter your current password.' })
  })

  it('rejects a new password equal to the current password', () => {
    expect(validateSettings(values({ currentPassword: password, newPassword: password, confirmPassword: password }), user))
      .toMatchObject({ newPassword: 'New password must be different from your current password' })
  })

  it('never adds email to the settings payload', () => {
    expect(toSettingsPayload(values({ fullName: 'Updated Name', email: 'other@example.com' }), user))
      .toEqual({ fullName: 'Updated Name' })
  })
})
