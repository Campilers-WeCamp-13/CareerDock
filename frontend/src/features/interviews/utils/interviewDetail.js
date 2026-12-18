import { calendarDateLabel } from './interviewCalendar'
import { formatInterviewTime, isValidInterviewDate } from './interviewDateTime'

export function formatInterviewSchedule(record) {
  const date = isValidInterviewDate(record.interviewDate)
    ? calendarDateLabel(record.interviewDate, { day: '2-digit', month: 'short', year: 'numeric' })
    : '—'
  const time = formatInterviewTime(record.interviewTime, record.timeFormat) ?? '—'
  return `${date} · ${time}`
}

// Meeting information is also allowed to be plain text (venue/contact).
// Only complete HTTP(S) URLs are rendered as links, never arbitrary schemes.
export function isMeetingUrl(value) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value) || /\s/.test(value)) return false
  try {
    const url = new URL(value)
    return Boolean(url.hostname) && ['http:', 'https:'].includes(url.protocol)
  } catch {
    return false
  }
}
