import { getUpcomingInterviews } from '../../interviews/utils/interviewRecords'
import { isFollowUpOverdue, isValidFollowUpDate } from '../../follow-ups/utils/followUpDates'

const ACTIVE_STATUSES = new Set(['APPLIED', 'IN_PROGRESS', 'INTERVIEW'])

// null means a source could not be loaded, not an empty result.
export function getWorkspaceOverview({ applications, interviews, followUps }, now = Date.now()) {
  const applicationIds = applications === null
    ? null
    : new Set(applications.map(application => String(application.id)))
  const linked = records => records === null || applicationIds === null
    ? null
    : records.filter(record => record.applicationId != null && applicationIds.has(String(record.applicationId)))
  const linkedInterviews = linked(interviews)
  const linkedFollowUps = linked(followUps)
  const upcomingInterviews = linkedInterviews === null ? null : getUpcomingInterviews(linkedInterviews, now)
  const pending = linkedFollowUps === null ? null : linkedFollowUps
    .filter(record => record.status === 'PENDING')
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))
      || String(a.id).localeCompare(String(b.id)))
  const overdue = pending?.filter(record => isFollowUpOverdue(record, now)) ?? null
  const upcomingFollowUps = pending?.filter(record => isValidFollowUpDate(record.dueDate) && !isFollowUpOverdue(record, now)) ?? null

  return {
    activeApplications: applications?.filter(application => ACTIVE_STATUSES.has(application.status)).length ?? null,
    upcomingInterviews,
    pendingFollowUps: pending,
    overdueFollowUps: overdue,
    upcomingFollowUps,
  }
}
