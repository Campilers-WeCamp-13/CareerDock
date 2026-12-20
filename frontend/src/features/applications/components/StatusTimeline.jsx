import { CalendarCog, Check, CircleDot, XCircle } from 'lucide-react'
import { formatDate } from '../../../shared/utils/formatDate'
import { getStatusTimeline, isRejected, timelineProgress } from '../utils/statusTimeline'

const STATE_TEXT = {
  done: 'reached',
  current: 'current stage',
  upcoming: 'not reached',
}

function StageIcon({ state }) {
  if (state === 'done') return <Check size={14} aria-hidden="true" />
  if (state === 'current') return <CircleDot size={14} aria-hidden="true" />
  return null
}

// `onEditDates` is optional: without it the card is read-only.
export default function StatusTimeline({ application, onEditDates }) {
  const stages = getStatusTimeline(application)
  const rejected = isRejected(application)
  const { reached, total } = timelineProgress(application)

  return (
    <section className="card card-body status-timeline" aria-label="Status timeline">
      <div className="card-title status-timeline-head">
        <div>
          <h2>Status timeline</h2>
          <p className="subtitle">How far this application has progressed.</p>
        </div>
        {onEditDates && (
          <button type="button" className="btn btn-secondary" onClick={onEditDates}>
            <CalendarCog size={16} aria-hidden="true" /> Edit dates
          </button>
        )}
      </div>

      <ol className="status-timeline-track" data-rejected={rejected || undefined}>
        {stages.map(stage => (
          <li
            key={stage.status}
            className="status-timeline-stage"
            data-state={stage.state}
            aria-label={`${stage.label}: ${STATE_TEXT[stage.state]}${stage.date ? `, ${formatDate(stage.date)}` : ', no date'}`}
            aria-current={stage.state === 'current' ? 'step' : undefined}
          >
            <span className="status-timeline-marker" aria-hidden="true">
              <StageIcon state={stage.state} />
            </span>
            <span className="status-timeline-label" aria-hidden="true">{stage.label}</span>
            <span className="status-timeline-date" aria-hidden="true">
              {stage.date ? formatDate(stage.date) : '—'}
            </span>
          </li>
        ))}
      </ol>

      {rejected && (
        <p className="status-timeline-rejected" role="status">
          <XCircle size={16} aria-hidden="true" />
          This application was rejected
          {reached > 0 && <> after reaching {stages[reached].label.toLowerCase()}</>}.
        </p>
      )}

      {!rejected && reached === total && (
        <p className="status-timeline-complete" role="status">
          This application reached the offer stage.
        </p>
      )}

      <p className="subtitle status-timeline-hint">
        Moving the status to In Progress, Interview or Offer fills that stage&apos;s date with today
        if it is still empty. Use Edit dates to correct or clear any of them by hand.
      </p>
    </section>
  )
}
