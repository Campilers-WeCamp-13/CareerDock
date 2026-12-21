// Status timeline (PRD 5.2, F04). The timeline is the four milestone dates on
// the application itself: there is no status_history table, and docs/erd-and-schema.md
// records that decision. REJECTED is not a stage on the ladder; it is a terminal
// outcome that can happen from any stage, so it is reported separately.
export const TIMELINE_STAGES = [
  { status: 'APPLIED', label: 'Applied', field: 'appliedDate' },
  { status: 'IN_PROGRESS', label: 'In Progress', field: 'inProgressDate' },
  { status: 'INTERVIEW', label: 'Interview', field: 'interviewDate' },
  { status: 'OFFER', label: 'Offer', field: 'offerDate' },
]

export const MILESTONE_FIELDS = ['inProgressDate', 'interviewDate', 'offerDate']

export function isRejected(application) {
  return application?.status === 'REJECTED'
}

// A rejected application keeps whatever stages it had reached, so progress is
// measured by the furthest stage that carries a date.
function reachedIndex(application) {
  const index = TIMELINE_STAGES.findIndex(stage => stage.status === application?.status)
  if (index >= 0) return index

  let furthest = 0
  TIMELINE_STAGES.forEach((stage, position) => {
    if (application?.[stage.field]) furthest = position
  })
  return furthest
}

export function getStatusTimeline(application) {
  const reached = reachedIndex(application)
  const rejected = isRejected(application)

  return TIMELINE_STAGES.map((stage, index) => ({
    ...stage,
    date: application?.[stage.field] ?? null,
    state: index < reached ? 'done'
      : index === reached ? (rejected ? 'done' : 'current')
        : 'upcoming',
  }))
}

// How far along the ladder the application is, for the progress indicator.
export function timelineProgress(application) {
  return {
    reached: reachedIndex(application),
    total: TIMELINE_STAGES.length - 1,
  }
}
