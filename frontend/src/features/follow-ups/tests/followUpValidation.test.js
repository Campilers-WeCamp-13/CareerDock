import { describe, expect, it } from 'vitest'
import { validateFollowUp } from '../utils/followUpValidation'
import {
  getFollowUpFormValues,
  isFollowUpDraftUnchanged,
  toFollowUpDraft,
} from '../utils/followUpFormValues'
import { FOLLOW_UP_TITLE_MAX, FOLLOW_UP_DESCRIPTION_MAX } from '../followUpConstants'

const applications = [{ id: 1, companyName: 'Nova Tech', jobTitle: 'Backend Intern' }]

const valid = {
  applicationId: '1',
  title: 'Send thank-you email',
  description: 'After the HR call',
  dueDate: '2026-12-20',
  dueTime: '14:30',
  status: 'PENDING',
  reminderMinutes: '1440',
}

const validate = overrides => validateFollowUp({ ...valid, ...overrides }, { applications })

describe('follow-up validation', () => {
  it('accepts a complete task', () => {
    expect(validate()).toEqual({})
  })

  it.each(['', '2'])('rejects a title of %s', title => {
    expect(validate({ title })).toHaveProperty('title')
  })

  it('accepts the shortest and longest allowed title', () => {
    expect(validate({ title: 'abc' })).toEqual({})
    expect(validate({ title: 'a'.repeat(FOLLOW_UP_TITLE_MAX) })).toEqual({})
  })

  it('rejects a title or description beyond the limit', () => {
    expect(validate({ title: 'a'.repeat(FOLLOW_UP_TITLE_MAX + 1) })).toHaveProperty('title')
    expect(validate({ description: 'a'.repeat(FOLLOW_UP_DESCRIPTION_MAX + 1) })).toHaveProperty('description')
  })

  it('trims before measuring the title', () => {
    expect(validate({ title: '   ab   ' })).toHaveProperty('title')
    expect(validate({ title: '   abc   ' })).toEqual({})
  })

  it.each(['', '2026-02-30', 'tomorrow'])('rejects due date %s', dueDate => {
    expect(validate({ dueDate })).toHaveProperty('dueDate')
  })

  // The contract allows a past due date: the task simply becomes overdue.
  it('accepts a past due date', () => {
    expect(validate({ dueDate: '2020-01-01' })).toEqual({})
  })

  it.each(['', '99'])('rejects application %s', applicationId => {
    expect(validate({ applicationId })).toHaveProperty('applicationId')
  })

  it('rejects an unknown status or reminder', () => {
    expect(validate({ status: 'OVERDUE' })).toHaveProperty('status')
    expect(validate({ reminderMinutes: '7' })).toHaveProperty('reminderMinutes')
  })
})

describe('follow-up form values', () => {
  it('defaults a new task to pending with the default reminder', () => {
    const values = getFollowUpFormValues(null)
    expect(values.status).toBe('PENDING')
    expect(values.reminderMinutes).toBe('1440')
    expect(values.applicationId).toBe('')
  })

  it('applies a prefill without overriding an existing record', () => {
    expect(getFollowUpFormValues(null, { applicationId: 4, dueDate: '2026-12-24' }))
      .toMatchObject({ applicationId: '4', dueDate: '2026-12-24' })
    expect(getFollowUpFormValues({ applicationId: 1, dueDate: '2026-12-20' }, { dueDate: '2026-12-24' }))
      .toMatchObject({ dueDate: '2026-12-20' })
  })

  it('converts form strings into a typed draft', () => {
    expect(toFollowUpDraft(valid)).toEqual({
      applicationId: 1,
      title: 'Send thank-you email',
      description: 'After the HR call',
      dueDate: '2026-12-20',
      dueTime: '14:30',
      status: 'PENDING',
      reminderMinutes: 1440,
    })
  })

  // Validation requires a time, but a record the API returned carries none, so
  // the draft still has to express "no appointment" as one value.
  it('keeps a due time on the draft and trims an empty one away', () => {
    expect(toFollowUpDraft({ ...valid, dueTime: '09:05', reminderMinutes: '15' }))
      .toMatchObject({ dueTime: '09:05', reminderMinutes: 15 })
    expect(toFollowUpDraft({ ...valid, dueTime: '  ' })).toMatchObject({ dueTime: null })
  })

  it('reads the due time back into the form, empty when the task has none', () => {
    expect(getFollowUpFormValues({ dueTime: '09:05' })).toMatchObject({ dueTime: '09:05' })
    expect(getFollowUpFormValues(null)).toMatchObject({ dueTime: '' })
  })

  it('detects an unchanged draft, ignoring whitespace the user removed', () => {
    const record = {
      applicationId: 1, title: 'Send thank-you email', description: 'After the HR call',
      dueDate: '2026-12-20', dueTime: '14:30', status: 'PENDING', reminderMinutes: 1440,
    }
    expect(isFollowUpDraftUnchanged(toFollowUpDraft(valid), record)).toBe(true)
    expect(isFollowUpDraftUnchanged(toFollowUpDraft({ ...valid, title: '  Send thank-you email  ' }), record)).toBe(true)
    expect(isFollowUpDraftUnchanged(toFollowUpDraft({ ...valid, dueDate: '2026-12-21' }), record)).toBe(false)
    expect(isFollowUpDraftUnchanged(toFollowUpDraft(valid), null)).toBe(false)
  })
})

describe('due time', () => {
  const timed = overrides => validate({ dueTime: '14:30', reminderMinutes: '15', ...overrides })

  it.each(['', '   ', undefined])('requires a time, and %s is not one', dueTime => {
    expect(validate({ dueTime })).toHaveProperty('dueTime', 'Choose a due time.')
  })

  it('accepts a valid appointment time', () => {
    expect(timed()).toEqual({})
    expect(timed({ dueTime: '00:00' })).toEqual({})
    expect(timed({ dueTime: '23:59' })).toEqual({})
  })

  it.each(['24:00', '12:60', '9:30', '0930', 'noon', '14:30:00'])('rejects the time %s', dueTime => {
    expect(timed({ dueTime })).toHaveProperty('dueTime')
  })

  it.each(['0', '1440', '5', '10', '15', '30', '60', '2880', '4320', '11520'])(
    'accepts the offset %s with or without a time', reminderMinutes => {
      expect(validate({ reminderMinutes })).toEqual({})
      expect(timed({ reminderMinutes })).toEqual({})
    },
  )

  it.each(['7', '90', '1441', '-15', 'soon'])(
    'still rejects the offset %s, which is on no list', reminderMinutes => {
      expect(validate({ reminderMinutes })).toHaveProperty('reminderMinutes')
      expect(timed({ reminderMinutes })).toHaveProperty('reminderMinutes')
    },
  )
})
