import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FollowUpFormDialog from '../components/FollowUpFormDialog'
import { ApiError } from '../../../shared/api/client'

const applications = [
  { id: 1, companyName: 'Nova Tech', jobTitle: 'Backend Intern' },
  { id: 2, companyName: 'Acme Labs', jobTitle: 'QA Engineer' },
]

const RECORD = {
  id: 7, applicationId: 1, title: 'Send thank-you email', description: 'After the HR call',
  dueDate: '2026-12-20', status: 'PENDING', reminderMinutes: 1440,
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
  it('opens as Add with an empty application and the default reminder', () => {
    renderForm()
    expect(screen.getByRole('heading', { name: 'Add follow-up' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Application/)).toHaveValue('')
    expect(screen.getByLabelText(/Reminder/)).toHaveValue('1440')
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

describe('appointment time', () => {
  const setTime = value =>
    fireEvent.change(screen.getByLabelText(/Due time/), { target: { value } })

  it('starts without a time, so the task is due by the end of the day', () => {
    renderForm()
    expect(screen.getByLabelText(/Due time/)).toHaveValue('')
  })

  const reminderLabels = () =>
    within(screen.getByLabelText(/Reminder/)).getAllByRole('option').map(option => option.textContent)

  const EXPECTED_REMINDERS = [
    'No reminder',
    'On the due date',
    '5 minutes before',
    '10 minutes before',
    '15 minutes before',
    '30 minutes before',
    '1 hour before',
    '1 day before',
    '2 days before',
    '1 week before',
  ]

  it('offers the same offsets, in order, with or without a time', () => {
    renderForm()
    expect(reminderLabels()).toEqual(EXPECTED_REMINDERS)

    setTime('14:30')

    expect(reminderLabels()).toEqual(EXPECTED_REMINDERS)
  })

  it('keeps the chosen offset as the time is added, moved and cleared', async () => {
    renderForm()
    await userEvent.selectOptions(screen.getByLabelText(/Reminder/), '60')

    setTime('14:30')
    expect(screen.getByLabelText(/Reminder/)).toHaveValue('60')

    setTime('16:00')
    expect(screen.getByLabelText(/Reminder/)).toHaveValue('60')

    setTime('')
    expect(screen.getByLabelText(/Reminder/)).toHaveValue('60')
  })

  it('keeps "No reminder" when a time is added, because it is a choice', async () => {
    renderForm()
    await userEvent.selectOptions(screen.getByLabelText(/Reminder/), '0')

    setTime('14:30')

    expect(screen.getByLabelText(/Reminder/)).toHaveValue('0')
  })

  it('tells the user about the alert at the appointment itself', () => {
    renderForm()
    expect(screen.queryByText(/when the task is due/)).not.toBeInTheDocument()

    setTime('09:05')

    expect(screen.getByText(/You are also alerted at 09:05/)).toBeInTheDocument()
  })

  it('saves the time on the draft', async () => {
    const { onSave } = renderForm()
    await userEvent.selectOptions(screen.getByLabelText(/Application/), '1')
    await userEvent.type(screen.getByLabelText(/Task title/), 'Call the recruiter')
    fireEvent.change(screen.getByLabelText(/Due date/), { target: { value: '2026-12-24' } })
    setTime('14:30')
    await userEvent.selectOptions(screen.getByLabelText(/Reminder/), '15')

    await userEvent.click(screen.getByRole('button', { name: 'Add follow-up' }))

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ dueDate: '2026-12-24', dueTime: '14:30', reminderMinutes: 15 }),
      null,
    )
  })

  it('saves no time when the field is left empty', async () => {
    const { onSave } = renderForm()
    await userEvent.selectOptions(screen.getByLabelText(/Application/), '1')
    await userEvent.type(screen.getByLabelText(/Task title/), 'Call the recruiter')
    fireEvent.change(screen.getByLabelText(/Due date/), { target: { value: '2026-12-24' } })

    await userEvent.click(screen.getByRole('button', { name: 'Add follow-up' }))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dueTime: null }), null)
  })
})
