import { MOMENTUM_GROUPINGS } from '../insightsConstants'
import { isInsightDate, shiftInsightDate } from './insightsDates'

// The API returns one entry per day that has applications. Grouping and paging
// are the frontend's job (see the endpoint description), so this turns that
// list into buckets and then into one window of them.

const groupingOf = value =>
  MOMENTUM_GROUPINGS.find(option => option.value === value) ?? MOMENTUM_GROUPINGS[0]

// The bucket a date falls in, as the date that starts the bucket. A week starts
// on Monday, matching the week the workspace shows elsewhere.
export function momentumBucketStart(date, grouping) {
  if (grouping === 'day') return date
  if (grouping === 'month') return `${date.slice(0, 7)}-01`
  if (grouping === 'year') return `${date.slice(0, 4)}-01-01`

  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  // getUTCDay puts Sunday at 0; Monday is the start of the week here.
  return shiftInsightDate(date, -((weekday + 6) % 7))
}

// The period that follows `start`, as the date that starts it.
export function momentumBucketNext(start, grouping) {
  if (grouping === 'day') return shiftInsightDate(start, 1)
  if (grouping === 'week') return shiftInsightDate(start, 7)

  const [year, month] = start.split('-').map(Number)
  if (grouping === 'year') return `${year + 1}-01-01`
  return month === 12
    ? `${year + 1}-01-01`
    : `${year}-${String(month + 1).padStart(2, '0')}-01`
}

// Every period from the first recorded application to the last, oldest first,
// with no gaps (AC-INS-08). A week nobody applied in is a real zero - it is the
// shape of the search, and leaving it out would draw a flat line over a pause
// and make a gap look like steady activity.
export function groupMomentum(entries, grouping, today = null) {
  const totals = new Map()
  for (const entry of entries ?? []) {
    if (!entry || !isInsightDate(entry.date) || !Number.isFinite(entry.count)) continue
    const start = momentumBucketStart(entry.date, grouping)
    totals.set(start, (totals.get(start) ?? 0) + entry.count)
  }
  if (totals.size === 0) return []

  const starts = [...totals.keys()].sort((a, b) => a.localeCompare(b))

  // The series runs to the period the reader is in, not to the last thing they
  // applied for (AC-INS-08). A fortnight with no applications is the fact the
  // chart is there to show, and stopping at the final entry hides exactly
  // that: the line would end on a high note and say nothing about the silence
  // since. An out-of-range `today` is ignored rather than trusted.
  const current = isInsightDate(today) ? momentumBucketStart(today, grouping) : null
  const latest = starts[starts.length - 1]
  const last = current && current > latest ? current : latest
  const buckets = []
  for (let start = starts[0]; start <= last; start = momentumBucketNext(start, grouping)) {
    buckets.push({ start, count: totals.get(start) ?? 0 })
  }
  return buckets
}

// One window of buckets. `offset` counts windows back from the most recent one,
// so 0 is the latest and 1 the window before it.
export function momentumWindow(entries, grouping, offset = 0, today = null) {
  const buckets = groupMomentum(entries, grouping, today)
  const { size } = groupingOf(grouping)
  const windows = Math.max(1, Math.ceil(buckets.length / size))
  const page = Math.min(Math.max(offset, 0), windows - 1)
  const end = buckets.length - page * size
  const items = buckets.slice(Math.max(0, end - size), Math.max(0, end))

  return {
    items,
    size,
    offset: page,
    windows,
    total: items.reduce((sum, bucket) => sum + bucket.count, 0),
    peak: items.reduce((most, bucket) => Math.max(most, bucket.count), 0),
    hasOlder: page < windows - 1,
    hasNewer: page > 0,
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Short enough to sit under a column; the tooltip carries the full date.
export function momentumBucketLabel(start, grouping) {
  const [year, month, day] = start.split('-')
  if (grouping === 'year') return year
  if (grouping === 'month') return `${MONTHS[Number(month) - 1]} ${year.slice(2)}`
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`
}

export function momentumBucketTitle(start, grouping) {
  const [year, month] = start.split('-')
  if (grouping === 'year') return year
  if (grouping === 'month') return `${MONTHS[Number(month) - 1]} ${year}`
  if (grouping === 'week') return `Week of ${momentumBucketLabel(start, 'day')} ${year}`
  return `${momentumBucketLabel(start, 'day')} ${year}`
}

// The last seven days against the seven before them, which is the comparison
// the Sprint 3 prototype puts in words under the chart. It reads the same
// momentum list the chart does, and it never moves with the grouping or the
// page: "the last 7 days" means the same week whatever the chart is showing.
export function momentumPace(entries, today) {
  if (!isInsightDate(today)) return { recent: 0, prior: 0, change: 0 }
  const recentFrom = shiftInsightDate(today, -6)
  const priorFrom = shiftInsightDate(today, -13)

  let recent = 0
  let prior = 0
  for (const entry of entries ?? []) {
    if (!entry || !isInsightDate(entry.date) || !Number.isFinite(entry.count)) continue
    if (entry.date > today) continue
    if (entry.date >= recentFrom) recent += entry.count
    else if (entry.date >= priorFrom) prior += entry.count
  }

  return { recent, prior, change: recent - prior }
}
