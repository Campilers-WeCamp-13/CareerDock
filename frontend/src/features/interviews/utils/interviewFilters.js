import { INTERVIEW_TYPES } from '../interviewConstants'
import { findInterviewApplication } from './interviewRecords'

export const DEFAULT_INTERVIEW_FILTERS = { keyword: '', status: 'ALL' }

// Both the upcoming panel and the calendar consume this same filtered list.
// Never persist filtered results or use them as the source for validation.
export function filterInterviews(records, applications, filters = DEFAULT_INTERVIEW_FILTERS) {
  const keyword = filters.keyword.trim().toLowerCase()

  return records.filter(record => {
    if (filters.status !== 'ALL' && record.status !== filters.status) return false
    if (!keyword) return true

    const application = findInterviewApplication(applications, record.applicationId)
    const typeLabel = INTERVIEW_TYPES.find(option => option.value === record.type)?.label
    const searchable = [
      record.round,
      application?.companyName,
      application?.jobTitle,
      record.type,
      typeLabel,
      ...(record.skills ?? []),
      // No preparation-category editor exists in the current approved scope.
      // Match an explicit category only if one is present in the record.
      record.preparationCategory,
    ]

    return searchable.some(value =>
      typeof value === 'string' && value.toLowerCase().includes(keyword),
    )
  })
}
