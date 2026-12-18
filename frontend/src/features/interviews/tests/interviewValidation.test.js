import { describe, expect, it } from 'vitest'

import {
  createInterviewFormValues,
  splitPreparationSkills,
  validateInterview,
} from '../utils/interviewValidation'

const NOW = Date.UTC(2026, 11, 17, 7, 0) // 14:00 GMT+7
const APPLICATIONS = [{ id: 1 }, { id: 2 }]
const VALID = {
  ...createInterviewFormValues(),
  applicationId: '1',
  round: 'Technical interview',
  type: 'ONLINE',
  interviewDate: '2026-12-17',
  interviewTime: '15:00',
  durationMinutes: '60',
  meetingLink: 'https://meet.google.com/example',
}

const EXISTING = {
  id: 10,
  applicationId: 2,
  round: 'HR interview',
  interviewDate: '2026-12-17',
  interviewTime: '15:30',
  durationMinutes: 60,
  status: 'SCHEDULED',
}

function validate(overrides = {}, options = {}) {
  return validateInterview(
    { ...VALID, ...overrides },
    { applications: APPLICATIONS, now: NOW, ...options },
  )
}

function edit(overrides = {}, options = {}) {
  return validate(overrides, {
    mode: 'edit',
    editingId: EXISTING.id,
    interviews: [EXISTING],
    ...options,
  })
}

describe('CDK-84 interview form defaults', () => {
  it('uses PRD defaults and leaves mandatory choices unset', () => {
    const values = createInterviewFormValues()
    expect(values).toMatchObject({
      color: 'blue',
      status: 'SCHEDULED',
      timeFormat: '24h',
      type: '',
      durationMinutes: '',
      reminderMinutes: '15',
      applicationId: '',
    })
    expect(createInterviewFormValues()).not.toBe(values)
  })

  it('accepts a valid interview', () => {
    expect(validate()).toEqual({})
  })

  it('returns all missing required fields in one validation pass', () => {
    const errors = validateInterview(createInterviewFormValues(), {
      applications: APPLICATIONS,
      now: NOW,
    })
    expect(Object.keys(errors).sort()).toEqual([
      'applicationId', 'durationMinutes', 'interviewDate',
      'interviewTime', 'round', 'type',
    ])
  })
})

describe('CDK-84 interview field rules', () => {
  it.each(['', '999', '01'])('rejects unknown application %s', applicationId => {
    expect(validate({ applicationId }).applicationId)
      .toBe('Select an existing application for this interview.')
  })

  it.each(['HR', 'a'.repeat(80), '  HR  '])('accepts valid round', round => {
    expect(validate({ round })).toEqual({})
  })

  it.each([
    ['   ', 'Enter an interview round, for example “HR Interview”.'],
    ['A', 'Interview round must be at least 2 characters.'],
    ['a'.repeat(81), 'Interview round cannot exceed 80 characters.'],
  ])('rejects invalid round', (round, message) => {
    expect(validate({ round }).round).toBe(message)
  })

  it.each(['', 'VIDEO', 'ON-SITE'])('rejects unsupported type %s', type => {
    expect(validate({ type }).type)
      .toBe('Select Online, On-site, or Phone as the interview type.')
  })

  it.each(['30', '45', '60', '90', '120'])('accepts supported duration %s', durationMinutes => {
    expect(validate({ durationMinutes })).toEqual({})
  })

  it.each(['', '15', '60.0', '6e1', '180'])('rejects invalid duration %s', durationMinutes => {
    expect(validate({ durationMinutes }).durationMinutes)
      .toBe('Choose a valid duration: 30, 45, 60, 90, or 120 minutes.')
  })

  it.each(['0', '5', '10', '15', '30', '60', '1440', '2880'])('accepts reminder preference %s', reminderMinutes => {
    expect(validate({ reminderMinutes })).toEqual({})
  })

  it.each(['', '7', '-15', '15.0', '1e1', 'null', null])('rejects invalid reminder preference %s', reminderMinutes => {
    expect(validate({ reminderMinutes }).reminderMinutes).toBe('Select a valid reminder preference.')
  })

  it('validates calendar color and status independently', () => {
    expect(validate({ color: '', status: 'COMPLETED' })).toEqual({})
    expect(validate({ color: 'red' })).toEqual({})
    expect(validate({ color: 'pink', status: '' })).toMatchObject({
      color: 'Select a valid calendar color.',
      status: 'Select Scheduled, Completed, or Cancelled as the interview status.',
    })
  })

  it.each([
    ['', 'Choose the interview date.'],
    ['2026-02-30', 'Enter a valid calendar date.'],
    ['2026-13-01', 'Enter a valid calendar date.'],
  ])('validates invalid date %s without a misleading time error', (interviewDate, message) => {
    const errors = validate({ interviewDate })
    expect(errors.interviewDate).toBe(message)
    expect(errors.interviewTime).toBeUndefined()
  })

  it.each([
    ['', '24h', 'Choose the interview start time.'],
    ['24:00', '24h', 'Enter a valid time using the selected time format.'],
    ['15:60', '24h', 'Enter a valid time using the selected time format.'],
    ['15:00', '12h', 'Enter a valid time using the selected time format.'],
    ['13:00 PM', '12h', 'Enter a valid time using the selected time format.'],
  ])('validates time %s in format %s', (interviewTime, timeFormat, message) => {
    expect(validate({ interviewTime, timeFormat }).interviewTime).toBe(message)
  })

  it('accepts valid AM/PM and rejects an unsupported time format', () => {
    expect(validate({ interviewTime: '3:00 PM', timeFormat: '12h' })).toEqual({})
    expect(validate({ timeFormat: 'other' }).timeFormat).toBe('Select a valid time format.')
  })
})

describe('CDK-84 create/edit schedule rules', () => {
  it.each(['SCHEDULED', 'COMPLETED', 'CANCELLED'])(
    'rejects creating a past interview with status %s',
    status => {
      expect(validate({ status, interviewTime: '13:59' }).interviewTime)
        .toBe('Interview time cannot be in the past. Choose a future time.')
    },
  )

  it('permits an equal start instant for Create under BR-CI-11', () => {
    expect(validate({ interviewTime: '14:00' })).toEqual({})
  })

  it.each(['13:59', '14:00'])('rejects a Scheduled edit at %s (past or equal)', interviewTime => {
    expect(edit({ interviewTime }).interviewTime)
      .toBe('Interview time cannot be in the past. Choose a future time.')
  })

  it.each(['COMPLETED', 'CANCELLED'])('allows a past %s edit', status => {
    expect(edit({ status, interviewDate: '2026-12-16' })).toEqual({})
  })

  it('rejects editing a missing record', () => {
    expect(edit({}, { editingId: 999 }).form).toBe('This interview no longer exists.')
  })

  it.each([['23:29', '30'], ['22:59', '60']])(
    'permits ending at 23:59 (%s + %s)',
    (interviewTime, durationMinutes) => {
      expect(validate({ interviewTime, durationMinutes })).toEqual({})
    },
  )

  it.each([['23:30', '30'], ['23:31', '30'], ['23:00', '60']])(
    'rejects ending at or after next midnight (%s + %s)',
    (interviewTime, durationMinutes) => {
      const errors = validate({ interviewTime, durationMinutes })
      expect(errors.durationMinutes).toBe(
        'This interview would end on the next day. Choose an earlier start time or a shorter duration.',
      )
    },
  )

  it('uses the selected GMT+7 day for comparison rather than the UTC day', () => {
    const atLocalMidnight = Date.UTC(2026, 11, 17, 17, 0)
    expect(validate({ interviewTime: '23:59' }, { now: atLocalMidnight }).interviewTime)
      .toBe('Interview time cannot be in the past. Choose a future time.')
    expect(validate({
      interviewDate: '2026-12-18', interviewTime: '00:00',
    }, { now: atLocalMidnight })).toEqual({})
  })
})

describe('CDK-84 interview overlap', () => {
  it.each(['15:00', '15:30', '16:00'])('rejects overlap at %s across different applications', interviewTime => {
    expect(validate({ interviewTime }, { interviews: [EXISTING] }).interviewTime)
      .toBe('This time overlaps with “HR interview” at 15:30. Choose another time.')
  })

  it('detects an event enclosing the existing interview', () => {
    expect(validate({ interviewTime: '15:00', durationMinutes: '120' }, {
      interviews: [EXISTING],
    }).interviewTime).toContain('overlaps')
  })

  it('detects an event entirely inside the existing interview', () => {
    expect(validate({ interviewTime: '15:45', durationMinutes: '30' }, {
      interviews: [EXISTING],
    }).interviewTime).toContain('overlaps')
  })

  it.each(['14:30', '16:30'])('allows adjacent events at %s', interviewTime => {
    expect(validate({ interviewTime }, { interviews: [EXISTING] })).toEqual({})
  })

  it('does not compare different calendar dates', () => {
    expect(validate({ interviewDate: '2026-12-18' }, { interviews: [EXISTING] })).toEqual({})
  })

  it('ignores a cancelled existing interview in Create and Edit', () => {
    const cancelled = { ...EXISTING, id: 20, status: 'CANCELLED' }
    expect(validate({}, { interviews: [cancelled] })).toEqual({})
    expect(edit({}, { interviews: [EXISTING, cancelled] })).toEqual({})
  })

  it('still checks completed existing interviews', () => {
    expect(validate({}, { interviews: [{ ...EXISTING, status: 'COMPLETED' }] }).interviewTime)
      .toContain('overlaps')
  })

  it('excludes the edited record itself, even if its ID comes from a string route parameter', () => {
    expect(edit({ interviewTime: '15:30' }, { editingId: '10' })).toEqual({})
  })

  it('checks other existing interviews when editing', () => {
    expect(edit({}, { interviews: [EXISTING, { ...EXISTING, id: 11 }] }).interviewTime)
      .toContain('overlaps')
  })

  it('displays conflicting time using the selected 12-hour format', () => {
    expect(validate({ interviewTime: '3:00 PM', timeFormat: '12h' }, {
      interviews: [EXISTING],
    }).interviewTime).toBe('This time overlaps with “HR interview” at 3:30 PM. Choose another time.')
  })

  it('does not mutate form values or existing records', () => {
    const values = Object.freeze({ ...VALID })
    const records = Object.freeze([Object.freeze({ ...EXISTING })])
    expect(validateInterview(values, {
      applications: APPLICATIONS, interviews: records, now: NOW,
    }).interviewTime).toContain('overlaps')
    expect(records[0]).toEqual(EXISTING)
  })
})

describe('CDK-84 meeting contact and skills rules', () => {
  it.each(['https://example.com', 'http://example.com', '  https://example.com  '])(
    'accepts an HTTP(S) meeting URL',
    meetingLink => expect(validate({ meetingLink })).toEqual({}),
  )

  it.each(['www.example.com', 'ftp://example.com', 'https://', 'https://exa mple.com'])(
    'rejects an invalid online meeting URL',
    meetingLink => {
      expect(validate({ meetingLink }).meetingLink)
        .toBe('Enter a valid meeting URL using http:// or https://.')
      expect(edit({ meetingLink }).meetingLink)
        .toBe('Enter a valid online meeting URL starting with https:// or http://.')
    },
  )

  it('uses different missing URL messages for Create and Edit', () => {
    expect(validate({ meetingLink: '  ' }).meetingLink)
      .toBe('Enter a meeting URL for the online interview.')
    expect(edit({ meetingLink: '' }).meetingLink)
      .toBe('Enter an online meeting URL, for example https://meet.google.com/xxx-xxxx-xxx.')
  })

  it('requires an on-site location with the corresponding message', () => {
    expect(validate({ type: 'ON_SITE', meetingLink: '' }).meetingLink)
      .toBe('Enter the interview location or venue.')
    expect(edit({ type: 'ON_SITE', meetingLink: '' }).meetingLink)
      .toBe('Enter the office address or interview venue.')
    expect(validate({ type: 'ON_SITE', meetingLink: 'Main office' })).toEqual({})
  })

  it.each(['', '  ', '+84 999 000 000', 'Ask recruiter'])('allows optional phone contact', meetingLink => {
    expect(validate({ type: 'PHONE', meetingLink })).toEqual({})
  })

  it('rejects a too-short phone contact with the matching message', () => {
    expect(validate({ type: 'PHONE', meetingLink: '12' }).meetingLink)
      .toBe('Enter a valid phone contact.')
    expect(edit({ type: 'PHONE', meetingLink: '12' }).meetingLink)
      .toBe('Enter a valid phone contact detail or leave this field empty.')
  })

  it('enforces the 500 character meeting maximum', () => {
    expect(validate({ type: 'ON_SITE', meetingLink: 'a'.repeat(500) })).toEqual({})
    expect(validate({ type: 'ON_SITE', meetingLink: 'a'.repeat(501) }).meetingLink)
      .toBe('Meeting link or location cannot exceed 500 characters.')
  })

  it('splits and trims comma-separated skills but preserves invalid empty entries', () => {
    expect(splitPreparationSkills('  ')).toEqual([])
    expect(splitPreparationSkills(' React, SQL ')).toEqual(['React', 'SQL'])
    expect(splitPreparationSkills('React,,SQL,')).toEqual(['React', '', 'SQL', ''])
  })

  it('accepts the maximum skill count and maximum individual length', () => {
    expect(validate({ skills: Array.from({ length: 20 }, (_, i) => `Skill ${i}`).join(',') }))
      .toEqual({})
    expect(validate({ skills: 'a'.repeat(60) })).toEqual({})
  })

  it('rejects more than 20 skills with mode-specific messages', () => {
    const skills = Array.from({ length: 21 }, (_, i) => `Skill ${i}`).join(',')
    expect(validate({ skills }).skills).toBe('You can enter a maximum of 20 skills.')
    expect(edit({ skills }).skills).toBe('You can add up to 20 skills. Remove the extra skills and try again.')
  })

  it.each(['React,,SQL', 'React, ,SQL', 'React,', ',React'])('rejects empty skill entries', skills => {
    expect(validate({ skills }).skills).toBe('Remove empty skill entries.')
    expect(edit({ skills }).skills).toBe('Remove empty skill entries or add a name for each skill.')
  })

  it('rejects an individual skill exceeding 60 characters', () => {
    const skills = 'a'.repeat(61)
    expect(validate({ skills }).skills).toBe('Each skill cannot exceed 60 characters.')
    expect(edit({ skills }).skills).toBe('Each skill must be 60 characters or fewer.')
  })

  it('allows optional notes and lessons and enforces their length independently', () => {
    expect(validate({ notes: 'a'.repeat(3000), lessons: 'b'.repeat(3000) })).toEqual({})
    expect(validate({ notes: 'a'.repeat(3001), lessons: 'b'.repeat(3001) })).toMatchObject({
      notes: 'Interview notes cannot exceed 3,000 characters.',
      lessons: 'Lessons learned cannot exceed 3,000 characters.',
    })
  })
})

describe('Sprint 2 draft PATCH schedule rules', () => {
  const past = { ...EXISTING, interviewTime: '13:00' }
  it('allows updating notes only for a Scheduled interview whose original start has passed', () => {
    expect(edit({ interviewTime: '13:00', notes: 'Follow-up notes' }, {
      interviews: [past],
    })).toEqual({})
  })
  it('allows a format-only edit of the same canonical time on a past record', () => {
    expect(edit({ interviewTime: '1:00 PM', timeFormat: '12h' }, {
      interviews: [past],
    })).toEqual({})
  })
  it('still rejects a new past time and duration change', () => {
    expect(edit({ interviewTime: '13:15' }, { interviews: [past] }).interviewTime).toContain('past')
    expect(edit({ interviewTime: '13:00', durationMinutes: '30' }, { interviews: [past] }).interviewTime).toContain('past')
  })
  it('does not recheck an unrelated existing overlap for a non-schedule edit', () => {
    expect(edit({ interviewTime: '15:30', notes: 'Notes' }, {
      interviews: [EXISTING, { ...EXISTING, id: 99 }],
    })).toEqual({})
  })
})
