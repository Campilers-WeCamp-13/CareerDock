import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import InterviewFormDialog from '../components/InterviewFormDialog'
import { getInterviewFormValues, toInterviewDraft } from '../utils/interviewFormValues'

const APPLICATIONS = [
  { id: 1, companyName: 'Acme', jobTitle: 'Frontend Developer' },
  { id: 2, companyName: 'Nova', jobTitle: 'Software Engineer' },
]
const DATE = '2099-12-17'
const EXISTING = {
  id: 10,
  applicationId: 1,
  round: 'Technical interview',
  type: 'ONLINE',
  interviewDate: DATE,
  interviewTime: '14:30',
  timeFormat: '12h',
  durationMinutes: 60,
  reminderMinutes: 30,
  color: 'purple',
  meetingLink: 'https://meet.google.com/example',
  skills: ['React', 'SQL'],
  notes: 'Review React hooks',
  lessons: 'Prepare examples',
  status: 'SCHEDULED',
}

afterEach(cleanup)

const field = name => screen.getByRole('textbox', { name })
const select = name => screen.getByRole('combobox', { name })
const change = (element, value) => fireEvent.change(element, { target: { value } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save interview' }))

function open(props = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined)
  const onClose = vi.fn()
  render(
    <InterviewFormDialog
      applications={APPLICATIONS}
      interviews={[]}
      onSave={onSave}
      onClose={onClose}
      {...props}
    />,
  )
  return { onSave, onClose }
}

function fill({ meetingLink = 'https://meet.google.com/example' } = {}) {
  change(select(/^Application/), '1')
  change(field(/^Interview round/), '  Technical interview  ')
  change(select(/^Interview type/), 'ONLINE')
  change(screen.getByLabelText(/^Interview date/), DATE)
  change(field(/^Interview time/), '14:30')
  change(select(/^Duration/), '60')
  change(field(/^Meeting Link/), meetingLink)
}

describe('CDK-84 interview form model', () => {
  it('creates a fresh model with application/date/time prefilled from a calendar slot', () => {
    expect(getInterviewFormValues(null, {
      applicationId: 2, interviewDate: DATE, interviewTime: '00:00',
    })).toMatchObject({
      applicationId: '2', interviewDate: DATE, interviewTime: '00:00',
      timeFormat: '24h', color: 'blue', status: 'SCHEDULED',
    })
  })

  it('hydrates the 12-hour display without modifying the saved record', () => {
    const record = Object.freeze({ ...EXISTING, skills: Object.freeze([...EXISTING.skills]) })
    expect(getInterviewFormValues(record)).toMatchObject({
      applicationId: '1', interviewTime: '2:30 PM',
      durationMinutes: '60', skills: 'React, SQL', color: 'purple',
    })
    expect(record.interviewTime).toBe('14:30')
  })

  it('normalizes a validated form to a canonical internal draft, not an API payload', () => {
    const values = {
      ...getInterviewFormValues(EXISTING),
      round: '  Technical interview  ',
      skills: '  React, SQL ',
      meetingLink: ' https://meet.google.com/example ',
    }
    expect(toInterviewDraft(values, APPLICATIONS)).toEqual({
      ...Object.fromEntries(Object.entries(EXISTING).filter(([key]) => key !== 'id')),
    })
  })

  it('defaults to Blue and 24-hour if legacy records have no preferences', () => {
    expect(getInterviewFormValues({ ...EXISTING, color: null, timeFormat: null }))
      .toMatchObject({ color: 'blue', timeFormat: '24h', interviewTime: '14:30' })
  })
})

describe('CDK-84 interview form rendering and validation', () => {
  it('groups date, time format and reminder controls in the intended reading order', () => {
    open()
    const date = screen.getByLabelText(/^Interview date/).closest('.field')
    const time = field(/^Interview time/).closest('.field')
    const format = select(/^Time format/).closest('.field')
    const duration = select(/^Duration/).closest('.field')
    const reminder = select(/^Reminder/).closest('.field')
    expect(date).toHaveClass('span-2')
    expect(date.nextElementSibling).toBe(time)
    expect(time.nextElementSibling).toBe(format)
    expect(format.nextElementSibling).toBe(duration)
    expect(duration.nextElementSibling).toBe(reminder)
    expect(reminder).not.toHaveClass('span-2')
  })

  it('renders the Add dialog with all required PRD controls and defaults', () => {
    open()
    expect(screen.getByRole('dialog', { name: 'Add interview' })).toBeInTheDocument()
    expect(select(/^Application/)).toHaveValue('')
    expect(screen.getByRole('option', { name: 'Acme — Frontend Developer' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Nova — Software Engineer' })).toBeInTheDocument()
    expect(field(/^Interview round/)).toHaveValue('')
    expect(select(/^Interview type/)).toHaveValue('')
    expect(screen.getByLabelText(/^Interview date/)).toHaveValue('')
    expect(field(/^Interview time/)).toHaveValue('')
    expect(select(/^Time format/)).toHaveValue('24h')
    expect(select(/^Duration/)).toHaveValue('')
    expect(select(/^Reminder/)).toHaveValue('15')
    expect(within(select(/^Reminder/)).getAllByRole('option')).toHaveLength(8)
    expect(select(/^Reminder/)).toHaveAttribute('aria-required', 'true')
    expect(within(screen.getByRole('group', { name: 'Calendar color' })).getAllByRole('radio')).toHaveLength(7)
    expect(screen.getByRole('radio', { name: 'Blue' })).toBeChecked()
    expect(field(/^Meeting Link/)).toBeInTheDocument()
    expect(field(/^Skills to prepare/)).toBeInTheDocument()
    expect(field(/^Interview notes/)).toBeInTheDocument()
    expect(field(/^Lessons learned/)).toBeInTheDocument()
    expect(select(/^Interview status/)).toHaveValue('SCHEDULED')
  })

  it('prefills a linked application and calendar slot for Create', () => {
    open({ prefill: { applicationId: 2, interviewDate: DATE, interviewTime: '10:00' } })
    expect(select(/^Application/)).toHaveValue('2')
    expect(screen.getByLabelText(/^Interview date/)).toHaveValue(DATE)
    expect(field(/^Interview time/)).toHaveValue('10:00')
  })

  it('shows missing-field errors, focuses the first invalid control and does not save', () => {
    const { onSave, onClose } = open()
    save()
    expect(screen.getByText('Select an existing application for this interview.')).toBeInTheDocument()
    expect(screen.getByText('Choose the interview start time.')).toBeInTheDocument()
    expect(select(/^Application/)).toHaveAttribute('aria-invalid', 'true')
    expect(select(/^Application/)).toHaveFocus()
    expect(onSave).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    change(select(/^Application/), '1')
    expect(select(/^Application/)).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByText('Select an existing application for this interview.')).not.toBeInTheDocument()
  })

  it('requires a meeting URL only when appropriate and clears the previous type error', () => {
    open()
    fill({ meetingLink: '' })
    save()
    expect(screen.getByText('Enter a meeting URL for the online interview.')).toBeInTheDocument()
    expect(field(/^Meeting Link/)).toHaveAttribute('aria-required', 'true')
    change(select(/^Interview type/), 'PHONE')
    expect(field(/^Meeting Link/)).not.toHaveAttribute('aria-required')
    expect(screen.queryByText('Enter a meeting URL for the online interview.')).not.toBeInTheDocument()
    change(select(/^Interview type/), 'ON_SITE')
    expect(field(/^Meeting Link/)).toHaveAttribute('aria-required', 'true')
  })

  it('retains the time instant when switching 24-hour to 12-hour and back', () => {
    open()
    change(field(/^Interview time/), '14:30')
    change(select(/^Time format/), '12h')
    expect(field(/^Interview time/)).toHaveValue('2:30 PM')
    change(field(/^Interview time/), '12:00 AM')
    change(select(/^Time format/), '24h')
    expect(field(/^Interview time/)).toHaveValue('00:00')
  })

  it('does not erase an invalid time draft when changing the format', () => {
    open()
    change(field(/^Interview time/), 'invalid')
    change(select(/^Time format/), '12h')
    expect(field(/^Interview time/)).toHaveValue('invalid')
    save()
    expect(screen.getByText('Enter a valid time using the selected time format.')).toBeInTheDocument()
  })

  it('shows length counters and validator errors without truncating input', () => {
    const { onSave } = open()
    fill()
    change(field(/^Interview notes/), 'a'.repeat(3001))
    expect(screen.getByText('3001 / 3000')).toBeInTheDocument()
    save()
    expect(screen.getByText('Interview notes cannot exceed 3,000 characters.')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('rejects conflicting schedules across applications', () => {
    const { onSave } = open({ interviews: [{ ...EXISTING, applicationId: 2 }] })
    fill()
    save()
    expect(screen.getByText('This time overlaps with “Technical interview” at 14:30. Choose another time.')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('renders a valid Create draft and closes only after successful save', async () => {
    const { onSave, onClose } = open()
    fill()
    change(select(/^Time format/), '12h')
    change(select(/^Reminder/), '1440')
    change(field(/^Skills to prepare/), ' React, SQL ')
    fireEvent.click(screen.getByRole('radio', { name: 'Green' }))
    save()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      applicationId: 1, round: 'Technical interview', interviewTime: '14:30',
      timeFormat: '12h', durationMinutes: 60, reminderMinutes: 1440, color: 'green',
      skills: ['React', 'SQL'], status: 'SCHEDULED',
    }), null)
  })
})

describe('CDK-84 Edit form and submission lifecycle', () => {
  it('prefills all existing details, including format, color and notes', () => {
    open({ interview: EXISTING, interviews: [EXISTING] })
    expect(screen.getByRole('dialog', { name: 'Edit interview' })).toBeInTheDocument()
    expect(select(/^Application/)).toHaveValue('1')
    expect(field(/^Interview round/)).toHaveValue(EXISTING.round)
    expect(select(/^Interview type/)).toHaveValue('ONLINE')
    expect(screen.getByLabelText(/^Interview date/)).toHaveValue(DATE)
    expect(select(/^Time format/)).toHaveValue('12h')
    expect(field(/^Interview time/)).toHaveValue('2:30 PM')
    expect(select(/^Duration/)).toHaveValue('60')
    expect(select(/^Reminder/)).toHaveValue('30')
    expect(screen.getByRole('radio', { name: 'Purple' })).toBeChecked()
    expect(field(/^Meeting Link/)).toHaveValue(EXISTING.meetingLink)
    expect(field(/^Skills to prepare/)).toHaveValue('React, SQL')
    expect(field(/^Interview notes/)).toHaveValue(EXISTING.notes)
    expect(field(/^Lessons learned/)).toHaveValue(EXISTING.lessons)
    expect(select(/^Interview status/)).toHaveValue('SCHEDULED')
  })

  it('updates the same identity and can change its application without self-conflict', async () => {
    const { onSave, onClose } = open({ interview: EXISTING, interviews: [EXISTING] })
    change(select(/^Application/), '2')
    change(field(/^Interview round/), 'Final interview')
    save()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ applicationId: 2, round: 'Final interview', interviewTime: '14:30' }),
      EXISTING.id,
    )
    expect(EXISTING.applicationId).toBe(1)
    expect(EXISTING.round).toBe('Technical interview')
  })

  it.each(['Cancel', 'Close'])('discards unsaved changes with %s', action => {
    const { onSave, onClose } = open({ interview: EXISTING, interviews: [EXISTING] })
    change(field(/^Interview round/), 'Unsaved changes')
    fireEvent.click(screen.getByRole('button', { name: action }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
    expect(EXISTING.round).toBe('Technical interview')
  })

  it('handles native dialog cancel (Escape) without saving', () => {
    const { onSave, onClose } = open()
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true, bubbles: true }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('prevents duplicate submit and blocks closing while a save is pending', async () => {
    let resolveSave
    const pendingSave = vi.fn(() => new Promise(resolve => { resolveSave = resolve }))
    const { onClose } = open({ onSave: pendingSave })
    fill()
    save()
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(field(/^Interview round/)).toBeDisabled()
    fireEvent.submit(screen.getByRole('button', { name: 'Saving…' }).closest('form'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true, bubbles: true }))
    expect(pendingSave).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()

    await act(async () => { resolveSave() })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('keeps the entered values and enables retry on a failed save', async () => {
    const failingSave = vi.fn().mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce(undefined)
    const { onClose } = open({ onSave: failingSave })
    fill()
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not save this interview. Please try again.')
    expect(field(/^Interview round/)).toHaveValue('  Technical interview  ')
    expect(screen.getByRole('button', { name: 'Save interview' })).toBeEnabled()
    expect(onClose).not.toHaveBeenCalled()
    save()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(failingSave).toHaveBeenCalledTimes(2)
  })

  it('maps known backend field errors and focuses after controls become enabled', async () => {
    const failingSave = vi.fn().mockRejectedValueOnce({
      fields: { interviewTime: 'This time slot is unavailable.' },
    })
    open({ onSave: failingSave })
    fill()
    save()
    expect(await screen.findByText('This time slot is unavailable.')).toBeInTheDocument()
    expect(field(/^Interview time/)).toHaveAttribute('aria-invalid', 'true')
    expect(field(/^Interview time/)).toHaveFocus()
  })

  it('shows a generic failure when backend fields have not been mapped', async () => {
    const failingSave = vi.fn().mockRejectedValueOnce({ fields: { unknownField: 'Error' } })
    const { onClose } = open({ onSave: failingSave })
    fill()
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not save this interview.')
    expect(onClose).not.toHaveBeenCalled()
  })
})
