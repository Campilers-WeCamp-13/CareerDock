import { AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DEFAULT_INACTIVITY_THRESHOLD_DAYS, STATUSES } from '../constants'
import { formatDate } from '../../../shared/utils/formatDate'
import { platformText } from '../utils/platform'
import { applicationToday, formatInactivityWarning, isApplicationAwaiting } from '../utils/applicationInactivity'
import ApplicationActions from './ApplicationActions'
import StatusSelect from './StatusSelect'

// One column per status. Drag a card to change its status; the dropdown on each card does
// the same for keyboard and touch users, where native drag and drop is not available.
//
// An open application with no recorded status change for thresholdDays or more
// is marked awaiting (PRD module 8). The mark is a review prompt, not a stage:
// the card keeps its column and its status, so nothing about the record changes.
//
// A marked card also offers the one action the prompt implies: chase it
// (AC-KANB-04, 08). That opens the Follow-ups page filtered to this
// application, where the task can be read or added, rather than reaching into
// the follow-ups feature from here.
export default function ApplicationBoard({
  applications,
  thresholdDays = DEFAULT_INACTIVITY_THRESHOLD_DAYS,
  onStatusChange,
  onEdit,
  onDelete,
}) {
  const [dropTarget, setDropTarget] = useState(null)
  const today = applicationToday()

  function handleDrop(event, status) {
    event.preventDefault()
    setDropTarget(null)
    const id = event.dataTransfer.getData('text/plain')
    const application = applications.find((record) => String(record.id) === id)
    if (application && application.status !== status) onStatusChange(application, status)
  }

  return (
    <div className="board">
      {STATUSES.map(({ value, label }) => {
        const cards = applications.filter((application) => application.status === value)
        return (
          <section
            key={value}
            className="column"
            aria-label={label}
            data-over={dropTarget === value || undefined}
            onDragOver={(event) => {
              event.preventDefault()
              setDropTarget(value)
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setDropTarget(null)
            }}
            onDrop={(event) => handleDrop(event, value)}
          >
            <header className="column-head">
              <h2 className="pill" data-status={value}>
                {label}
              </h2>
              <span className="sub">{cards.length}</span>
            </header>
            {cards.map((application) => {
              const awaiting = isApplicationAwaiting(application, thresholdDays, today)
                ? formatInactivityWarning(application, today)
                : null

              return (
                <article
                  key={application.id}
                  className="board-card"
                  data-awaiting={awaiting ? true : undefined}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', String(application.id))
                    event.dataTransfer.effectAllowed = 'move'
                  }}
                  onDragEnd={() => setDropTarget(null)}
                >
                  <strong>{application.companyName}</strong>
                  <p>{application.jobTitle}</p>
                  <p className="sub">{platformText(application)}</p>
                  <p className="sub">{formatDate(application.appliedDate)}</p>
                  {awaiting && (
                    <>
                      <span className="awaiting-tag">
                        <AlertTriangle size={13} aria-hidden="true" />
                        {awaiting.tag}
                      </span>
                      <Link
                        className="inline-link awaiting-follow"
                        to={`/follow-ups?application=${application.id}`}
                        aria-label={`Review the follow-up for ${application.jobTitle} at ${application.companyName}`}
                      >
                        Review follow-up →
                      </Link>
                    </>
                  )}
                  <StatusSelect
                    application={application}
                    onChange={(status) => onStatusChange(application, status)}
                  />
                  <ApplicationActions
                    application={application}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                </article>
              )
            })}
            {cards.length === 0 && <p className="column-empty">No applications</p>}
          </section>
        )
      })}
    </div>
  )
}
