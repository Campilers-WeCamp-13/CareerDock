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
  status: 'PENDING',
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

  it('rejects an unknown status', () => {
    expect(validate({ status: 'OVERDUE' })).toHaveProperty('status')
  })
})

describe('follow-up form values', () => {
  it('defaults a new task to pending', () => {
    const values = getFollowUpFormValues(null)
    expect(values.status).toBe('PENDING')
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
      status: 'PENDING',
    })
  })

  // A record saved before Sprint 3 can still carry a time. It is not a form
  // field any more, so it must not reach the draft or count as a change.
  it('keeps a leftover due time off the draft', () => {
    expect(toFollowUpDraft({ ...valid, dueTime: '09:05' })).not.toHaveProperty('dueTime')
    expect(getFollowUpFormValues({ dueTime: '09:05' })).not.toHaveProperty('dueTime')
    expect(isFollowUpDraftUnchanged(
      toFollowUpDraft(valid),
      { ...valid, applicationId: 1, dueTime: '14:30' },
    )).toBe(true)
  })

  it('detects an unchanged draft, ignoring whitespace the user removed', () => {
    const record = {
      applicationId: 1, title: 'Send thank-you email', description: 'After the HR call',
      dueDate: '2026-12-20', status: 'PENDING',
    }
    expect(isFollowUpDraftUnchanged(toFollowUpDraft(valid), record)).toBe(true)
    expect(isFollowUpDraftUnchanged(toFollowUpDraft({ ...valid, title: '  Send thank-you email  ' }), record)).toBe(true)
    expect(isFollowUpDraftUnchanged(toFollowUpDraft({ ...valid, dueDate: '2026-12-21' }), record)).toBe(false)
    expect(isFollowUpDraftUnchanged(toFollowUpDraft(valid), null)).toBe(false)
  })
})

describe('fields the form no longer sends', () => {
  it('takes no interest in a time or a reminder offset, valid or not', () => {
    expect(validate({ dueTime: '14:30' })).toEqual({})
    expect(validate({ dueTime: 'noon', timeFormat: 'am/pm' })).toEqual({})
    expect(validate({ reminderMinutes: '7' })).toEqual({})
    expect(validate({ reminderMinutes: '1440' })).toEqual({})
  })

  it('leaves the reminder off the draft entirely', () => {
    expect(toFollowUpDraft(valid)).not.toHaveProperty('reminderMinutes')
    expect(getFollowUpFormValues(null)).not.toHaveProperty('reminderMinutes')
  })
})
