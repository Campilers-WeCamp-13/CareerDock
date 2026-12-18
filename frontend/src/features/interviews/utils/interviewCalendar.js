import { DEFAULT_INTERVIEW_COLOR, INTERVIEW_COLORS } from '../interviewConstants'
import { interviewTimeToMinutes, toInterviewTimestamp } from './interviewDateTime'
import { sortInterviewRecords } from './interviewRecords'

export const CALENDAR_VIEWS = ['day', 'week', 'month', 'year']
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const SLOT_MINUTES = 30
const DAY_MINUTES = 24 * 60

// UTC is used only for arithmetic on calendar dates (not for interview times).
// The input and output are GMT+7 wall-calendar date strings.
const dateObject = date => new Date(`${date}T00:00:00Z`)
const dateKey = date => date.toISOString().slice(0, 10)

export function addCalendarDays(date, amount) {
  const value = dateObject(date)
  value.setUTCDate(value.getUTCDate() + amount)
  return dateKey(value)
}

export function calendarWeekStart(date) {
  return addCalendarDays(date, -((dateObject(date).getUTCDay() + 6) % 7))
}

export function calendarPeriodDates(anchor, view) {
  if (view === 'day') return [anchor]
  if (view === 'week') {
    const start = calendarWeekStart(anchor)
    return Array.from({ length: 7 }, (_, index) => addCalendarDays(start, index))
  }
  return []
}

export function shiftCalendarPeriod(anchor, view, amount) {
  if (view === 'day' || view === 'week') {
    return addCalendarDays(anchor, amount * (view === 'week' ? 7 : 1))
  }
  const date = dateObject(anchor)
  date.setUTCDate(1)
  if (view === 'month') date.setUTCMonth(date.getUTCMonth() + amount)
  else if (view === 'year') {
    date.setUTCMonth(0)
    date.setUTCFullYear(date.getUTCFullYear() + amount)
  }
  return dateKey(date)
}

export function calendarDateLabel(date, options) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(dateObject(date))
}

export function calendarRangeLabel(anchor, view) {
  if (view === 'year') return anchor.slice(0, 4)
  if (view === 'month') return calendarDateLabel(anchor, { month: 'long', year: 'numeric' })
  if (view === 'day') return calendarDateLabel(anchor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const [start, , , , , , end] = calendarPeriodDates(anchor, 'week')
  const options = { day: 'numeric', month: 'short', year: 'numeric' }
  return `${calendarDateLabel(start, options)} – ${calendarDateLabel(end, options)}`
}

// null cells are leading/trailing blanks; no adjacent-month events are shown.
export function calendarMonthCells(anchor) {
  const start = anchor.slice(0, 7) + '-01'
  const next = shiftCalendarPeriod(start, 'month', 1)
  const count = Number(addCalendarDays(next, -1).slice(8, 10))
  const leading = (dateObject(start).getUTCDay() + 6) % 7
  const days = Array.from({ length: count }, (_, index) => addCalendarDays(start, index))
  const trailing = (7 - (leading + count) % 7) % 7
  return [...Array(leading).fill(null), ...days, ...Array(trailing).fill(null)]
}

export function calendarYearMonths(anchor) {
  return Array.from({ length: 12 }, (_, index) => `${anchor.slice(0, 4)}-${String(index + 1).padStart(2, '0')}-01`)
}

export function calendarSlotTime(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function calendarEventColor(record) {
  return INTERVIEW_COLORS.some(option => option.value === record.color)
    ? record.color
    : DEFAULT_INTERVIEW_COLOR
}

export function groupCalendarRecords(records) {
  const groups = new Map()
  for (const record of sortInterviewRecords(records)) {
    const day = groups.get(record.interviewDate) ?? []
    day.push(record)
    groups.set(record.interviewDate, day)
  }
  return groups
}

function eventInterval(record) {
  const start = interviewTimeToMinutes(record.interviewTime, '24h')
  const duration = Number(record.durationMinutes)
  if (start === null || !Number.isFinite(duration) || duration <= 0) return null
  return { record, start, end: Math.min(start + duration, DAY_MINUTES) }
}

// Partition overlapping intervals into side-by-side lanes. Half-open intervals
// allow adjacent events to share a lane; each connected group uses its own width.
export function layoutCalendarDay(records) {
  const intervals = records.map(eventInterval).filter(Boolean)
    .sort((a, b) => a.start - b.start || a.end - b.end)
  const result = []
  let group = []
  let laneEnds = []
  let groupEnd = -1

  function flushGroup() {
    group.forEach(event => result.push({ ...event, lanes: laneEnds.length }))
    group = []
    laneEnds = []
    groupEnd = -1
  }

  for (const event of intervals) {
    if (event.start >= groupEnd) flushGroup()
    let lane = laneEnds.findIndex(end => end <= event.start)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = event.end
    groupEnd = Math.max(groupEnd, event.end)
    group.push({ ...event, lane })
  }

  flushGroup()
  return result
}

// Check the minimum supported duration against all records, not the visible
// filtered set. Final form validation checks the user's actual chosen duration.
export function isCalendarSlotAvailable(date, minutes, records, now) {
  if (minutes < 0 || minutes + SLOT_MINUTES >= DAY_MINUTES) return false
  const start = toInterviewTimestamp(date, calendarSlotTime(minutes))
  if (start === null || start < now) return false
  return !records.some(record => {
    if (record.status === 'CANCELLED' || record.interviewDate !== date) return false
    const interval = eventInterval(record)
    return interval && minutes < interval.end && interval.start < minutes + SLOT_MINUTES
  })
}


// Convert a drop pointer into a half-hour start slot. Bounds are based on
// the actual column height so scrolling/zoom do not change the selected time.
export function calendarDropMinutes(offset, height) {
  if (!Number.isFinite(offset) || !Number.isFinite(height) || height <= 0 || offset < 0 || offset >= height) return null
  const slotCount = DAY_MINUTES / SLOT_MINUTES
  return Math.floor(offset / height * slotCount) * SLOT_MINUTES
}
