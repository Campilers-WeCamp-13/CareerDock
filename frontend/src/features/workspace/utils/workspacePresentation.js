import { getFollowUpToday } from '../../follow-ups/utils/followUpDates'
import { getWorkspaceOverview } from './workspaceOverview'
import { getWorkspaceWeek } from './workspaceWeek'

// Reuse the same UI for the contracted aggregate API and legacy/mock sources.
// Do not derive total counts or weekly badges from capped server previews.
export function getWorkspacePresentation(result, now = Date.now()) {
  if (result.snapshot) {
    const { counts, week, upcomingInterviews, upcomingFollowUps } = result.snapshot
    return {
      counts,
      week: {
        today: getFollowUpToday(now),
        start: week.days[0].date,
        end: week.days[6].date,
        days: week.days,
      },
      // The API calls it startTime; the panel reads interviewTime.
      upcomingInterviews: upcomingInterviews.map(record => ({ ...record, interviewTime: record.startTime ?? record.interviewTime })),
      upcomingFollowUps,
      applications: null,
    }
  }
  const overview = getWorkspaceOverview(result.sources, now)
  return {
    counts: {
      upcomingInterviews: overview.upcomingInterviews?.length ?? null,
      pendingFollowUps: overview.pendingFollowUps?.length ?? null,
      activeApplications: overview.activeApplications,
      overdueFollowUps: overview.overdueFollowUps?.length ?? null,
    },
    week: getWorkspaceWeek(overview, now),
    upcomingInterviews: overview.upcomingInterviews,
    upcomingFollowUps: overview.upcomingFollowUps,
    applications: result.sources.applications,
  }
}
