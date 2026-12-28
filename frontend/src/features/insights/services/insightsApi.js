import { request } from '../../../shared/api/client'
import {
  FOLLOW_UP_STATES, INTERVIEW_STATES, PIPELINE_STAGES,
} from '../insightsConstants'

// Wire adapter for /api/dashboard/insights (docs/openapi.yaml, F09).
// Keep API names and shapes at the feature boundary: the page reads the shape
// this returns, never a raw response.

const counts = (keys, source) => Object.fromEntries(
  keys.map(key => [key, Number(source?.[key] ?? 0)]),
)

// Only a whole number is a count; anything else reads as nothing recorded.
// `interviewApplications` and `offers` are the two extra measures the Sprint 3
// breakdown tables show. They are not in the agreed schema yet, so they are
// read when a payload carries them and left off when it does not: the table
// drops those columns rather than printing a zero nobody counted.
const extra = value => (Number.isFinite(value) ? { value: Number(value) } : null)

const labelCounts = items => (Array.isArray(items) ? items : [])
  .filter(item => typeof item?.label === 'string' && Number.isFinite(item.count))
  .map(item => {
    const interviewApplications = extra(item.interviewApplications)
    const offers = extra(item.offers)
    return {
      label: item.label,
      count: Number(item.count),
      ...(interviewApplications ? { interviewApplications: interviewApplications.value } : {}),
      ...(offers ? { offers: offers.value } : {}),
    }
  })

// A percentage is null when there is nothing to divide by, which the page shows
// as a dash rather than as 0%.
const percent = value => (Number.isFinite(value) ? Number(value) : null)

export function fromWire(payload) {
  if (!payload || typeof payload !== 'object' || typeof payload.to !== 'string') {
    throw new Error('Unexpected insights API response.')
  }
  const breakdown = payload.breakdown ?? {}

  return {
    range: String(payload.range ?? ''),
    from: payload.from ?? null,
    to: payload.to,
    applications: Number(payload.applications ?? 0),
    interviews: {
      count: Number(payload.interviews?.count ?? 0),
      applications: Number(payload.interviews?.applications ?? 0),
    },
    offers: {
      count: Number(payload.offers?.count ?? 0),
      percent: percent(payload.offers?.percent),
    },
    followUpCompletion: {
      completed: Number(payload.followUpCompletion?.completed ?? 0),
      tracked: Number(payload.followUpCompletion?.tracked ?? 0),
      percent: percent(payload.followUpCompletion?.percent),
    },
    breakdown: {
      pipeline: counts(PIPELINE_STAGES.map(stage => stage.key), breakdown.pipeline),
      platforms: labelCounts(breakdown.platforms),
      positions: labelCounts(breakdown.positions),
      platformsTotal: Number(breakdown.platformsTotal ?? 0),
      positionsTotal: Number(breakdown.positionsTotal ?? 0),
      interviewStatus: counts(INTERVIEW_STATES.map(state => state.key), breakdown.interviewStatus),
      followUpStatus: counts(FOLLOW_UP_STATES.map(state => state.key), breakdown.followUpStatus),
    },
    awaiting: {
      thresholdDays: Number(payload.awaiting?.thresholdDays ?? 0),
      count: Number(payload.awaiting?.count ?? 0),
    },
    momentum: (Array.isArray(payload.momentum) ? payload.momentum : [])
      .filter(entry => typeof entry?.date === 'string' && Number.isFinite(entry.count))
      .map(entry => ({ date: entry.date, count: Number(entry.count) })),
  }
}

export async function fetchInsights(range) {
  return fromWire(await request('GET', `/dashboard/insights?range=${encodeURIComponent(range)}`))
}
