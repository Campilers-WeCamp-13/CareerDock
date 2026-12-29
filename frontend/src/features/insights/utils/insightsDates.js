import { INSIGHT_OFFSET_MINUTES } from '../insightsConstants'

// Plain YYYY-MM-DD dates, read on the fixed GMT+7 calendar the PRD specifies.
// Date arithmetic runs in UTC so the machine's own timezone never shifts a
// bucket or a cohort boundary.

export function isInsightDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
}

export function insightsToday(now = Date.now()) {
  return new Date(now + INSIGHT_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10)
}

const asUtc = date => Date.parse(`${date}T00:00:00Z`)

export const shiftInsightDate = (date, days) =>
  new Date(asUtc(date) + days * 86_400_000).toISOString().slice(0, 10)

export const insightDaysBetween = (from, to) => Math.round((asUtc(to) - asUtc(from)) / 86_400_000)

// The first day of the range, or null for "all time", which has no start.
export function insightRangeStart(range, today) {
  if (range === 'all') return null
  const days = Number(range)
  // "30 = today and the 29 days before", so the span includes today.
  return Number.isInteger(days) && days > 0 ? shiftInsightDate(today, -(days - 1)) : null
}

export function isInsightDateInRange(date, from, to) {
  if (!isInsightDate(date)) return false
  if (from !== null && date < from) return false
  return date <= to
}
