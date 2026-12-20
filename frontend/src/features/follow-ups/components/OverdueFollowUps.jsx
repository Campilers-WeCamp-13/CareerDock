import { AlertTriangle } from 'lucide-react'
import FollowUpTaskItem from './FollowUpTaskItem'
import { getOverdueFollowUps } from '../utils/followUpRecords'

// "Needs Attention": incomplete tasks whose due date has passed. It is driven
// by the same filtered list as the task list, so a search narrows both.
export default function OverdueFollowUps({
  records, applications, now, busyId, onEdit, onDelete, onToggleComplete,
}) {
  const overdue = getOverdueFollowUps(records, now)
  if (overdue.length === 0) return null

  return (
    <section className="card follow-up-overdue" aria-labelledby="follow-up-overdue-title">
      <div className="follow-up-overdue-head">
        <AlertTriangle size={20} aria-hidden="true" />
        <div>
          <h2 id="follow-up-overdue-title">Needs attention</h2>
          <p className="subtitle">
            {overdue.length} overdue {overdue.length === 1 ? 'task is' : 'tasks are'} still pending.
          </p>
        </div>
      </div>
      <ul className="follow-up-list">
        {overdue.map(record => (
          <FollowUpTaskItem
            key={record.id}
            record={record}
            applications={applications}
            now={now}
            busy={String(busyId) === String(record.id)}
            onEdit={onEdit}
            onDelete={onDelete}
            onToggleComplete={onToggleComplete}
          />
        ))}
      </ul>
    </section>
  )
}
