import { DEFAULT_FOLLOW_UP_STATUS } from '../followUpConstants'

// Form state is all strings; the stored draft uses the record's own types.
export function getFollowUpFormValues(record, prefill = {}) {
  return {
    applicationId: String(record?.applicationId ?? prefill.applicationId ?? ''),
    title: record?.title ?? '',
    description: record?.description ?? '',
    dueDate: record?.dueDate ?? prefill.dueDate ?? '',
    status: record?.status ?? DEFAULT_FOLLOW_UP_STATUS,
  }
}

export function toFollowUpDraft(values) {
  return {
    applicationId: Number(values.applicationId),
    title: values.title.trim(),
    description: values.description.trim(),
    dueDate: values.dueDate,
    status: values.status,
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
