import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from '../../../app/router'
import AuthProvider from '../../auth/context/AuthProvider'
import { register, verifyEmail, login, getCurrentUser, updateCurrentUser, refresh, logout } from '../../auth/services/authService'
import { clearSession, saveSession, setLogoutPending } from '../../auth/utils/authSession'

let counter = 0
async function signIn() {
  const credentials = { email: `mock_profile_${++counter}@example.com`, password: 'TestPassword123!' }
  await register({ ...credentials, fullName: 'Original Name' })
  const user = await verifyEmail({ email: credentials.email, code: '123456' })
  saveSession(await login(credentials))
  return { user, credentials }
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  setLogoutPending(false)
})
afterEach(() => {
  cleanup()
  clearSession()
  setLogoutPending(false)
  sessionStorage.clear()
})

describe('CDK-92 mock profile integration', () => {
  it('persists through auth restoration and keeps the existing identity', async () => {
    const { user: original } = await signIn()
    const open = () => render(<MemoryRouter initialEntries={['/settings']}><AuthProvider><AppRouter /></AuthProvider></MemoryRouter>)
    const first = open()
    const actor = userEvent.setup()
    const account = () => screen.getByRole('region', { name: 'Account' })
    await actor.click(await screen.findByRole('button', { name: 'Edit profile' }))
    const input = within(account()).getByRole('textbox', { name: /Full name/ })
    await actor.clear(input)
    await actor.type(input, 'Updated Name')
    await actor.click(within(account()).getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Account information updated.')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Account' })).getByText('Updated Name')).toBeInTheDocument()
    first.unmount()
    open()
    expect(await within(await screen.findByRole('region', { name: 'Account' })).findByText('Updated Name')).toBeInTheDocument()
    expect(await getCurrentUser()).toEqual({ ...original, fullName: 'Updated Name' })
  }, 10000)

  it('validates mock writes and retains name after token refresh and re-login', async () => {
    const { user, credentials } = await signIn()
    await expect(updateCurrentUser({ fullName: ' ' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' })
    await expect(updateCurrentUser({ fullName: user.fullName })).rejects.toMatchObject({ code: 'NO_CHANGES' })
    await expect(updateCurrentUser({ username: 'different' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' })
    expect(await updateCurrentUser({ fullName: ' Renamed User ' })).toEqual({ ...user, fullName: 'Renamed User' })
    await refresh()
    expect((await getCurrentUser()).fullName).toBe('Renamed User')
    clearSession()
    saveSession(await login(credentials))
    expect((await getCurrentUser()).fullName).toBe('Renamed User')
  }, 10000)

  it('rejects a write that was queued before the session changed', async () => {
    await signIn()
    const pending = updateCurrentUser({ fullName: 'Wrong Account' })
    clearSession()
    await expect(pending).rejects.toMatchObject({ code: 'SESSION_CHANGED' })
  })
})

describe('CDK-92 mock password integration', () => {
  const newPassword = ' NewPassword123! '
  const pair = { currentPassword: 'TestPassword123!', newPassword, confirmPassword: newPassword }

  it('updates the password without exposing it and allows login only with the new password', async () => {
    const { user, credentials } = await signIn()
    const result = await updateCurrentUser(pair)
    expect(result).toEqual(user)
    expect(JSON.stringify(result)).not.toContain(newPassword)
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain(newPassword)
    await refresh()
    expect(await getCurrentUser()).toEqual(user)
    await logout()
    clearSession()
    await expect(login(credentials)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    saveSession(await login({ ...credentials, password: newPassword }))
    expect(await getCurrentUser()).toEqual(user)
  }, 10000)

  it('validates the complete change before updating name or password', async () => {
    const { user, credentials } = await signIn()
    await expect(updateCurrentUser({ fullName: 'Should Not Save', currentPassword: 'TestPassword123!', newPassword: 'Weak', confirmPassword: 'Wrong' }))
      .rejects.toMatchObject({ code: 'VALIDATION_ERROR', fields: {
        newPassword: 'Password must be between 8 and 72 characters.',
        confirmPassword: 'Passwords do not match.',
      } })
    expect(await getCurrentUser()).toEqual(user)
    await expect(updateCurrentUser({ fullName: 'Should Not Save', confirmPassword: 'StrongPass1!' }))
      .rejects.toMatchObject({ code: 'VALIDATION_ERROR' })
    await expect(updateCurrentUser({ fullName: 'Should Not Save', newPassword: null }))
      .rejects.toMatchObject({ code: 'VALIDATION_ERROR' })
    await expect(updateCurrentUser({ username: 'another', ...pair }))
      .rejects.toMatchObject({ code: 'VALIDATION_ERROR' })
    await logout()
    clearSession()
    saveSession(await login(credentials))
    expect(await getCurrentUser()).toEqual(user)
  }, 10000)

  it('updates name and password together and preserves the identity', async () => {
    const { user, credentials } = await signIn()
    expect(await updateCurrentUser({ fullName: ' Combined Name ', ...pair }))
      .toEqual({ ...user, fullName: 'Combined Name' })
    await logout()
    clearSession()
    saveSession(await login({ ...credentials, password: newPassword }))
    expect(await getCurrentUser()).toEqual({ ...user, fullName: 'Combined Name' })
  }, 10000)

  it('does not affect another mock account or apply a queued password after logout', async () => {
    const { user: first, credentials: firstCredentials } = await signIn()
    const queued = updateCurrentUser(pair)
    clearSession()
    await expect(queued).rejects.toMatchObject({ code: 'SESSION_CHANGED' })
    const { user: second, credentials: secondCredentials } = await signIn()
    await updateCurrentUser(pair)
    clearSession()
    saveSession(await login(firstCredentials))
    expect(await getCurrentUser()).toEqual(first)
    clearSession()
    saveSession(await login({ ...secondCredentials, password: newPassword }))
    expect(await getCurrentUser()).toEqual(second)
  }, 10000)

  it('does not pretend to change a password for a restored mock session without a matching in-memory user', async () => {
    const { user } = await signIn()
    const key = 'careerdock.mock.auth.session'
    const session = JSON.parse(sessionStorage.getItem(key))
    sessionStorage.setItem(key, JSON.stringify({ ...session, user: { ...user, createdAt: 'different-registration' } }))
    await expect(updateCurrentUser({ fullName: 'Should Not Save', ...pair }))
      .rejects.toMatchObject({ code: 'MOCK_ACCOUNT_UNAVAILABLE' })
    expect((await getCurrentUser()).fullName).toBe(user.fullName)
  })
})

it('rejects incorrect current password before changing either name or credentials', async () => {
  const { user, credentials } = await signIn()
  await expect(updateCurrentUser({
    fullName: 'Must Not Save', currentPassword: 'Incorrect1!',
    newPassword: 'NewPassword1!', confirmPassword: 'NewPassword1!',
  })).rejects.toMatchObject({ code: 'VALIDATION_ERROR', fields: { currentPassword: 'Current password is incorrect' } })
  expect(await getCurrentUser()).toEqual(user)
  await logout()
  clearSession()
  saveSession(await login(credentials))
  expect(await getCurrentUser()).toEqual(user)
}, 10000)
