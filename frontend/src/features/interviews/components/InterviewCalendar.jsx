import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  CALENDAR_VIEWS, WEEKDAYS, SLOT_MINUTES,
  calendarDateLabel, calendarDropMinutes, calendarEventColor, calendarMonthCells,
  calendarPeriodDates, calendarRangeLabel, calendarSlotTime, calendarYearMonths,
  groupCalendarRecords, isCalendarSlotAvailable, layoutCalendarDay, shiftCalendarPeriod,
} from '../utils/interviewCalendar'
import { formatInterviewTime, getInterviewToday } from '../utils/interviewDateTime'
import { findInterviewApplication, interviewApplicationLabel } from '../utils/interviewRecords'
import { getInterviewConflictMessage } from '../utils/interviewValidation'

import { INTERVIEW_COLORS } from '../interviewConstants'
import '../styles/interview-calendar.css'
import '../styles/interview-colors.css'

const HOURS = Array.from({ length: 24 }, (_, hour) => hour * 60)
const SLOTS = Array.from({ length: 48 }, (_, index) => index * SLOT_MINUTES)
const SLOT_HEIGHT = 36

function CalendarEvent({ record, applications, onEdit, placement, onDragStart, onDragEnd }) {
  const application = findInterviewApplication(applications, record.applicationId)
  const applicationLabel = interviewApplicationLabel(application)
  const time = formatInterviewTime(record.interviewTime, record.timeFormat) ?? record.interviewTime
  const title = `${record.round} · ${applicationLabel} · ${record.interviewDate} ${time} · ${record.durationMinutes} min · ${record.status}`
  const style = placement ? {
    top: placement.start / SLOT_MINUTES * SLOT_HEIGHT,
    height: (placement.end - placement.start) / SLOT_MINUTES * SLOT_HEIGHT,
    left: `${placement.lane / placement.lanes * 100}%`,
    width: `${100 / placement.lanes}%`,
  } : undefined

  return (
    <button
      type="button"
      className={`interview-calendar-event${placement ? ' interview-calendar-timed-event' : ''}`}
      data-color={calendarEventColor(record)}
      data-status={record.status}
      aria-label={`Edit ${record.round}, ${applicationLabel}, ${record.interviewDate} ${time}`}
      title={title}
      style={style}
      draggable={Boolean(onDragStart)}
      onDragStart={onDragStart ? event => onDragStart(event, record) : undefined}
      onDragEnd={onDragEnd}
      onClick={() => onEdit(record)}
    >
      <strong>{record.round}</strong>
      <small>{time} · {applicationLabel}</small>
    </button>
  )
}

function TimeGrid({ dates, groups, allGroups, applications, onEdit, onAdd, now, canAdd, today, onReschedule, rescheduling }) {
  const scrollRef = useRef(null)
  const draggedId = useRef(null)
  const [dragging, setDragging] = useState(null)
  const [target, setTarget] = useState(null)
  const targetConflict = dragging && target?.minutes != null
    && !(dragging.interviewDate === target.date && dragging.interviewTime === calendarSlotTime(target.minutes))
    && getInterviewConflictMessage(
      { ...dragging, interviewDate: target.date },
      target.minutes,
      allGroups.get(target.date) ?? [],
      dragging.id,
    )
  const firstDate = dates[0]
  const lastDate = dates[dates.length - 1]
  // Initially show daytime, but keep all 24 hours scrollable. Navigate without
  // moving the scroll position every time a filter or record changes.
  useLayoutEffect(() => {
    scrollRef.current.scrollTop = 7 * 2 * SLOT_HEIGHT
  }, [firstDate, lastDate])

  function startDrag(event, record) {
    if (rescheduling || !onReschedule || !event.dataTransfer) {
      event.preventDefault()
      return
    }
    draggedId.current = record.id
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(record.id))
    setDragging(record)
  }

  function endDrag() {
    draggedId.current = null
    setDragging(null)
    setTarget(null)
  }

  function getSlot(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    return calendarDropMinutes(event.clientY - rect.top, rect.height)
  }

  function dragOver(event, date) {
    if (draggedId.current === null || rescheduling) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const minutes = getSlot(event)
    setTarget(previous => previous?.date === date && previous.minutes === minutes
      ? previous
      : { date, minutes })
  }

  function drop(event, date) {
    if (draggedId.current === null || rescheduling) return
    event.preventDefault()
    const id = draggedId.current
    const minutes = getSlot(event)
    endDrag()
    if (minutes !== null) onReschedule(id, date, calendarSlotTime(minutes))
  }

  return (
    <div className="interview-calendar-scroll" ref={scrollRef} tabIndex={0} aria-label="Calendar time grid">
      <div className="interview-calendar-time-grid" style={{ '--calendar-days': dates.length, '--calendar-slot-height': `${SLOT_HEIGHT}px` }}>
        <div className="interview-calendar-day-head interview-calendar-timezone">GMT+7</div>
        {dates.map(date => (
          <div key={date} className="interview-calendar-day-head" data-today={date === today}>
            <strong>{calendarDateLabel(date, { weekday: 'short' })}</strong>
            <span>{calendarDateLabel(date, { day: 'numeric', month: 'short' })}</span>
          </div>
        ))}
        <div className="interview-calendar-hour-axis" aria-hidden="true">
          {HOURS.map(minutes => <div key={minutes}>{calendarSlotTime(minutes)}</div>)}
        </div>
        {dates.map(date => (
          <div className="interview-calendar-day-column" key={date} aria-label={date}>
            {SLOTS.map(minutes => {
              const time = calendarSlotTime(minutes)
              const available = canAdd && isCalendarSlotAvailable(date, minutes, allGroups.get(date) ?? [], now)
              return (
                <button
                  key={minutes} type="button"
                  className="interview-calendar-slot"
                  disabled={!available}
                  aria-label={`Add interview on ${date} at ${time}`}
                  title={available ? `Add interview · ${date} ${time}` : 'Unavailable'}
                  onClick={() => onAdd({ interviewDate: date, interviewTime: time })}
                />
              )
            })}
            {layoutCalendarDay(groups.get(date) ?? []).map(event => (
              <CalendarEvent key={event.record.id} record={event.record} applications={applications} onEdit={onEdit} placement={event}
                onDragStart={onReschedule && !rescheduling ? startDrag : undefined}
                onDragEnd={endDrag} />
            ))}
            {dragging && (
              <div
                className="interview-calendar-drop-layer"
                data-date={date}
                aria-hidden="true"
                onDragOver={event => dragOver(event, date)}
                onDragLeave={() => setTarget(null)}
                onDrop={event => drop(event, date)}
              >
                {target?.date === date && target.minutes !== null && (
                  <div
                    className="interview-calendar-drop-preview"
                    data-conflict={Boolean(targetConflict)}
                    style={{
                      top: target.minutes / SLOT_MINUTES * SLOT_HEIGHT,
                      height: Math.min(Number(dragging.durationMinutes), 24 * 60 - target.minutes) / SLOT_MINUTES * SLOT_HEIGHT,
                    }}
                  >
                    {calendarSlotTime(target.minutes)}{targetConflict ? ' · Conflict' : ''}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function MonthGrid({ anchor, today, groups, applications, onEdit, onDay }) {
  return (
    <div className="interview-calendar-scroll" tabIndex={0} aria-label="Monthly calendar grid">
      <div className="interview-calendar-month-grid">
        {WEEKDAYS.map(day => <div className="interview-calendar-weekday" key={day}>{day}</div>)}
        {calendarMonthCells(anchor).map((date, index) => date === null ? (
          <div key={`blank-${index}`} className="interview-calendar-month-cell interview-calendar-blank" />
        ) : (
          <div key={date} className="interview-calendar-month-cell">
            <button type="button" className="interview-calendar-date"
              aria-label={`Open day ${date}`} aria-current={date === today ? 'date' : undefined}
              onClick={() => onDay(date)}>
              {Number(date.slice(8, 10))}
            </button>
            <div className="interview-calendar-month-events">
              {(groups.get(date) ?? []).map(record => (
                <CalendarEvent key={record.id} record={record} applications={applications} onEdit={onEdit} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function YearGrid({ anchor, today, groups, onDay }) {
  return (
    <div className="interview-calendar-year-grid">
      {calendarYearMonths(anchor).map(month => (
        <section key={month} className="interview-calendar-mini-month" aria-label={calendarDateLabel(month, { month: 'long' })}>
          <h3>{calendarDateLabel(month, { month: 'long' })}</h3>
          <div className="interview-calendar-mini-days">
            {WEEKDAYS.map(day => <span key={day} className="interview-calendar-weekday">{day.slice(0, 1)}</span>)}
            {calendarMonthCells(month).map((date, index) => {
              if (!date) return <span key={`blank-${index}`} />
              const records = groups.get(date) ?? []
              const colors = [...new Set(records.map(calendarEventColor))]
              const colorDescription = colors.length
                ? `Calendar colors: ${colors.map(color => INTERVIEW_COLORS.find(option => option.value === color)?.label).join(', ')}`
                : undefined
              return (
                <button
                  type="button" className="interview-calendar-mini-date" key={date}
                  data-has-events={records.length > 0}
                  aria-current={date === today ? 'date' : undefined}
                  aria-label={`Open day ${date}, ${records.length} ${records.length === 1 ? 'interview' : 'interviews'}`}
                  aria-description={colorDescription}
                  title={`${date}: ${records.length} interviews${colorDescription ? ` · ${colorDescription}` : ''}`}
                  onClick={() => onDay(date)}
                >
                  <span>{Number(date.slice(8, 10))}</span>
                  {records.length > 0 && (
                    <>
                      <span className="interview-calendar-year-count" aria-hidden="true">{records.length}</span>
                      <span className="interview-calendar-year-colors" aria-hidden="true">
                        {colors.map(color => <span key={color} className="interview-calendar-year-dot" data-color={color} />)}
                      </span>
                    </>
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

export default function InterviewCalendar({ records, allRecords, applications, now, canAdd, onEdit, onAdd, onReschedule, rescheduling = false, rescheduleError = '', initialDate = null }) {
  const today = getInterviewToday(now)
  const [view, setView] = useState(initialDate ? 'day' : 'week')
  const [anchor, setAnchor] = useState(initialDate ?? today)
  const errorRef = useRef(null)

  useEffect(() => {
    if (rescheduleError) errorRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [rescheduleError])
  const groups = groupCalendarRecords(records)
  const allGroups = groupCalendarRecords(allRecords)

  function navigate(amount) {
    setAnchor(current => shiftCalendarPeriod(current, view, amount))
  }

  function openDay(date) {
    setAnchor(date)
    setView('day')
  }

  return (
    <section className="card interview-calendar" aria-labelledby="interview-calendar-title">
      <div className="interview-calendar-toolbar">
        <div>
          <h2 id="interview-calendar-title">Calendar</h2>
          <p className="subtitle" aria-live="polite" data-testid="calendar-period">{calendarRangeLabel(anchor, view)}</p>
        </div>
        <div className="interview-calendar-controls">
          <button type="button" className="btn btn-secondary" aria-label="Previous" onClick={() => navigate(-1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setAnchor(today)}>Today</button>
          <button type="button" className="btn btn-secondary" aria-label="Next" onClick={() => navigate(1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <select className="interview-calendar-view" aria-label="Calendar view" value={view} onChange={event => setView(event.target.value)}>
            {CALENDAR_VIEWS.map(option => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
          </select>
        </div>
      </div>
      {rescheduling && <p className="interview-calendar-feedback subtitle" role="status">Rescheduling interview...</p>}
      {rescheduleError && (
        <p className="interview-calendar-feedback banner-error" role="alert" ref={errorRef}>
          {rescheduleError} Your interview was not moved.
        </p>
      )}
      {view === 'day' || view === 'week' ? (
        <TimeGrid dates={calendarPeriodDates(anchor, view)} groups={groups} allGroups={allGroups}
          applications={applications} now={now} canAdd={canAdd} today={today} onEdit={onEdit} onAdd={onAdd}
          onReschedule={onReschedule} rescheduling={rescheduling} />
      ) : view === 'month' ? (
        <MonthGrid anchor={anchor} today={today} groups={groups} applications={applications} onEdit={onEdit} onDay={openDay} />
      ) : (
        <YearGrid anchor={anchor} today={today} groups={groups} onDay={openDay} />
      )}
      <footer className="interview-calendar-legend">
        <span>Colors match your interview preferences.</span>
        {view !== 'year' && <span>Click an event to edit its details.</span>}
        {(view === 'day' || view === 'week') && <span>{onReschedule ? 'Drag an event to a time slot to reschedule. Scroll to view all 24 hours.' : 'Scroll to view all 24 hours.'}</span>}
        {view === 'year' && <span>Choose a date to open Day view.</span>}
        {view !== 'day' && view !== 'week' && <span>GMT+7</span>}
      </footer>
    </section>
  )
}
