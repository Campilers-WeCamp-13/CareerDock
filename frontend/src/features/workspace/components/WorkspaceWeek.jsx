import { Link } from 'react-router-dom'
import { calendarDateLabel } from '../../follow-ups/utils/followUpCalendar'
import { workspaceDayPath } from '../utils/workspaceWeek'

const weekday = date => calendarDateLabel(date, { weekday: 'short' })
const day = date => calendarDateLabel(date, { day: 'numeric' })
const fullDate = date => calendarDateLabel(date, { day: 'numeric', month: 'short', year: 'numeric' })

function WeekEvent({ kind, count, date }) {
  if (!count) return null
  const noun = kind === 'interview' ? 'interview' : 'follow-up'
  const label = count === 1 ? noun : noun + 's'
  return (
    <Link
      className={'workspace-week-event ' + kind}
      to={workspaceDayPath(kind, date)}
      aria-label={`${count} ${label} on ${fullDate(date)}`}
      title={`${count} ${label}`}
    >
      {count} <span className="workspace-event-long">{label}</span><span className="workspace-event-short" aria-hidden="true">{kind === 'interview' ? 'IV' : 'FU'}</span>
    </Link>
  )
}

export default function WorkspaceWeek({ overview }) {
  const week = overview.week
  if (!week) return null
  const unavailable = [
    overview.upcomingInterviews === null ? 'Interview' : null,
    overview.upcomingFollowUps === null ? 'Follow-up' : null,
  ].filter(Boolean)
  return (
    <section className="card workspace-week-panel" aria-labelledby="workspace-week-title">
      <header className="workspace-panel-head">
        <div>
          <h2 id="workspace-week-title">This week at a glance</h2>
          <p className="subtitle">{fullDate(week.start)} – {fullDate(week.end)} · GMT+7</p>
        </div>
      </header>
      {unavailable.length > 0 && <p className="subtitle workspace-unavailable">{unavailable.join(' and ')} schedule unavailable.</p>}
      {unavailable.length !== 2 && (
        <div className="workspace-week-grid">
          {week.days.map(item => (
            <div key={item.date} className={`workspace-day${item.date === week.today ? ' is-today' : item.date < week.today ? ' is-past' : ''}`} aria-label={fullDate(item.date)} aria-current={item.date === week.today ? 'date' : undefined}>
              <small>{weekday(item.date)}</small>
              <strong>{day(item.date)}</strong>
              <div className="workspace-day-events">
                <WeekEvent kind="interview" count={item.interviews} date={item.date} />
                <WeekEvent kind="followup" count={item.followUps} date={item.date} />
                {!item.interviews && !item.followUps && <span className="workspace-week-empty" aria-hidden="true">—</span>}
              </div>
            </div>
          ))}
        </div>
      )}
      {unavailable.length !== 2 && (
        <div className="workspace-week-legend">
          <span><i className="interview" aria-hidden="true" />Interview</span>
          <span><i className="followup" aria-hidden="true" />Follow-up</span>
          <span>Upcoming only</span>
        </div>
      )}
    </section>
  )
}
