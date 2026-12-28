import { OVERDUE_FILTER_VALUE } from '../followUpConstants'
import { isFollowUpOverdue, isValidFollowUpDate } from './followUpDates'
import { findFollowUpApplication } from './followUpRecords'

export const DEFAULT_FOLLOW_UP_FILTERS = {
  keyword: '',
  status: 'ALL',
  applicationId: 'ALL',
  dueFrom: '',
  dueTo: '',
}

// The Kanban board's "Review follow-up" link arrives as ?application=<id>
// (AC-KANB-04, 08). It cannot open this page's dialog from another feature, so
// it hands over a filter instead, and anything else in the URL is ignored:
// only this one is a documented way in.
export function followUpFiltersFromSearch(params) {
  const applicationId = params?.get?.('application')
  return applicationId
    ? { ...DEFAULT_FOLLOW_UP_FILTERS, applicationId }
    : DEFAULT_FOLLOW_UP_FILTERS
}

export function hasActiveFollowUpFilters(filters) {
  return Object.keys(DEFAULT_FOLLOW_UP_FILTERS)
    .some(key => filters[key] !== DEFAULT_FOLLOW_UP_FILTERS[key])
}

// The task list, the overdue section and the calendar all consume this one
// filtered list. Never persist filtered results or validate against them.
export function filterFollowUps(records, applications, filters = DEFAULT_FOLLOW_UP_FILTERS, now = Date.now()) {
  const keyword = String(filters.keyword ?? '').trim().toLowerCase()
  const from = isValidFollowUpDate(filters.dueFrom) ? filters.dueFrom : ''
  const to = isValidFollowUpDate(filters.dueTo) ? filters.dueTo : ''

  return records.filter(record => {
    if (filters.status === OVERDUE_FILTER_VALUE) {
      if (!isFollowUpOverdue(record, now)) return false
    } else if (filters.status !== 'ALL' && record.status !== filters.status) {
      return false
    }

    if (filters.applicationId !== 'ALL'
      && String(record.applicationId) !== String(filters.applicationId)) {
      return false
    }

    if (from && String(record.dueDate) < from) return false
    if (to && String(record.dueDate) > to) return false
    if (!keyword) return true

    const application = findFollowUpApplication(applications, record.applicationId)
    const searchable = [
      record.title,
      record.description,
      application?.companyName,
      application?.jobTitle,
    ]

    return searchable.some(value =>
      typeof value === 'string' && value.toLowerCase().includes(keyword),
    )
  })
}

// A reversed range would silently hide everything, so the form reports it.
export function followUpRangeError(filters) {
  const { dueFrom, dueTo } = filters
  if (!isValidFollowUpDate(dueFrom) || !isValidFollowUpDate(dueTo)) return ''
  return dueFrom > dueTo ? 'The "to" date must not be before the "from" date.' : ''
}
