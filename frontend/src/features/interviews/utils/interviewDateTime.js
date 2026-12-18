import {
  DEFAULT_TIME_FORMAT,
  INTERVIEW_OFFSET_MINUTES,
} from '../interviewConstants'

export function isValidInterviewDate(value) {
  if (typeof value !== 'string') return false

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false

  const [, yearText, monthText, dayText] = match
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)

  if (year < 1 || month < 1 || month > 12) return false

  const leapYear =
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysPerMonth = [
    31, leapYear ? 29 : 28, 31, 30, 31, 30,
    31, 31, 30, 31, 30, 31,
  ]

  return day >= 1 && day <= daysPerMonth[month - 1]
}

// Normalize valid form input to HH:mm, regardless of the selected display format.
export function parseInterviewTime(value, format = DEFAULT_TIME_FORMAT) {
  if (typeof value !== 'string') return null

  const time = value.trim()

  if (format === '24h') {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : null
  }

  if (format !== '12h') return null

  const match = /^(0?[1-9]|1[0-2]):([0-5]\d)\s+(AM|PM)$/i.exec(time)
  if (!match) return null

  const [, hour, minute, period] = match
  const hour24 = Number(hour) % 12 + (period.toUpperCase() === 'PM' ? 12 : 0)

  return `${String(hour24).padStart(2, '0')}:${minute}`
}

// Reformat a canonical 24-hour value for display without changing its meaning.
export function formatInterviewTime(value, format = DEFAULT_TIME_FORMAT) {
  const time = parseInterviewTime(value, '24h')
  if (time === null) return null

  if (format === '24h') return time
  if (format !== '12h') return null

  const [hour, minute] = time.split(':')
  const hour24 = Number(hour)

  return `${hour24 % 12 || 12}:${minute} ${hour24 < 12 ? 'AM' : 'PM'}`
}

// Minutes since local midnight, used later for same-day interval validation.
export function interviewTimeToMinutes(value, format = DEFAULT_TIME_FORMAT) {
  const time = parseInterviewTime(value, format)
  if (time === null) return null

  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

// Convert an explicit GMT+7 wall-clock date/time into an absolute instant.
export function toInterviewTimestamp(date, time, format = DEFAULT_TIME_FORMAT) {
  if (!isValidInterviewDate(date)) return null

  const canonicalTime = parseInterviewTime(time, format)
  if (canonicalTime === null) return null

  const timestamp = Date.parse(`${date}T${canonicalTime}:00+07:00`)
  return Number.isFinite(timestamp) ? timestamp : null
}

// Shift an absolute instant to GMT+7, then read UTC fields from the shifted value.
export function getInterviewDateTime(timestamp = Date.now()) {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return null

  const shifted = new Date(timestamp + INTERVIEW_OFFSET_MINUTES * 60_000)
  if (!Number.isFinite(shifted.getTime())) return null

  const iso = shifted.toISOString()
  const date = iso.slice(0, 10)
  if (!isValidInterviewDate(date)) return null

  return { date, time: iso.slice(11, 16) }
}

export function getInterviewToday(timestamp = Date.now()) {
  return getInterviewDateTime(timestamp)?.date ?? null
}
