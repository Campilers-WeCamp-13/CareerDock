import {
  DEFAULT_INTERVIEW_COLOR,
  DEFAULT_INTERVIEW_REMINDER,
  DEFAULT_INTERVIEW_STATUS,
  DEFAULT_TIME_FORMAT,
  INTERVIEW_COLORS,
  INTERVIEW_DURATIONS,
  INTERVIEW_REMINDERS,
  INTERVIEW_STATUSES,
  INTERVIEW_TYPES,
  TIME_FORMATS,
} from '../interviewConstants'
import {
  formatInterviewTime,
  interviewTimeToMinutes,
  isValidInterviewDate,
  parseInterviewTime,
  toInterviewTimestamp,
} from './interviewDateTime'

const MINUTES_PER_DAY = 24 * 60
const isOneOf = (options, value) => options.some(option => option.value === value)
const sameId = (a, b) =>
  a != null && b != null && String(a) !== '' && String(a) === String(b)

// Form select values are strings. Existing frontend records may use numbers.
function validDuration(value) {
  return INTERVIEW_DURATIONS.some(duration =>
    duration === value || String(duration) === value,
  )
}

function isHttpUrl(value) {
  return /^https?:\/\//i.test(value) && !/\s/.test(value) && URL.canParse(value)
}

const MESSAGES = {
  create: {
    onlineRequired: 'Enter a meeting URL for the online interview.',
    onlineInvalid: 'Enter a valid meeting URL using http:// or https://.',
    locationRequired: 'Enter the interview location or venue.',
    phoneInvalid: 'Enter a valid phone contact.',
    skillsMax: 'You can enter a maximum of 20 skills.',
    skillsEmpty: 'Remove empty skill entries.',
    skillsLength: 'Each skill cannot exceed 60 characters.',
  },
  edit: {
    onlineRequired: 'Enter an online meeting URL, for example https://meet.google.com/xxx-xxxx-xxx.',
    onlineInvalid: 'Enter a valid online meeting URL starting with https:// or http://.',
    locationRequired: 'Enter the office address or interview venue.',
    phoneInvalid: 'Enter a valid phone contact detail or leave this field empty.',
    skillsMax: 'You can add up to 20 skills. Remove the extra skills and try again.',
    skillsEmpty: 'Remove empty skill entries or add a name for each skill.',
    skillsLength: 'Each skill must be 60 characters or fewer.',
  },
}

export function createInterviewFormValues() {
  return {
    applicationId: '',
    round: '',
    type: '',
    interviewDate: '',
    interviewTime: '',
    timeFormat: DEFAULT_TIME_FORMAT,
    durationMinutes: '',
    reminderMinutes: DEFAULT_INTERVIEW_REMINDER,
    color: DEFAULT_INTERVIEW_COLOR,
    meetingLink: '',
    skills: '',
    notes: '',
    lessons: '',
    status: DEFAULT_INTERVIEW_STATUS,
  }
}

// A completely blank skills field is optional. Preserve empty comma-separated
// entries so invalid input is not silently repaired before validation.
export function splitPreparationSkills(value) {
  if (!value.trim()) return []
  return value.split(',').map(skill => skill.trim())
}

// Compare half-open intervals [start, end). Adjacent events do not overlap.
// records must be the complete unfiltered interview list for the current user,
// with canonical 24-hour interviewTime and numeric/string durationMinutes.
function findConflict(values, startMinutes, interviews, editingId) {
  const end = startMinutes + Number(values.durationMinutes)

  return interviews.find(record => {
    if (
      sameId(record.id, editingId) ||
      record.status === 'CANCELLED' ||
      record.interviewDate !== values.interviewDate ||
      !validDuration(record.durationMinutes)
    ) return false

    const otherStart = interviewTimeToMinutes(record.interviewTime, '24h')
    if (otherStart === null) return false

    const otherEnd = otherStart + Number(record.durationMinutes)
    return startMinutes < otherEnd && otherStart < end
  })
}

// Shared by form validation and drag/drop (including the unfiltered records).
export function getInterviewConflictMessage(values, startMinutes, interviews, editingId) {
  const conflict = findConflict(values, startMinutes, interviews, editingId)
  if (!conflict) return ''
  const conflictTime = formatInterviewTime(conflict.interviewTime, values.timeFormat)
  return `This time overlaps with “${conflict.round}” at ${conflictTime}. Choose another time.`
}

function validateMeeting(values, errors, messages) {
  const meeting = values.meetingLink.trim()

  if (meeting.length > 500) {
    errors.meetingLink = 'Meeting link or location cannot exceed 500 characters.'
  } else if (values.type === 'ONLINE') {
    if (!meeting) errors.meetingLink = messages.onlineRequired
    else if (!isHttpUrl(meeting)) errors.meetingLink = messages.onlineInvalid
  } else if (values.type === 'ON_SITE' && !meeting) {
    errors.meetingLink = messages.locationRequired
  } else if (values.type === 'PHONE' && meeting && meeting.length < 3) {
    // PRD AC-EI-34/prototype: contact details may be text, not just digits.
    // A precise phone/contact format still needs BA/BE confirmation.
    errors.meetingLink = messages.phoneInvalid
  }
}

function validateSkills(value, errors, messages) {
  const skills = splitPreparationSkills(value)

  if (skills.length > 20) errors.skills = messages.skillsMax
  else if (skills.some(skill => !skill)) errors.skills = messages.skillsEmpty
  else if (skills.some(skill => skill.length > 60)) errors.skills = messages.skillsLength
}

// Pure frontend validation: no API calls, browser storage or React state.
// values is the controlled form model above, not the API request body.
// now is injected by tests; applications and interviews are unfiltered records.
export function validateInterview(values, {
  applications = [],
  interviews = [],
  mode = 'create',
  editingId = null,
  now = Date.now(),
} = {}) {
  const errors = {}
  const isEdit = mode === 'edit'
  const messages = isEdit ? MESSAGES.edit : MESSAGES.create
  const round = values.round.trim()
  const time = values.interviewTime.trim()

  const original = isEdit ? interviews.find(record => sameId(record.id, editingId)) : null
  if (isEdit && !original) {
    errors.form = 'This interview no longer exists.'
  }

  if (!applications.some(application => sameId(application.id, values.applicationId))) {
    errors.applicationId = 'Select an existing application for this interview.'
  }

  if (!round) errors.round = 'Enter an interview round, for example “HR Interview”.'
  else if (round.length < 2) errors.round = 'Interview round must be at least 2 characters.'
  else if (round.length > 80) errors.round = 'Interview round cannot exceed 80 characters.'

  if (!isOneOf(INTERVIEW_TYPES, values.type)) {
    errors.type = 'Select Online, On-site, or Phone as the interview type.'
  }

  if (!values.interviewDate) errors.interviewDate = 'Choose the interview date.'
  else if (!isValidInterviewDate(values.interviewDate)) {
    errors.interviewDate = 'Enter a valid calendar date.'
  }

  if (!isOneOf(TIME_FORMATS, values.timeFormat)) {
    errors.timeFormat = 'Select a valid time format.'
  }

  if (!time) errors.interviewTime = 'Choose the interview start time.'
  else if (parseInterviewTime(time, values.timeFormat) === null) {
    errors.interviewTime = 'Enter a valid time using the selected time format.'
  }

  if (!validDuration(values.durationMinutes)) {
    errors.durationMinutes = 'Choose a valid duration: 30, 45, 60, 90, or 120 minutes.'
  }

  if (!isOneOf(INTERVIEW_REMINDERS, values.reminderMinutes)) {
    errors.reminderMinutes = 'Select a valid reminder preference.'
  }

  if (values.color !== '' && !isOneOf(INTERVIEW_COLORS, values.color)) {
    errors.color = 'Select a valid calendar color.'
  }

  if (!isOneOf(INTERVIEW_STATUSES, values.status)) {
    errors.status = 'Select Scheduled, Completed, or Cancelled as the interview status.'
  }

  // PRD BR-CI-11: all newly created interviews must not be in the past.
  // PRD BR-EI-10: only Scheduled edits must be strictly in the future.
  if (!errors.interviewDate && !errors.interviewTime && !errors.timeFormat) {
    const start = toInterviewTimestamp(values.interviewDate, time, values.timeFormat)
    const startMinutes = interviewTimeToMinutes(time, values.timeFormat)

    // Draft Sprint 2 PATCH contract: only schedule changes re-run past-time
    // and overlap checks. A 12h/24h display change is not a schedule change.
    const scheduleChanged = !original
      || original.interviewDate !== values.interviewDate
      || original.interviewTime !== parseInterviewTime(time, values.timeFormat)
      || Number(original.durationMinutes) !== Number(values.durationMinutes)
      || original.status !== values.status
    const inPast = scheduleChanged && (isEdit
      ? values.status === 'SCHEDULED' && start <= now
      : start < now)

    if (inPast) {
      errors.interviewTime = 'Interview time cannot be in the past. Choose a future time.'
    }

    if (!errors.durationMinutes) {
      // Adopt AC-CI-26/AC-EI-23 and the prototype: exactly 00:00 on the
      // next date counts as ending on the next day.
      if (startMinutes + Number(values.durationMinutes) >= MINUTES_PER_DAY) {
        errors.durationMinutes = 'This interview would end on the next day. Choose an earlier start time or a shorter duration.'
      } else if (scheduleChanged && !errors.interviewTime) {
        const conflict = getInterviewConflictMessage(values, startMinutes, interviews, isEdit ? editingId : null)
        if (conflict) errors.interviewTime = conflict
      }
    }
  }

  validateMeeting(values, errors, messages)
  validateSkills(values.skills, errors, messages)

  if (values.notes.length > 3000) errors.notes = 'Interview notes cannot exceed 3,000 characters.'
  if (values.lessons.length > 3000) errors.lessons = 'Lessons learned cannot exceed 3,000 characters.'

  return errors
}
