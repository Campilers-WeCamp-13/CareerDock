import { isFollowUpOverdue } from './followUpDates'

export function findFollowUpApplication(applications, applicationId) {
  return applications.find(application => String(application.id) === String(applicationId))
}

export function followUpApplicationLabel(application) {
  return application
    ? `${application.companyName} — ${application.jobTitle}`
    : 'Application unavailable'
}

// Due date first, then id, matching the list order the contract promises.
export function sortFollowUpRecords(records) {
  return [...records].sort((a, b) =>
    String(a.dueDate).localeCompare(String(b.dueDate)) ||
    String(a.id).localeCompare(String(b.id)),
  )
}

export function getOverdueFollowUps(records, now = Date.now()) {
  return sortFollowUpRecords(records.filter(record => isFollowUpOverdue(record, now)))
}

export function getOpenFollowUps(records) {
  return sortFollowUpRecords(records.filter(record => record.status === 'PENDING'))
}

// Group by due date for the task list. Keys stay sorted by the record order.
export function groupFollowUpsByDueDate(records) {
  const groups = new Map()
  for (const record of sortFollowUpRecords(records)) {
    const day = groups.get(record.dueDate) ?? []
    day.push(record)
    groups.set(record.dueDate, day)
  }
  return groups
}

// `inPeriod` counts every status, the way /api/follow-ups/summary defines it.
export function getFollowUpSummary(records, now = Date.now(), period) {
  const inRange = record =>
    (!period?.from || String(record.dueDate) >= period.from) &&
    (!period?.to || String(record.dueDate) <= period.to)

  return {
    open: records.filter(record => record.status === 'PENDING').length,
    overdue: getOverdueFollowUps(records, now).length,
    inPeriod: period ? records.filter(inRange).length : records.length,
    completed: records.filter(record => record.status === 'COMPLETED').length,
  }
}
