import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FollowUpFormDialog from '../components/FollowUpFormDialog'
import { ApiError } from '../../../shared/api/client'

const applications = [
  { id: 1, companyName: 'Nova Tech', jobTitle: 'Backend Intern' },
  { id: 2, companyName: 'Acme Labs', jobTitle: 'QA Engineer' },
]

const RECORD = {
  id: 7, applicationId: 1, title: 'Send thank-you email', description: 'After the HR call',
  dueDate: '2026-12-20', status: 'PENDING',
}

function renderForm(props = {}) {
  const onSave = props.onSave ?? vi.fn().mockResolvedValue(undefined)
  const onClose = props.onClose ?? vi.fn()
  render(
    <FollowUpFormDialog
      followUp={props.followUp ?? null}
      prefill={props.prefill}
      applications={applications}
      onSave={onSave}
      onClose={onClose}
      onDelete={props.onDelete}
    />,
  )
  return { onSave, onClose }
}

afterEach(cleanup)

describe('follow-up form', () => {
  it('opens as Add with an empty application', () => {
    renderForm()
    expect(screen.getByRole('heading', { name: 'Add follow-up' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Application/)).toHaveValue('')
  })

  it('opens as Edit with the record loaded', () => {
    renderForm({ followUp: RECORD })
    expect(screen.getByRole('heading', { name: 'Edit follow-up' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Task title/)).toHaveValue('Send thank-you email')
    expect(screen.getByLabelText(/Due date/)).toHaveValue('2026-12-20')
  })

  it('preselects the application a prefill names', () => {
    renderForm({ prefill: { applicationId: 2, dueDate: '2026-12-24' } })
    expect(screen.getByLabelText(/Application/)).toHaveValue('2')
    expect(screen.getByLabelText(/Due date/)).toHaveValue('2026-12-24')
  })

  it('reports missing fields and does not call onSave', async () => {
    const { onSave } = renderForm()
    await userEvent.click(screen.getByRole('button', { name: 'Add follow-up' }))
    expect(screen.getByText('Select an existing application for this follow-up.')).toBeInTheDocument()
    expect(screen.getByText('Enter a task title.')).toBeInTheDocument()
    expect(screen.getByText('Choose a due date.')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('submits a typed draft and closes', async () => {
    const { onSave, onClose } = renderForm()
    await userEvent.selectOptions(screen.getByLabelText(/Application/), '1')
    await userEvent.type(screen.getByLabelText(/Task title/), 'Send thank-you email')
    await userEvent.type(screen.getByLabelText(/Due date/), '2026-12-20')
    await userEvent.click(screen.getByRole('button', { name: 'Add follow-up' }))

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ applicationId: 1, title: 'Send thank-you email', dueDate: '2026-12-20' }),
      null,
    )
    expect(onClose).toHaveBeenCalled()
  })

  it('passes the record id when editing', async () => {
    const { onSave } = renderForm({ followUp: RECORD })
    await userEvent.clear(screen.getByLabelText(/Task title/))
    await userEvent.type(screen.getByLabelText(/Task title/), 'Chase the referral')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ title: 'Chase the referral' }), 7)
  })

  it('shows API field errors and keeps the dialog open', async () => {
    const onSave = vi.fn().mockRejectedValue(new ApiError(400, 'VALIDATION_ERROR', {
      message: 'Some fields are invalid.',
      errors: [{ field: 'title', message: 'Title already used.' }],
    }))
    const { onClose } = renderForm({ followUp: RECORD, onSave })
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Title already used.')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('shows a generic message when the save fails without field errors', async () => {
    const onSave = vi.fn().mockRejectedValue(new ApiError(500, 'SERVER_ERROR'))
    renderForm({ followUp: RECORD, onSave })
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('We could not save this follow-up. Please try again.')
  })

  it('offers Delete only when editing', async () => {
    const onDelete = vi.fn()
    renderForm({ followUp: RECORD, onDelete })
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledWith(RECORD)

    cleanup()
    renderForm({ onDelete })
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })
})

describe('what the form does not ask for', () => {
  it('asks for a day only: no time, no format, and no reminder schedule', () => {
    renderForm()
    expect(screen.queryByLabelText(/Due time/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Time format/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Reminder/)).not.toBeInTheDocument()
  })
})
