import { request } from '../../../shared/api/client'
import { listApplications } from '../../applications/services/applicationService'
import { listInterviews } from '../../interviews/services/interviewService'
import { listFollowUps } from '../../follow-ups/services/followUpService'
import { isValidFollowUpDate } from '../../follow-ups/utils/followUpDates'
import { calendarPeriodDates } from '../../follow-ups/utils/followUpCalendar'

const emptySources = () => ({ applications: null, interviews: null, followUps: null })
const sourceNames = ['applications', 'interviews', 'followUps']
const countNames = ['upcomingInterviews', 'pendingFollowUps', 'activeApplications', 'overdueFollowUps']
const isCount = value => Number.isSafeInteger(value) && value >= 0

// Counts and weekly badges are independent of the three-item preview arrays.
function isValidSnapshot(snapshot) {
  const days = snapshot?.week?.days
  const preview = (records, dateField) => Array.isArray(records)
    && records.length <= 3
    && records.every(record => record?.id != null && isValidFollowUpDate(record[dateField]))
  if (!countNames.every(name => isCount(snapshot?.counts?.[name]))
    || !Array.isArray(days) || days.length !== 7
    || !isValidFollowUpDate(days[0]?.date)
    || !preview(snapshot.upcomingInterviews, 'interviewDate')
    || !preview(snapshot.upcomingFollowUps, 'dueDate')) return false
  const dates = calendarPeriodDates(days[0].date, 'week')
  return days.every((day, index) => day?.date === dates[index]
    && isCount(day.interviews) && isCount(day.followUps))
}

export async function fetchWorkspaceSnapshot() {
  const snapshot = await request('GET', '/dashboard/workspace')
  if (!isValidSnapshot(snapshot)) throw new Error('Invalid workspace response')
  return snapshot
}

async function loadExistingSources(interviewScope, followUpScope) {
  const requests = [
    () => listApplications(),
    () => listInterviews(interviewScope),
    () => listFollowUps(followUpScope),
  ]
  const settled = await Promise.allSettled(requests.map(load => Promise.resolve().then(load)))
  const sources = emptySources()
  const failed = []
  settled.forEach((entry, index) => {
    const name = sourceNames[index]
    if (entry.status === 'fulfilled' && Array.isArray(entry.value)) sources[name] = entry.value
    else failed.push(name)
  })
  return { sources, failed }
}

export async function loadWorkspace(interviewScope, followUpScope) {
  if (import.meta.env.VITE_USE_MOCK !== 'false') {
    return loadExistingSources(interviewScope, followUpScope)
  }
  try {
    return { snapshot: await fetchWorkspaceSnapshot(), failed: [] }
  } catch (error) {
    // During the API rollout only, fall back to existing REAL adapters when
    // the aggregate route is not implemented. Never replace failed real data
    // with mock storage, and never mask auth, server or malformed-data errors.
    if (error?.status === 404 || error?.status === 501) {
      return loadExistingSources(interviewScope, followUpScope)
    }
    return { sources: emptySources(), failed: ['workspace'] }
  }
}
