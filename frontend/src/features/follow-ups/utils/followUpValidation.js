import {
  FOLLOW_UP_DESCRIPTION_MAX,
  FOLLOW_UP_REMINDERS,
  FOLLOW_UP_STATUSES,
  FOLLOW_UP_TIME_FORMATS,
  FOLLOW_UP_TITLE_MAX,
  FOLLOW_UP_TITLE_MIN,
} from '../followUpConstants'
import { isValidFollowUpDate, parseFollowUpTime } from './followUpDates'
import { findFollowUpApplication } from './followUpRecords'

const reminderValues = new Set(FOLLOW_UP_REMINDERS.map(option => option.value))
const statusValues = new Set(FOLLOW_UP_STATUSES.map(option => option.value))
const timeFormatValues = new Set(FOLLOW_UP_TIME_FORMATS.map(option => option.value))

// Messages mirror the contract (PRD 7.2). A past due date is allowed: the task
// is simply overdue, which is what the Needs Attention section is for.
export function validateFollowUp(values, { applications = [] } = {}) {
  const errors = {}

  if (!values.applicationId) {
    errors.applicationId = 'Select an existing application for this follow-up.'
  } else if (!findFollowUpApplication(applications, values.applicationId)) {
    errors.applicationId = 'Select an existing application for this follow-up.'
  }

  const title = values.title.trim()
  if (!title) {
    errors.title = 'Enter a task title.'
  } else if (title.length < FOLLOW_UP_TITLE_MIN) {
    errors.title = `Use at least ${FOLLOW_UP_TITLE_MIN} characters.`
  } else if (title.length > FOLLOW_UP_TITLE_MAX) {
    errors.title = `Use at most ${FOLLOW_UP_TITLE_MAX} characters.`
  }

  if (values.description.trim().length > FOLLOW_UP_DESCRIPTION_MAX) {
    errors.description = `Use at most ${FOLLOW_UP_DESCRIPTION_MAX} characters.`
  }

  if (!values.dueDate) {
    errors.dueDate = 'Choose a due date.'
  } else if (!isValidFollowUpDate(values.dueDate)) {
    errors.dueDate = 'Enter a valid date.'
  }

  // The time is read on whichever clock the user is typing on, so the format
  // has to be settled first.
  if (!timeFormatValues.has(values.timeFormat)) {
    errors.timeFormat = 'Select a valid time format.'
  }

  // The PRD counts the time of day as part of a follow-up, so it is required
  // here. Records the API returns still carry none, and those stay whole-day
  // tasks until someone edits them: see followUpDueAt.
  const dueTime = values.dueTime?.trim() ?? ''
  if (!dueTime) {
    errors.dueTime = 'Choose a due time for this task.'
  } else if (parseFollowUpTime(dueTime, values.timeFormat) === null) {
    errors.dueTime = 'Enter a valid due time'
  }

  if (!statusValues.has(values.status)) {
    errors.status = 'Choose a valid status.'
  }

  // The same offsets are on offer either way: a clock offset counts back from
  // the appointment when there is one, otherwise from the end of the day.
  if (!reminderValues.has(String(values.reminderMinutes))) {
    errors.reminderMinutes = 'Choose a valid reminder.'
  }

  return errors
}
