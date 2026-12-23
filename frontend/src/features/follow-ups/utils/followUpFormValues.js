import {
  DEFAULT_FOLLOW_UP_REMINDER,
  DEFAULT_FOLLOW_UP_STATUS,
  DEFAULT_FOLLOW_UP_TIME_FORMAT,
  NO_FOLLOW_UP_REMINDER,
} from '../followUpConstants'
import { formatFollowUpTime, parseFollowUpTime } from './followUpDates'

// Form state is all strings; the stored draft uses the record's own types.
export function getFollowUpFormValues(record, prefill = {}) {
  return {
    applicationId: String(record?.applicationId ?? prefill.applicationId ?? ''),
    title: record?.title ?? '',
    description: record?.description ?? '',
    dueDate: record?.dueDate ?? prefill.dueDate ?? '',
    // A saved time is canonical; show it on the clock the form opens with.
    dueTime: formatFollowUpTime(record?.dueTime ?? prefill.dueTime, DEFAULT_FOLLOW_UP_TIME_FORMAT) ?? '',
    timeFormat: DEFAULT_FOLLOW_UP_TIME_FORMAT,
    status: record?.status ?? DEFAULT_FOLLOW_UP_STATUS,
    reminderMinutes: String(
      record?.reminderMinutes ?? (record ? NO_FOLLOW_UP_REMINDER : DEFAULT_FOLLOW_UP_REMINDER),
    ),
  }
}

export function toFollowUpDraft(values) {
  return {
    applicationId: Number(values.applicationId),
    title: values.title.trim(),
    description: values.description.trim(),
    dueDate: values.dueDate,
    // Typed on either clock, stored on one. An unusable time is null, so "no
    // appointment" stays a single value. `timeFormat` is how the user types,
    // not part of the task, so it is not on the draft either.
    dueTime: parseFollowUpTime(values.dueTime, values.timeFormat),
    status: values.status,
    reminderMinutes: Number(values.reminderMinutes),
  }
}

// "No changes to save" must not depend on whitespace the user typed and removed.
export function isFollowUpDraftUnchanged(draft, record) {
  if (!record) return false
  const before = toFollowUpDraft(getFollowUpFormValues(record))
  return Object.keys(before).every(key =>
    JSON.stringify(before[key]) === JSON.stringify(draft[key]),
  )
}
