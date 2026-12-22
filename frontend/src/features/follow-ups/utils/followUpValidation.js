import {
  FOLLOW_UP_DESCRIPTION_MAX,
  FOLLOW_UP_REMINDERS,
  FOLLOW_UP_STATUSES,
  FOLLOW_UP_TIMED_REMINDERS,
  FOLLOW_UP_TITLE_MAX,
  FOLLOW_UP_TITLE_MIN,
} from '../followUpConstants'
import { isValidFollowUpDate, isValidFollowUpTime } from './followUpDates'
import { findFollowUpApplication } from './followUpRecords'

const reminderValues = new Set(FOLLOW_UP_REMINDERS.map(option => option.value))
const timedReminderValues = new Set(FOLLOW_UP_TIMED_REMINDERS.map(option => option.value))
const statusValues = new Set(FOLLOW_UP_STATUSES.map(option => option.value))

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

  // The time is optional: without it the task is due by the end of the day.
  const dueTime = values.dueTime?.trim() ?? ''
  if (dueTime && !isValidFollowUpTime(dueTime)) {
    errors.dueTime = 'Enter a valid time.'
  }

  if (!statusValues.has(values.status)) {
    errors.status = 'Choose a valid status.'
  }

  // A task with a time offers the short offsets; one without offers whole days.
  const allowedReminders = dueTime && !errors.dueTime ? timedReminderValues : reminderValues
  if (!allowedReminders.has(String(values.reminderMinutes))) {
    errors.reminderMinutes = 'Choose a valid reminder.'
  }

  return errors
}
