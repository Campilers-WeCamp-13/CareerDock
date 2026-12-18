import { toInterviewTimestamp } from './interviewDateTime'

export function findInterviewApplication(applications, applicationId) {
  return applications.find(application => String(application.id) === String(applicationId))
}

export function interviewApplicationLabel(application) {
  return application
    ? `${application.companyName} — ${application.jobTitle}`
    : 'Application unavailable'
}

export function sortInterviewRecords(records) {
  return [...records].sort((a, b) =>
    a.interviewDate.localeCompare(b.interviewDate) ||
    a.interviewTime.localeCompare(b.interviewTime),
  )
}

export function getUpcomingInterviews(records, now = Date.now()) {
  return sortInterviewRecords(records.filter(record => {
    const start = toInterviewTimestamp(record.interviewDate, record.interviewTime)
    return record.status === 'SCHEDULED' && start !== null && start >= now
  }))
}

export function getInterviewSummary(records, now = Date.now()) {
  return {
    total: records.length,
    upcoming: getUpcomingInterviews(records, now).length,
    completed: records.filter(record => record.status === 'COMPLETED').length,
    applications: new Set(records.map(record => String(record.applicationId))).size,
  }
}
