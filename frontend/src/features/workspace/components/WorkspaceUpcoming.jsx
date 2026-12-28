import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { calendarDateLabel } from '../../follow-ups/utils/followUpCalendar'
import { isValidFollowUpDate } from '../../follow-ups/utils/followUpDates'
import { interviewDetailPath } from '../../interviews/utils/interviewRoutes'
import { workspaceDayPath } from '../utils/workspaceWeek'
import { interviewApplicationLabel } from '../../interviews/utils/interviewRecords'

function UpcomingPanel({ kind, records, applications }) {
  const isInterview = kind === 'interview'
  const title = isInterview ? 'Upcoming interviews' : 'Upcoming follow-ups'
  const titleId = 'workspace-upcoming-' + kind
  const route = isInterview ? '/interviews' : '/follow-ups'
  const preview = records?.slice(0, 3) ?? []
  const byId = new Map((applications ?? []).map(application => [String(application.id), application]))
  return (
    <section className="card workspace-upcoming-panel" aria-labelledby={titleId}>
      <header className="workspace-panel-head">
        <div>
          <h2 id={titleId}>{title}</h2>
          <p className="subtitle">{isInterview ? 'Next 3 scheduled interviews' : 'Next 3 due dates'}</p>
        </div>
        <Link to={route} className="workspace-view-all" aria-label={'View all ' + (isInterview ? 'interviews' : 'follow-ups')}>View all →</Link>
      </header>
      {records === null ? (
        <p className="subtitle workspace-upcoming-empty">Schedule unavailable.</p>
      ) : preview.length === 0 ? (
        <p className="subtitle workspace-upcoming-empty">No upcoming {isInterview ? 'interviews' : 'follow-ups'}.</p>
      ) : (
        <ul className="workspace-upcoming-list">
          {preview.map(record => {
            const date = isInterview ? record.interviewDate : record.dueDate
            const applicationLabel = interviewApplicationLabel(byId.get(String(record.applicationId)) ?? record.application)
            const validDate = isValidFollowUpDate(date)
            const path = isInterview ? interviewDetailPath(record.id) : workspaceDayPath('followup', date)
            return (
              <li key={record.id}>
                <Link to={path} className="workspace-preview">
                  <span className={'workspace-preview-date ' + kind}>
                    <strong>{validDate ? calendarDateLabel(date, { day: 'numeric' }) : '—'}</strong>
                    <small>{validDate ? calendarDateLabel(date, { month: 'short' }) : 'Unknown'}</small>
                  </span>
                  <span className="workspace-preview-copy">
                    <strong>{isInterview ? record.round : record.title}</strong>
                    <small>{applicationLabel}{isInterview && (' · ' + (record.interviewTime || 'Time not set'))}</small>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default function WorkspaceUpcoming({ overview, applications }) {
  return (
    <div className="workspace-upcoming-grid">
      <UpcomingPanel kind="interview" records={overview.upcomingInterviews} applications={applications} />
      <UpcomingPanel kind="followup" records={overview.upcomingFollowUps} applications={applications} />
    </div>
  )
}
