import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import NotificationPreferences from '../components/NotificationPreferences'
import { getInactivityThreshold, getNotificationPreferenceScope, saveInactivityThreshold } from '../../../shared/notifications/notificationPreferences'
import { useInactivityThreshold } from '../../../shared/notifications/useInactivityThreshold'

import { request } from '../../../shared/api/client'

vi.mock('../../../shared/api/client', () => ({ request: vi.fn() }))

const account = { id: 1 }
const other = { id: 2 }
const scope = getNotificationPreferenceScope(account)
const field = () => screen.getByRole('spinbutton', { name: 'Inactivity threshold in days' })
const save = () => within(screen.getByRole('region', { name: 'Notification preferences' })).getByRole('button', { name: 'Save' })
const change = value => fireEvent.change(field(), { target: { value } })
const showToast = vi.fn()

function open(user = account) {
  return render(<NotificationPreferences key={user.id} user={user} showToast={showToast} />)
}

beforeEach(() => {
  localStorage.clear()
  showToast.mockClear()
  request.mockReset()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  localStorage.clear()
})

describe('Settings notification preferences', () => {
  it('shows default 14, saves the selected threshold and updates the preview', () => {
    open()
    expect(field()).toHaveValue(14)
    change('30')
    expect(screen.getByText(/no status update for 14 days/)).toBeInTheDocument()
    fireEvent.click(save())
    expect(getInactivityThreshold(scope)).toBe(30)
    expect(showToast).toHaveBeenCalledWith('Application inactivity warning set to 30 days.')
    expect(screen.getByText(/no status update for 30 days/)).toBeInTheDocument()
  })
  it.each(['', '0', '366', '1.5', '-1', '1e2'])('rejects invalid input %s and keeps the saved preference', value => {
    open()
    change(value)
    fireEvent.click(save())
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole number between 1 and 365 days.')
    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(field()).toHaveFocus()
    expect(getInactivityThreshold(scope)).toBe(14)
    expect(showToast).toHaveBeenCalledWith('Enter a whole number between 1 and 365 days.')
  })
  it('persists after remount, shows singular day, and keeps accounts separate', () => {
    const view = open()
    change('1')
    fireEvent.click(save())
    expect(screen.getByText(/no status update for 1 day\./)).toBeInTheDocument()
    view.unmount()
    const second = open(other)
    expect(field()).toHaveValue(14)
    second.unmount()
    open()
    expect(field()).toHaveValue(1)
  })
  it('updates another consumer on save and syncs a clean input when preference changes', () => {
    function Reader() {
      const days = useInactivityThreshold(account)
      return <output aria-label="Shared threshold">{days}</output>
    }
    render(<><NotificationPreferences user={account} showToast={showToast} /><Reader /></>)
    change('21')
    fireEvent.click(save())
    expect(screen.getByLabelText('Shared threshold')).toHaveTextContent('21')
    act(() => saveInactivityThreshold(scope, 40))
    expect(field()).toHaveValue(40)
    expect(screen.getByLabelText('Shared threshold')).toHaveTextContent('40')
  })
  it('reports unavailable browser storage without a success toast', () => {
    open()
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('Blocked') })
    change('21')
    fireEvent.click(save())
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save your notification preference.')
    expect(showToast).not.toHaveBeenCalled()
    expect(screen.getByText(/no status update for 14 days/)).toBeInTheDocument()
  })
})

const emailSwitch = () => screen.getByRole('switch', { name: 'Email notifications for interviews' })
describe('Contract notification preferences', () => {
  it('mock defaults to enabled, saves independently, and isolates accounts', () => {
    const view = open()
    expect(emailSwitch()).toBeChecked()
    fireEvent.click(emailSwitch())
    expect(emailSwitch()).not.toBeChecked()
    expect(screen.getByText('Off', { exact: true })).toBeInTheDocument()
    expect(showToast).toHaveBeenCalledWith('Email notifications for interviews disabled.')
    expect(field()).toHaveValue(14)
    view.unmount()
    const second = open(other)
    expect(emailSwitch()).toBeChecked()
    second.unmount()
    open()
    expect(emailSwitch()).not.toBeChecked()
    expect(request).not.toHaveBeenCalled()
  })

  it('loads real settings and patches only the edited field', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    const writes = vi.spyOn(localStorage, 'setItem')
    request.mockResolvedValueOnce({ inactivityThresholdDays: 20, interviewEmailEnabled: false })
    open()
    expect(save()).toBeDisabled()
    await waitFor(() => expect(field()).toHaveValue(20))
    expect(emailSwitch()).not.toBeChecked()
    expect(request).toHaveBeenNthCalledWith(1, 'GET', '/settings/notifications')
    request.mockResolvedValueOnce({ inactivityThresholdDays: 20, interviewEmailEnabled: true })
    fireEvent.click(emailSwitch())
    await waitFor(() => expect(emailSwitch()).toBeChecked())
    expect(request).toHaveBeenNthCalledWith(2, 'PATCH', '/settings/notifications', { interviewEmailEnabled: true })
    expect(showToast).toHaveBeenCalledWith('Email notifications for interviews enabled.')
    request.mockResolvedValueOnce({ inactivityThresholdDays: 35, interviewEmailEnabled: true })
    change('35')
    fireEvent.click(save())
    await waitFor(() => expect(screen.getByText(/no status update for 35 days/)).toBeInTheDocument())
    expect(request).toHaveBeenNthCalledWith(3, 'PATCH', '/settings/notifications', { inactivityThresholdDays: 35 })
    expect(writes).not.toHaveBeenCalled()
  })

  it('keeps unsupported real API disabled without fake save', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    request.mockRejectedValueOnce({ status: 404 })
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('currently unavailable')
    expect(save()).toBeDisabled()
    expect(emailSwitch()).toBeDisabled()
    expect(showToast).not.toHaveBeenCalled()
    request.mockResolvedValueOnce({ inactivityThresholdDays: 14, interviewEmailEnabled: true })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(save()).toBeEnabled())
  })

  it('keeps last confirmed value when real PATCH fails', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    request.mockResolvedValueOnce({ inactivityThresholdDays: 14, interviewEmailEnabled: true })
    open()
    await waitFor(() => expect(emailSwitch()).toBeEnabled())
    request.mockRejectedValueOnce({ status: 500 })
    fireEvent.click(emailSwitch())
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save')
    expect(emailSwitch()).toBeChecked()
    expect(showToast).not.toHaveBeenCalled()
  })
})
