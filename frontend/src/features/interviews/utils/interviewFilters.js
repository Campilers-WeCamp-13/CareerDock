import { INTERVIEW_TYPES } from '../interviewConstants'
import { findInterviewApplication } from './interviewRecords'
import { addCalendarDays } from './interviewCalendar'
import { getInterviewToday, isValidInterviewDate, toInterviewTimestamp } from './interviewDateTime'

export const INTERVIEW_DATE_RANGES = [
  { value: 'ALL', label: 'All dates' },
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'TODAY', label: 'Today' },
  { value: 'NEXT_7', label: 'Next 7 days' },
  { value: 'NEXT_30', label: 'Next 30 days' },
  { value: 'PAST', label: 'Past' },
  { value: 'CUSTOM', label: 'Custom range' },
]

export const DEFAULT_INTERVIEW_FILTERS = {
  keyword: '', status: 'ALL', type: 'ALL', applicationId: 'ALL',
  dateRange: 'ALL', dateFrom: '', dateTo: '',
}

export function getInterviewDateRangeError({ dateRange, dateFrom, dateTo }) {
  if (dateRange !== 'CUSTOM') return ''
  if ((dateFrom && !isValidInterviewDate(dateFrom)) || (dateTo && !isValidInterviewDate(dateTo))) {
    return 'Enter a valid date.'
  }
  if (dateFrom && dateTo && dateFrom > dateTo) return 'From date must be on or before To date.'
  return ''
}

function matchesDateRange(record, { dateRange, dateFrom, dateTo }, today, now) {
  if (dateRange === 'ALL') return true
  const date = record.interviewDate
  if (!isValidInterviewDate(date)) return false
  switch (dateRange) {
    case 'UPCOMING': {
      const start = toInterviewTimestamp(date, record.interviewTime)
      return start !== null && start >= now && record.status !== 'CANCELLED'
    }
    case 'TODAY': return date === today
    case 'NEXT_7': return date >= today && date <= addCalendarDays(today, 6)
    case 'NEXT_30': return date >= today && date <= addCalendarDays(today, 29)
    case 'PAST': {
      const start = toInterviewTimestamp(date, record.interviewTime)
      return start !== null && start < now
    }
    case 'CUSTOM': return (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo)
    default: return false
  }
}

export function hasActiveInterviewFilters(filters = DEFAULT_INTERVIEW_FILTERS) {
  const { keyword, status, type, applicationId, dateRange } = { ...DEFAULT_INTERVIEW_FILTERS, ...filters }
  return Boolean(keyword.trim() || status !== 'ALL' || type !== 'ALL' || applicationId !== 'ALL' || dateRange !== 'ALL')
}

// Both the upcoming panel and the calendar consume this same filtered list.
// Never persist filtered results or use them as the source for validation.
export function filterInterviews(records, applications, filters = DEFAULT_INTERVIEW_FILTERS, now = Date.now()) {
  const normalized = { ...DEFAULT_INTERVIEW_FILTERS, ...filters }
  const { keyword: rawKeyword, status, type, applicationId } = normalized
  const today = getInterviewToday(now)
  if (!today || getInterviewDateRangeError(normalized)) return []
  const keyword = rawKeyword.trim().toLowerCase()

  return records.filter(record => {
    if (status !== 'ALL' && record.status !== status) return false
    if (type !== 'ALL' && record.type !== type) return false
    if (applicationId !== 'ALL' && String(record.applicationId) !== String(applicationId)) return false
    if (!matchesDateRange(record, normalized, today, now)) return false
    if (!keyword) return true

    const application = findInterviewApplication(applications, record.applicationId)
    const typeLabel = INTERVIEW_TYPES.find(option => option.value === record.type)?.label
    const searchable = [
      record.round,
      application?.companyName,
      application?.jobTitle,
      record.type,
      typeLabel,
      record.meetingLink,
      record.notes,
      application && `${application.companyName} — ${application.jobTitle}`,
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
