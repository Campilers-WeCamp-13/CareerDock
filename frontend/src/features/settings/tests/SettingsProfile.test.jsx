import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from '../../../app/router'
import { AuthContext } from '../../auth/context/AuthContext'
import { useState } from 'react'
import { ApiError } from '../../../shared/api/client'

const original = { id: 1, fullName: 'Test User', email: 'testuser@example.com' }

function open(updateAccount = vi.fn().mockResolvedValue({ ...original, fullName: 'New Name' })) {
  function AuthFixture() {
    const [user, setUser] = useState(original)
    async function update(payload) {
      const changedUser = await updateAccount(payload)
      setUser(changedUser)
      return changedUser
    }
    return (
      <AuthContext.Provider value={{
        user, isAuthenticated: true, isLoading: false, isLoggingOut: false,
        logoutError: '', logout: vi.fn(), updateAccount: update,
      }}>
        <AppRouter />
      </AuthContext.Provider>
    )
  }
  render(<MemoryRouter initialEntries={['/settings']}><AuthFixture /></MemoryRouter>)
  return { user: userEvent.setup(), updateAccount }
}

const account = () => screen.getByRole('region', { name: 'Account' })
const nameInput = () => within(account()).getByRole('textbox', { name: /Full name/ })
const save = () => within(account()).getByRole('button', { name: 'Save changes' })
async function edit(user) {
  await user.click(within(account()).getByRole('button', { name: 'Edit profile' }))
}
async function change(user, name) {
  await user.clear(nameInput())
  if (name) await user.type(nameInput(), name)
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('CDK-92 Edit profile', () => {
  it('prefills the existing full name and locks the email', async () => {
    const { user } = open()
    await edit(user)
    expect(nameInput()).toHaveValue('Test User')
    expect(within(account()).getByRole('textbox', { name: 'Email address' })).toHaveAttribute('readonly')
    expect(nameInput()).toHaveFocus()
  })

  it('validates required and length without submitting', async () => {
    const { user, updateAccount } = open()
    await edit(user)
    await change(user, '')
    await user.click(save())
    expect(screen.getByText('Please enter your full name.')).toBeInTheDocument()
    expect(nameInput()).toHaveAttribute('aria-invalid', 'true')
    expect(nameInput()).toHaveFocus()
    await change(user, 'A')
    await user.click(save())
    expect(screen.getByText('Enter a name between 2 and 100 characters.')).toBeInTheDocument()
    expect(updateAccount).not.toHaveBeenCalled()
  })

  it('rejects whitespace-only changes', async () => {
    const { user, updateAccount } = open()
    await edit(user)
    await change(user, '  Test User  ')
    await user.click(save())
    expect(screen.getByRole('alert')).toHaveTextContent('No changes to save.')
    expect(updateAccount).not.toHaveBeenCalled()
  })

  it('sends only the trimmed changed name and updates the sidebar', async () => {
    const { user, updateAccount } = open()
    await edit(user)
    await change(user, ' New Name ')
    await user.click(save())
    expect(updateAccount).toHaveBeenCalledExactlyOnceWith({ fullName: 'New Name' })
    expect(await within(account()).findByText('New Name')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Account' })).getByText('New Name')).toBeInTheDocument()
    expect(screen.getByText('Account information updated.')).toBeInTheDocument()
    expect(within(account()).getByRole('button', { name: 'Edit profile' })).toHaveFocus()
  })

  it('cancels without persisting and resets the draft when reopened', async () => {
    const { user, updateAccount } = open()
    await edit(user)
    await change(user, 'Discard Me')
    await user.click(within(account()).getByRole('button', { name: 'Cancel' }))
    expect(within(account()).getByText('Test User')).toBeInTheDocument()
    expect(within(account()).getByRole('button', { name: 'Edit profile' })).toHaveFocus()
    await edit(user)
    expect(nameInput()).toHaveValue('Test User')
    expect(updateAccount).not.toHaveBeenCalled()
  })

  it('disables duplicate saves and cancel while awaiting a response', async () => {
    let resolve
    const pending = new Promise(r => { resolve = r })
    const { user, updateAccount } = open(vi.fn().mockReturnValue(pending))
    await edit(user)
    await change(user, 'New Name')
    await user.click(save())
    const saving = within(account()).getByRole('button', { name: 'Saving...' })
    expect(saving).toBeDisabled()
    expect(nameInput()).toBeDisabled()
    expect(within(account()).getByRole('button', { name: 'Cancel' })).toBeDisabled()
    await user.click(saving)
    expect(updateAccount).toHaveBeenCalledTimes(1)
    await act(async () => resolve({ ...original, fullName: 'New Name' }))
    expect(await within(account()).findByText('New Name')).toBeInTheDocument()
  })

  it('maps server field errors and preserves the draft', async () => {
    const { user } = open(vi.fn().mockRejectedValue(new ApiError(400, 'VALIDATION_ERROR', {
      errors: [{ field: 'fullName', message: 'Server rejected name.' }],
    })))
    await edit(user)
    await change(user, 'New Name')
    await user.click(save())
    expect(await screen.findByText('Server rejected name.')).toBeInTheDocument()
    expect(nameInput()).toHaveValue('New Name')
    expect(save()).toBeEnabled()
    expect(within(screen.getByRole('group', { name: 'Account' })).getByText('Test User')).toBeInTheDocument()
  })

  it('shows a recoverable error when a save fails', async () => {
    const update = vi.fn().mockRejectedValueOnce(new Error('Network')).mockResolvedValueOnce({ ...original, fullName: 'New Name' })
    const { user } = open(update)
    await edit(user)
    await change(user, 'New Name')
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.')
    expect(nameInput()).toHaveValue('New Name')
    await user.click(save())
    expect(await within(account()).findByText('New Name')).toBeInTheDocument()
  })
})

describe('CDK-92 Change password', () => {
  it('opens the existing edit form from Security, focuses the password and restores focus on cancel', async () => {
    const { user, updateAccount } = open()
    await user.click(within(account()).getByRole('button', { name: 'Change password' }))
    expect(screen.getByLabelText('Current password')).toHaveFocus()
    expect(nameInput()).toHaveValue('Test User')
    await user.type(screen.getByLabelText('Current password'), 'OldPass1!')
    await user.click(within(account()).getByRole('button', { name: 'Cancel' }))
    expect(within(account()).getByRole('button', { name: 'Change password' })).toHaveFocus()
    expect(updateAccount).not.toHaveBeenCalled()
    await user.click(within(account()).getByRole('button', { name: 'Change password' }))
    expect(screen.getByLabelText('Current password')).toHaveValue('')
  })

  const password = () => screen.getByLabelText('New password')
  const confirmation = () => screen.getByLabelText('Confirm new password')
  async function fill(user, first, second = first) {
    await user.type(screen.getByLabelText('Current password'), 'OldPass1!')
    await user.type(password(), first)
    if (second) await user.type(confirmation(), second)
  }

  it('starts with empty, masked and optional password fields', async () => {
    const { user } = open()
    await edit(user)
    expect(screen.getByLabelText('Current password')).toHaveValue('')
    expect(password()).toHaveValue('')
    expect(confirmation()).toHaveValue('')
    expect(password()).toHaveAttribute('type', 'password')
    expect(confirmation()).toHaveAttribute('type', 'password')
    expect(password()).toHaveAttribute('autocomplete', 'new-password')
    expect(confirmation()).toHaveAttribute('autocomplete', 'new-password')
    expect(password()).not.toBeRequired()
    const toggle = within(password().closest('.password-input')).getByRole('button', { name: 'Show password' })
    await user.click(toggle)
    expect(password()).toHaveAttribute('type', 'text')
    expect(confirmation()).toHaveAttribute('type', 'password')
    await user.click(within(password().closest('.password-input')).getByRole('button', { name: 'Hide password' }))
    expect(password()).toHaveAttribute('type', 'password')
  })

  it('rejects weak passwords and missing confirmation', async () => {
    const { user, updateAccount } = open()
    await edit(user)
    await fill(user, 'short', '')
    await user.click(save())
    expect(screen.getByText('Password must be between 8 and 72 characters.')).toBeInTheDocument()
    expect(screen.getByText('Please confirm your new password.')).toBeInTheDocument()
    expect(password()).toHaveFocus()
    expect(updateAccount).not.toHaveBeenCalled()
  })

  it('rejects mismatched confirmation and confirmation-only', async () => {
    const { user, updateAccount } = open()
    await edit(user)
    await fill(user, 'StrongPass1!', 'DifferentPass1!')
    await user.click(save())
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument()
    expect(confirmation()).toHaveFocus()
    await user.clear(password())
    await user.click(save())
    expect(screen.getByText('Enter a new password.')).toBeInTheDocument()
    expect(updateAccount).not.toHaveBeenCalled()
  })

  it('sends only the password pair verbatim and clears both after success', async () => {
    const { user, updateAccount } = open(vi.fn().mockResolvedValue(original))
    await edit(user)
    await fill(user, ' StrongPass1! ')
    await user.click(save())
    expect(updateAccount).toHaveBeenCalledExactlyOnceWith({
      currentPassword: 'OldPass1!', newPassword: ' StrongPass1! ', confirmPassword: ' StrongPass1! ',
    })
    expect(await screen.findByText('Account information updated.')).toBeInTheDocument()
    await edit(user)
    expect(screen.getByLabelText('Current password')).toHaveValue('')
    expect(password()).toHaveValue('')
    expect(confirmation()).toHaveValue('')
    expect(nameInput()).toHaveValue(original.fullName)
  })

  it('sends name and password in a single PATCH payload', async () => {
    const { user, updateAccount } = open()
    await edit(user)
    await change(user, ' New Name ')
    await fill(user, 'StrongPass1!')
    await user.click(save())
    expect(updateAccount).toHaveBeenCalledExactlyOnceWith({
      fullName: 'New Name', currentPassword: 'OldPass1!', newPassword: 'StrongPass1!', confirmPassword: 'StrongPass1!',
    })
    expect(await within(account()).findByText('New Name')).toBeInTheDocument()
  })

  it('cancels password changes and clears inputs when reopened', async () => {
    const { user, updateAccount } = open()
    await edit(user)
    await fill(user, 'StrongPass1!')
    await user.click(within(account()).getByRole('button', { name: 'Cancel' }))
    await edit(user)
    expect(screen.getByLabelText('Current password')).toHaveValue('')
    expect(password()).toHaveValue('')
    expect(confirmation()).toHaveValue('')
    expect(updateAccount).not.toHaveBeenCalled()
  })

  it('maps password validation errors and clears secrets after a failed request', async () => {
    const { user } = open(vi.fn().mockRejectedValue(new ApiError(400, 'VALIDATION_ERROR', {
      errors: [
        { field: 'newPassword', message: 'Server rejected password.' },
        { field: 'confirmPassword', message: 'Server rejected confirmation.' },
      ],
    })))
    await edit(user)
    await fill(user, 'StrongPass1!')
    await user.click(save())
    expect(await screen.findByText('Server rejected password.')).toBeInTheDocument()
    expect(screen.getByText('Server rejected confirmation.')).toBeInTheDocument()
    expect(screen.getByLabelText('Current password')).toHaveValue('')
    expect(password()).toHaveValue('')
    expect(confirmation()).toHaveValue('')
    expect(save()).toBeEnabled()
    expect(screen.queryByText('Account information updated.')).not.toBeInTheDocument()
  })

  it('disables both passwords and toggles during the request', async () => {
    let resolve
    const pending = new Promise(r => { resolve = r })
    const { user, updateAccount } = open(vi.fn().mockReturnValue(pending))
    await edit(user)
    await fill(user, 'StrongPass1!')
    await user.click(save())
    expect(password()).toBeDisabled()
    expect(confirmation()).toBeDisabled()
    for (const toggle of within(account()).getAllByRole('button', { name: 'Show password' })) expect(toggle).toBeDisabled()
    await user.click(within(account()).getByRole('button', { name: 'Saving...' }))
    expect(updateAccount).toHaveBeenCalledTimes(1)
    await act(async () => resolve(original))
    expect(await screen.findByText('Account information updated.')).toBeInTheDocument()
  })
})
