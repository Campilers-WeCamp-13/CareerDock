import { Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { interviewDetailPath } from '../utils/interviewRoutes'
import { INTERVIEW_REMINDERS, INTERVIEW_STATUSES, NO_INTERVIEW_REMINDER } from '../interviewConstants'
import { calendarEventColor } from '../utils/interviewCalendar'
import { DEFAULT_INTERVIEW_FILTERS } from '../utils/interviewFilters'
import { formatInterviewTime } from '../utils/interviewDateTime'
import {
  findInterviewApplication,
  interviewApplicationLabel,
} from '../utils/interviewRecords'

import '../styles/interview-colors.css'

const monthFormatter = new Intl.DateTimeFormat('en-GB', {
  month: 'short', timeZone: 'UTC',
})

export default function UpcomingInterviews({
  records, applications, filters, onFiltersChange, onEdit, onDelete,
}) {
  const hasFilters = filters.keyword !== '' || filters.status !== 'ALL'

  return (
    <section className="card interview-upcoming" aria-labelledby="interview-upcoming-title">
      <div className="interview-upcoming-head">
        <div>
          <h2 id="interview-upcoming-title">Upcoming interviews</h2>
          <p className="subtitle">Your next scheduled events</p>
        </div>
        <span className="subtitle" aria-live="polite">
          {records.length} {records.length === 1 ? 'interview' : 'interviews'}
        </span>
      </div>

      <div className="interview-filters" role="region" aria-label="Search and filter interviews">
        <label className="field">
          <span>Search interviews</span>
          <input
            type="search"
            placeholder="Search interview or company..."
            value={filters.keyword}
            onChange={event => onFiltersChange({ ...filters, keyword: event.target.value })}
          />
        </label>
        <label className="field">
          <span>Interview status</span>
          <select
            value={filters.status}
            onChange={event => onFiltersChange({ ...filters, status: event.target.value })}
          >
            <option value="ALL">All statuses</option>
            {INTERVIEW_STATUSES.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        {hasFilters && (
          <button type="button" className="btn btn-secondary"
            onClick={() => onFiltersChange(DEFAULT_INTERVIEW_FILTERS)}>
            Reset filters
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <div className="state interview-upcoming-empty">
          <h2>No upcoming interviews</h2>
          <p>Add an interview to see it here.</p>
        </div>
      ) : (
        <ul className="interview-upcoming-list">
          {records.map(record => {
            const application = findInterviewApplication(applications, record.applicationId)
            const date = new Date(`${record.interviewDate}T00:00:00Z`)
            const reminder = INTERVIEW_REMINDERS.find(option =>
              option.value !== NO_INTERVIEW_REMINDER && option.value === String(record.reminderMinutes),
            )
            return (
              <li key={record.id} className="interview-upcoming-item" data-color={calendarEventColor(record)}>
                <Link className="interview-upcoming-link" to={interviewDetailPath(record.id)}>
                  <div className="interview-upcoming-date">
                    <strong>{date.getUTCDate()}</strong>
                    <span>{monthFormatter.format(date)}</span>
                  </div>
                  <div className="interview-upcoming-info">
                    <strong>{record.round}</strong>
                    <span className="sub">{interviewApplicationLabel(application)}</span>
                    <span className="sub">
                      <time dateTime={`${record.interviewDate}T${record.interviewTime}:00+07:00`}>
                        {record.interviewDate} · {formatInterviewTime(record.interviewTime, record.timeFormat)}
                      </time>
                      {' · '}{record.durationMinutes} min
                    </span>
                    {reminder && <span className="sub">Reminder {reminder.label}</span>}
                  </div>
                </Link>
                <div className="interview-upcoming-actions">
                  <button type="button" className="icon-btn"
                    aria-label={`Edit ${record.round}`} title="Edit interview"
                    onClick={() => onEdit(record)}>
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                  <button type="button" className="icon-btn icon-btn-danger"
                    aria-label={`Delete ${record.round}`} title="Delete interview"
                    onClick={() => onDelete(record)}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
