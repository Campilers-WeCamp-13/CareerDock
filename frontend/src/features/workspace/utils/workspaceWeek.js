import { getFollowUpToday } from '../../follow-ups/utils/followUpDates'
import { calendarPeriodDates } from '../../follow-ups/utils/followUpCalendar'

// Calendar arithmetic is on GMT+7 date keys, not the browser's local midnight.
export function getWorkspaceWeek(overview, now = Date.now()) {
  const today = getFollowUpToday(now)
  if (!today) return null
  const dates = calendarPeriodDates(today, 'week')
  return {
    today,
    start: dates[0],
    end: dates[6],
    days: dates.map(date => ({
      date,
      interviews: overview.upcomingInterviews?.filter(record => record.interviewDate === date).length ?? null,
      followUps: overview.upcomingFollowUps?.filter(record => record.dueDate === date).length ?? null,
    })),
  }
}

export function workspaceDayPath(kind, date) {
  const route = kind === 'interview' ? '/interviews' : '/follow-ups'
  return route + '?' + new URLSearchParams({ date }).toString()
}
