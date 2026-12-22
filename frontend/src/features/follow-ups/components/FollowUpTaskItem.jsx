import { Check, Pencil, Trash2, Undo2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  FOLLOW_UP_REMINDERS,
  FOLLOW_UP_TIMED_REMINDERS,
  NO_FOLLOW_UP_REMINDER,
} from '../followUpConstants'
import { formatFollowUpDueLabel, isFollowUpOverdue, isValidFollowUpTime } from '../utils/followUpDates'
import { findFollowUpApplication, followUpApplicationLabel } from '../utils/followUpRecords'
import { followUpDetailPath } from '../utils/followUpRoutes'

const monthFormatter = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })

export default function FollowUpTaskItem({
  record, applications, now, busy = false, onEdit, onDelete, onToggleComplete,
}) {
  const application = findFollowUpApplication(applications, record.applicationId)
  const applicationLabel = followUpApplicationLabel(application)
  const date = new Date(`${record.dueDate}T00:00:00Z`)
  const overdue = isFollowUpOverdue(record, now)
  const completed = record.status === 'COMPLETED'
  const timed = isValidFollowUpTime(record.dueTime)
  const reminder = (timed ? FOLLOW_UP_TIMED_REMINDERS : FOLLOW_UP_REMINDERS).find(option =>
    option.value !== NO_FOLLOW_UP_REMINDER && option.value === String(record.reminderMinutes),
  )

  return (
    <li
      className="follow-up-item"
      data-status={record.status}
      data-overdue={overdue || undefined}
    >
      <Link className="follow-up-item-link" to={followUpDetailPath(record.id)}>
        <div className="follow-up-item-date" aria-hidden="true">
          <strong>{date.getUTCDate()}</strong>
          <span>{monthFormatter.format(date)}</span>
        </div>
        <div className="follow-up-item-info">
          <strong className="follow-up-item-title">{record.title}</strong>
          <span className="sub">{applicationLabel}</span>
          <span className="sub">
            <time dateTime={timed ? `${record.dueDate}T${record.dueTime}` : record.dueDate}>
              {timed ? `${record.dueDate} at ${record.dueTime}` : record.dueDate}
            </time>
            {' · '}
            <span className="follow-up-item-due">{formatFollowUpDueLabel(record.dueDate, now)}</span>
          </span>
          {reminder && <span className="sub">Reminder {reminder.label}</span>}
        </div>
      </Link>

      <div className="follow-up-item-actions">
        <button
          type="button"
          className="icon-btn"
          disabled={busy}
          aria-label={completed ? `Reopen ${record.title}` : `Complete ${record.title}`}
          title={completed ? 'Mark as pending' : 'Mark as completed'}
          onClick={() => onToggleComplete(record)}
        >
          {completed
            ? <Undo2 size={16} aria-hidden="true" />
            : <Check size={16} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="icon-btn"
          disabled={busy}
          aria-label={`Edit ${record.title}`}
          title="Edit follow-up"
          onClick={() => onEdit(record)}
        >
          <Pencil size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn-danger"
          disabled={busy}
          aria-label={`Delete ${record.title}`}
          title="Delete follow-up"
          onClick={() => onDelete(record)}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
    </li>
  )
}
