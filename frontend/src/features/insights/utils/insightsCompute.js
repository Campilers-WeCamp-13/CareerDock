import {
  BREAKDOWN_LIMIT,
  DEFAULT_INACTIVITY_THRESHOLD_DAYS,
  FOLLOW_UP_STATES,
  INTERVIEW_STATES,
  PIPELINE_STAGES,
} from '../insightsConstants'
import {
  insightDaysBetween, insightRangeStart, insightsToday, isInsightDate, isInsightDateInRange,
} from './insightsDates'

// The Insights payload, computed from the records the workspace already has.
// It exists because /api/dashboard/insights is agreed but not built: in mock
// mode this stands in for it, and it encodes the contract's own definitions so
// the page is reading the same numbers either way.
//
// Every rule here comes from the endpoint description or the Insights schema:
// the cohort is the applications applied for inside the range, interviews and
// follow-ups are the ones linked to that cohort, and momentum alone ignores it.

const ACTIVE_STATUSES = new Set(['APPLIED', 'IN_PROGRESS', 'INTERVIEW'])
const COUNTED_INTERVIEWS = new Set(['SCHEDULED', 'COMPLETED'])

const percentOf = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : null)

const countBy = (keys, records, read) => {
  const counts = Object.fromEntries(keys.map(key => [key, 0]))
  for (const record of records) {
    const key = read(record)
    if (key in counts) counts[key] += 1
  }
  return counts
}

// Highest count first, then by label, cut to the eight the contract returns.
// The total is counted before the cut, so the page can say "8 of 14".
//
// `interviewApplications` and `offers` ride along beside the count the contract
// defines: the prototype's breakdown tables compare three measures per row, and
// a platform's count alone says nothing about whether it led anywhere. They are
// extra fields, never a replacement - a payload without them still renders.
function topLabels(records, read, { interviewed }) {
  const totals = new Map()
  for (const record of records) {
    const label = read(record)
    if (!label) continue
    const row = totals.get(label) ?? { label, count: 0, interviewApplications: 0, offers: 0 }
    row.count += 1
    row.interviewApplications += interviewed.has(record.id) ? 1 : 0
    row.offers += record.status === 'OFFER' ? 1 : 0
    totals.set(label, row)
  }
  const sorted = [...totals.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))

  return { items: sorted.slice(0, BREAKDOWN_LIMIT), total: sorted.length }
}

// `label = platform code, or platformOtherName for OTHER`, straight from the
// contract. The display name for a code is the page's business, not this one's.
const platformLabel = application => (application.platform === 'OTHER'
  ? application.platformOtherName?.trim() || 'Other'
  : application.platform)

// A follow-up is overdue when it is pending and was due before today; the same
// derivation the Follow-ups page uses, never a stored flag.
const followUpState = (record, today) => {
  if (record.status === 'COMPLETED') return 'COMPLETED'
  if (record.status !== 'PENDING') return null
  return isInsightDate(record.dueDate) && record.dueDate < today ? 'OVERDUE' : 'OPEN'
}

export function computeInsights({
  applications = [],
  interviews = [],
  followUps = [],
  range,
  thresholdDays = DEFAULT_INACTIVITY_THRESHOLD_DAYS,
  now = Date.now(),
}) {
  const today = insightsToday(now)
  const from = insightRangeStart(range, today)

  const cohort = applications.filter(application =>
    isInsightDateInRange(application.appliedDate, from, today))
  const appliedOn = new Map(cohort.map(application => [application.id, application.appliedDate]))

  const linkedInterviews = interviews.filter(interview => appliedOn.has(interview.applicationId))
  const linkedFollowUps = followUps.filter(followUp => appliedOn.has(followUp.applicationId))

  // "SCHEDULED or COMPLETED, dated on or after the application's appliedDate":
  // an interview recorded before the application was sent belongs to an earlier
  // attempt at the same company, not to this one.
  const countedInterviews = linkedInterviews.filter(interview =>
    COUNTED_INTERVIEWS.has(interview.status)
    && isInsightDate(interview.interviewDate)
    && interview.interviewDate >= appliedOn.get(interview.applicationId))

  const offers = cohort.filter(application => application.status === 'OFFER').length
  const trackedFollowUps = linkedFollowUps.filter(followUp =>
    followUp.status === 'PENDING' || followUp.status === 'COMPLETED')
  const completedFollowUps = trackedFollowUps.filter(followUp => followUp.status === 'COMPLETED')

  // Counted from statusUpdatedAt, or from appliedDate when the status has never
  // moved, exactly as the contract says to read a null.
  const awaiting = cohort.filter(application => {
    if (!ACTIVE_STATUSES.has(application.status)) return false
    const since = application.statusUpdatedAt
      ? application.statusUpdatedAt.slice(0, 10)
      : application.appliedDate
    return isInsightDate(since) && insightDaysBetween(since, today) >= thresholdDays
  }).length

  const interviewed = new Set(countedInterviews.map(interview => interview.applicationId))
  const platforms = topLabels(cohort, platformLabel, { interviewed })
  const positions = topLabels(cohort, application => application.jobTitle?.trim(), { interviewed })

  // Momentum covers every application and ignores the range, so a short range
  // still shows the whole history behind it.
  const perDay = new Map()
  for (const application of applications) {
    if (!isInsightDate(application.appliedDate)) continue
    perDay.set(application.appliedDate, (perDay.get(application.appliedDate) ?? 0) + 1)
  }

  return {
    range,
    from,
    to: today,
    applications: cohort.length,
    interviews: {
      count: countedInterviews.length,
      applications: interviewed.size,
    },
    offers: { count: offers, percent: percentOf(offers, cohort.length) },
    followUpCompletion: {
      completed: completedFollowUps.length,
      tracked: trackedFollowUps.length,
      percent: percentOf(completedFollowUps.length, trackedFollowUps.length),
    },
    breakdown: {
      pipeline: countBy(
        PIPELINE_STAGES.map(stage => stage.key),
        cohort,
        application => application.status,
      ),
      platforms: platforms.items,
      positions: positions.items,
      platformsTotal: platforms.total,
      positionsTotal: positions.total,
      interviewStatus: countBy(
        INTERVIEW_STATES.map(state => state.key),
        linkedInterviews,
        interview => interview.status,
      ),
      followUpStatus: countBy(
        FOLLOW_UP_STATES.map(state => state.key),
        linkedFollowUps,
        followUp => followUpState(followUp, today),
      ),
    },
    awaiting: { thresholdDays, count: awaiting },
    momentum: [...perDay]
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  }
}
