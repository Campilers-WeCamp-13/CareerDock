import { sortFollowUpRecords } from './followUpRecords'

export const CALENDAR_VIEWS = ['day', 'week', 'month', 'year']
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// UTC is used only for arithmetic on calendar dates. Input and output are
// GMT+7 wall-calendar date strings; follow-ups carry no time of day.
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
  if (view === 'day') {
    return calendarDateLabel(anchor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  }
  const [start, , , , , , end] = calendarPeriodDates(anchor, 'week')
  const options = { day: 'numeric', month: 'short', year: 'numeric' }
  return `${calendarDateLabel(start, options)} – ${calendarDateLabel(end, options)}`
}

// The inclusive date range the current view covers, for the summary cards and
// for the `from`/`to` parameters of /api/follow-ups/summary.
export function calendarPeriodRange(anchor, view) {
  if (view === 'day') return { from: anchor, to: anchor }
  if (view === 'week') {
    const dates = calendarPeriodDates(anchor, 'week')
    return { from: dates[0], to: dates[dates.length - 1] }
  }
  if (view === 'month') {
    const from = anchor.slice(0, 7) + '-01'
    return { from, to: addCalendarDays(shiftCalendarPeriod(from, 'month', 1), -1) }
  }
  const from = anchor.slice(0, 4) + '-01-01'
  return { from, to: anchor.slice(0, 4) + '-12-31' }
}

// null cells are leading/trailing blanks; no adjacent-month tasks are shown.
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
  return Array.from({ length: 12 }, (_, index) =>
    `${anchor.slice(0, 4)}-${String(index + 1).padStart(2, '0')}-01`)
}

export function groupCalendarFollowUps(records) {
  const groups = new Map()
  for (const record of sortFollowUpRecords(records)) {
    const day = groups.get(record.dueDate) ?? []
    day.push(record)
    groups.set(record.dueDate, day)
  }
  return groups
}
