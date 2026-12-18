import { DEFAULT_INTERVIEW_COLOR, DEFAULT_TIME_FORMAT, NO_INTERVIEW_REMINDER, TIME_FORMATS } from '../interviewConstants'
import { formatInterviewTime, parseInterviewTime } from './interviewDateTime'
import { createInterviewFormValues, splitPreparationSkills } from './interviewValidation'

// Existing records and calendar prefills use canonical HH:mm (GMT+7).
// A form uses display time matching its selected format.
export function getInterviewFormValues(interview, prefill = {}) {
  const defaults = createInterviewFormValues()

  if (!interview) {
    return {
      ...defaults,
      applicationId: String(prefill.applicationId ?? ''),
      interviewDate: prefill.interviewDate ?? '',
      interviewTime: prefill.interviewTime ?? '',
    }
  }

  const timeFormat = TIME_FORMATS.some(option => option.value === interview.timeFormat)
    ? interview.timeFormat
    : DEFAULT_TIME_FORMAT

  return {
    ...defaults,
    applicationId: String(interview.applicationId ?? ''),
    round: interview.round ?? '',
    type: interview.type ?? '',
    interviewDate: interview.interviewDate ?? '',
    interviewTime: formatInterviewTime(interview.interviewTime, timeFormat) ?? '',
    timeFormat,
    durationMinutes: String(interview.durationMinutes ?? ''),
    // Legacy records had no reminder. Do not opt them in retrospectively.
    reminderMinutes: interview.reminderMinutes === undefined
      ? NO_INTERVIEW_REMINDER
      : String(interview.reminderMinutes),
    color: interview.color || DEFAULT_INTERVIEW_COLOR,
    meetingLink: interview.meetingLink ?? '',
    skills: (interview.skills ?? []).join(', '),
    notes: interview.notes ?? '',
    lessons: interview.lessons ?? '',
    status: interview.status ?? defaults.status,
  }
}

// Call only after validation succeeds. This is an internal FE draft, not the
// backend payload. Preserve the selected application's ID type from the list.
export function toInterviewDraft(values, applications) {
  const application = applications.find(item => String(item.id) === values.applicationId)

  return {
    applicationId: application.id,
    round: values.round.trim(),
    type: values.type,
    interviewDate: values.interviewDate,
    interviewTime: parseInterviewTime(values.interviewTime, values.timeFormat),
    timeFormat: values.timeFormat,
    durationMinutes: Number(values.durationMinutes),
    reminderMinutes: Number(values.reminderMinutes),
    color: values.color || DEFAULT_INTERVIEW_COLOR,
    meetingLink: values.meetingLink.trim(),
    skills: splitPreparationSkills(values.skills),
    notes: values.notes,
    lessons: values.lessons,
    status: values.status,
  }
}

// Compare the same canonical form model, not raw input or record metadata.
export function isInterviewDraftUnchanged(draft, interview, applications) {
  if (!interview || !applications.some(item => String(item.id) === String(interview.applicationId))) {
    return false
  }

  const original = toInterviewDraft(getInterviewFormValues(interview), applications)
  return Object.entries(original).every(([key, value]) =>
    Array.isArray(value)
      ? Array.isArray(draft[key]) && value.length === draft[key].length
        && value.every((item, index) => item === draft[key][index])
      : Object.is(value, draft[key]),
  )
}
