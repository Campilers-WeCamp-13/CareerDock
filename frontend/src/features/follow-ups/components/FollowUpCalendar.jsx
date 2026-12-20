import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import {
  CALENDAR_VIEWS, WEEKDAYS,
  calendarDateLabel, calendarMonthCells, calendarPeriodDates, calendarRangeLabel,
  calendarYearMonths, groupCalendarFollowUps, shiftCalendarPeriod,
} from '../utils/followUpCalendar'
import { getFollowUpToday, isFollowUpOverdue } from '../utils/followUpDates'
import { findFollowUpApplication, followUpApplicationLabel } from '../utils/followUpRecords'

import '../styles/follow-up-calendar.css'

function CalendarTask({ record, applications, now, onEdit }) {
  const application = findFollowUpApplication(applications, record.applicationId)
  const applicationLabel = followUpApplicationLabel(application)
  const overdue = isFollowUpOverdue(record, now)
  const title = `${record.title} · ${applicationLabel} · due ${record.dueDate} · ${record.status}`

  return (
    <button
      type="button"
      className="follow-up-calendar-task"
      data-status={record.status}
      data-overdue={overdue || undefined}
      aria-label={`Edit ${record.title}, ${applicationLabel}, due ${record.dueDate}`}
      title={title}
      onClick={() => onEdit(record)}
    >
      <strong>{record.title}</strong>
      <small>{applicationLabel}</small>
    </button>
  )
}

function DayColumns({ dates, groups, applications, now, today, canAdd, onEdit, onAdd }) {
  return (
    <div className="follow-up-calendar-days" style={{ '--calendar-days': dates.length }}>
      {dates.map(date => {
        const dayRecords = groups.get(date) ?? []
        return (
          <section key={date} className="follow-up-calendar-day" aria-label={date}>
            <header className="follow-up-calendar-day-head" data-today={date === today || undefined}>
              <strong>{calendarDateLabel(date, { weekday: 'short' })}</strong>
              <span>{calendarDateLabel(date, { day: 'numeric', month: 'short' })}</span>
            </header>
            <div className="follow-up-calendar-day-body">
              {dayRecords.map(record => (
                <CalendarTask
                  key={record.id}
                  record={record}
                  applications={applications}
                  now={now}
                  onEdit={onEdit}
                />
              ))}
              {canAdd && (
                <button
                  type="button"
                  className="follow-up-calendar-add"
                  aria-label={`Add follow-up due ${date}`}
                  title={`Add follow-up · ${date}`}
                  onClick={() => onAdd({ dueDate: date })}
                >
                  <Plus size={14} aria-hidden="true" /> Add
                </button>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function MonthGrid({ anchor, today, groups, applications, now, onEdit, onDay }) {
  return (
    <div className="follow-up-calendar-month-grid">
      {WEEKDAYS.map(day => (
        <div className="follow-up-calendar-weekday" key={day}>{day}</div>
      ))}
      {calendarMonthCells(anchor).map((date, index) => date === null ? (
        <div key={`blank-${index}`} className="follow-up-calendar-month-cell follow-up-calendar-blank" />
      ) : (
        <div key={date} className="follow-up-calendar-month-cell">
          <button
            type="button"
            className="follow-up-calendar-date"
            aria-label={`Open day ${date}`}
            aria-current={date === today ? 'date' : undefined}
            onClick={() => onDay(date)}
          >
            {Number(date.slice(8, 10))}
          </button>
          <div className="follow-up-calendar-month-tasks">
            {(groups.get(date) ?? []).map(record => (
              <CalendarTask
                key={record.id}
                record={record}
                applications={applications}
                now={now}
                onEdit={onEdit}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function YearGrid({ anchor, today, groups, now, onDay }) {
  return (
    <div className="follow-up-calendar-year-grid">
      {calendarYearMonths(anchor).map(month => (
        <section
          key={month}
          className="follow-up-calendar-mini-month"
          aria-label={calendarDateLabel(month, { month: 'long' })}
        >
          <h3>{calendarDateLabel(month, { month: 'long' })}</h3>
          <div className="follow-up-calendar-mini-days">
            {WEEKDAYS.map(day => (
              <span key={day} className="follow-up-calendar-weekday">{day.slice(0, 1)}</span>
            ))}
            {calendarMonthCells(month).map((date, index) => {
              if (!date) return <span key={`blank-${index}`} />
              const records = groups.get(date) ?? []
              const overdue = records.some(record => isFollowUpOverdue(record, now))
              return (
                <button
                  type="button"
                  className="follow-up-calendar-mini-date"
                  key={date}
                  data-has-tasks={records.length > 0}
                  data-overdue={overdue || undefined}
                  aria-current={date === today ? 'date' : undefined}
                  aria-label={`Open day ${date}, ${records.length} ${records.length === 1 ? 'task' : 'tasks'}`}
                  title={`${date}: ${records.length} ${records.length === 1 ? 'task' : 'tasks'}`}
                  onClick={() => onDay(date)}
                >
                  <span>{Number(date.slice(8, 10))}</span>
                  {records.length > 0 && (
                    <span className="follow-up-calendar-year-count" aria-hidden="true">
                      {records.length}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

export default function FollowUpCalendar({
  records, applications, now, canAdd, view, anchor, onViewChange, onAnchorChange, onEdit, onAdd,
}) {
  const today = getFollowUpToday(now)
  const groups = groupCalendarFollowUps(records)

  function navigate(amount) {
    onAnchorChange(shiftCalendarPeriod(anchor, view, amount))
  }

  function openDay(date) {
    onAnchorChange(date)
    onViewChange('day')
  }

  return (
    <section className="card follow-up-calendar" aria-labelledby="follow-up-calendar-title">
      <div className="follow-up-calendar-toolbar">
        <div>
          <h2 id="follow-up-calendar-title">Calendar</h2>
          <p className="subtitle" aria-live="polite" data-testid="follow-up-calendar-period">
            {calendarRangeLabel(anchor, view)}
          </p>
        </div>
        <div className="follow-up-calendar-controls">
          <button type="button" className="btn btn-secondary" aria-label="Previous" onClick={() => navigate(-1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onAnchorChange(today)}>
            Today
          </button>
          <button type="button" className="btn btn-secondary" aria-label="Next" onClick={() => navigate(1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <select
            className="follow-up-calendar-view"
            aria-label="Calendar view"
            value={view}
            onChange={event => onViewChange(event.target.value)}
          >
            {CALENDAR_VIEWS.map(option => (
              <option key={option} value={option}>
                {option[0].toUpperCase() + option.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {view === 'day' || view === 'week' ? (
        <DayColumns
          dates={calendarPeriodDates(anchor, view)}
          groups={groups}
          applications={applications}
          now={now}
          today={today}
          canAdd={canAdd}
          onEdit={onEdit}
          onAdd={onAdd}
        />
      ) : view === 'month' ? (
        <MonthGrid
          anchor={anchor}
          today={today}
          groups={groups}
          applications={applications}
          now={now}
          onEdit={onEdit}
          onDay={openDay}
        />
      ) : (
        <YearGrid anchor={anchor} today={today} groups={groups} now={now} onDay={openDay} />
      )}

      <footer className="follow-up-calendar-legend">
        <span>Tasks are placed on their due date (GMT+7).</span>
        {view !== 'year' && <span>Click a task to edit it.</span>}
        {(view === 'month' || view === 'year') && <span>Choose a date to open Day view.</span>}
      </footer>
    </section>
  )
}
