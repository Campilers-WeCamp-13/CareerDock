import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { updateApplication } = vi.hoisted(() => ({ updateApplication: vi.fn() }))
vi.mock('../services/applicationService', () => ({ updateApplication }))

import StatusTimelineDialog from '../components/StatusTimelineDialog'

const APPLICATION = {
  id: 4,
  companyName: 'Acme Vietnam',
  status: 'INTERVIEW',
  appliedDate: '2026-12-01',
  inProgressDate: '2026-12-05',
  interviewDate: '2026-12-10',
  offerDate: null,
}

function renderDialog(overrides = {}) {
  const onClose = vi.fn()
  const onSaved = vi.fn()
  render(
    <StatusTimelineDialog
      application={{ ...APPLICATION, ...overrides }}
      onClose={onClose}
      onSaved={onSaved}
    />,
  )
  return { onClose, onSaved }
}

const setDate = (label, value) =>
  fireEvent.change(screen.getByLabelText(new RegExp(label)), { target: { value } })

beforeEach(() => {
  updateApplication.mockReset()
    .mockImplementation((_id, changes) => ({ ...APPLICATION, ...changes }))
})
afterEach(cleanup)

describe('edit status timeline dialog', () => {
  it('loads the dates the application already carries', () => {
    renderDialog()
    expect(screen.getByLabelText(/Applied date/)).toHaveValue('2026-12-01')
    expect(screen.getByLabelText(/In Progress date/)).toHaveValue('2026-12-05')
    expect(screen.getByLabelText(/Interview date/)).toHaveValue('2026-12-10')
    expect(screen.getByLabelText(/Offer date/)).toHaveValue('')
  })

  it('saves a corrected date and sends only the timeline fields', async () => {
    const user = userEvent.setup()
    const { onSaved } = renderDialog()

    setDate('Interview date', '2026-12-12')
    await user.click(screen.getByRole('button', { name: 'Save dates' }))

    expect(updateApplication).toHaveBeenCalledWith(4, {
      appliedDate: '2026-12-01',
      inProgressDate: '2026-12-05',
      interviewDate: '2026-12-12',
      offerDate: null,
    })
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ interviewDate: '2026-12-12' }))
  })

  it('clears a stage when its date is emptied', async () => {
    const user = userEvent.setup()
    renderDialog()

    setDate('In Progress date', '')
    await user.click(screen.getByRole('button', { name: 'Save dates' }))

    expect(updateApplication).toHaveBeenCalledWith(4, expect.objectContaining({
      inProgressDate: null,
    }))
  })

  it('refuses a milestone that falls before the applied date', async () => {
    const user = userEvent.setup()
    renderDialog()

    setDate('In Progress date', '2026-11-20')
    await user.click(screen.getByRole('button', { name: 'Save dates' }))

    expect(screen.getByText('In Progress date cannot be before the applied date.'))
      .toBeInTheDocument()
    expect(updateApplication).not.toHaveBeenCalled()
  })

  it('keeps the dialog open and explains a failed save', async () => {
    const user = userEvent.setup()
    updateApplication.mockRejectedValue(new Error('offline'))
    const { onSaved } = renderDialog()

    await user.click(screen.getByRole('button', { name: 'Save dates' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not save these dates.')
    expect(onSaved).not.toHaveBeenCalled()
  })
})
