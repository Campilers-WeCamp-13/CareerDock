import FollowUpFilters from './FollowUpFilters'
import FollowUpTaskItem from './FollowUpTaskItem'
import { calendarDateLabel } from '../utils/followUpCalendar'
import { getFollowUpToday } from '../utils/followUpDates'
import { groupFollowUpsByDueDate } from '../utils/followUpRecords'

function dayHeading(date, today) {
  const label = calendarDateLabel(date, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
  if (date === today) return `Today · ${label}`
  return label
}

export default function FollowUpTaskList({
  records, applications, filters, now, busyId, onFiltersChange, onEdit, onDelete, onToggleComplete,
}) {
  const today = getFollowUpToday(now)
  const groups = groupFollowUpsByDueDate(records)

  return (
    <section className="card follow-up-tasks" aria-labelledby="follow-up-tasks-title">
      <div className="follow-up-tasks-head">
        <div>
          <h2 id="follow-up-tasks-title">Task list</h2>
          <p className="subtitle">Your follow-up tasks grouped by due date</p>
        </div>
        <span className="subtitle" aria-live="polite">
          {records.length} {records.length === 1 ? 'task' : 'tasks'}
        </span>
      </div>

      <FollowUpFilters
        filters={filters}
        applications={applications}
        onChange={onFiltersChange}
      />

      {records.length === 0 ? (
        <div className="state follow-up-tasks-empty">
          <h3>No follow-up tasks</h3>
          <p>Add a follow-up, or change your search and filters.</p>
        </div>
      ) : (
        <div className="follow-up-groups">
          {[...groups].map(([date, dayRecords]) => (
            <section key={date} className="follow-up-group" aria-label={dayHeading(date, today)}>
              <h3 className="follow-up-group-heading" data-today={date === today || undefined}>
                {dayHeading(date, today)}
                <span className="subtitle">
                  {dayRecords.length} {dayRecords.length === 1 ? 'task' : 'tasks'}
                </span>
              </h3>
              <ul className="follow-up-list">
                {dayRecords.map(record => (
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
          ))}
        </div>
      )}
    </section>
  )
}
