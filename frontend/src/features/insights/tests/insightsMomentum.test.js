import { describe, expect, it } from 'vitest'
import {
  groupMomentum, momentumBucketLabel, momentumBucketStart, momentumBucketTitle,
  momentumPace, momentumWindow,
} from '../utils/insightsMomentum'

const entry = (date, count = 1) => ({ date, count })

describe('bucketing a date', () => {
  it.each([
    ['day', '2026-12-23', '2026-12-23'],
    ['month', '2026-12-23', '2026-12-01'],
    ['year', '2026-12-23', '2026-01-01'],
    // 23 Dec 2026 is a Wednesday, so its week starts on Monday the 21st.
    ['week', '2026-12-23', '2026-12-21'],
    ['week', '2026-12-21', '2026-12-21'],
    // A Sunday belongs to the week that began the Monday before it.
    ['week', '2026-12-27', '2026-12-21'],
    ['week', '2026-12-28', '2026-12-28'],
  ])('puts %s %s in the bucket starting %s', (grouping, date, expected) => {
    expect(momentumBucketStart(date, grouping)).toBe(expected)
  })

  it('crosses a month and a year boundary inside one week', () => {
    expect(momentumBucketStart('2027-01-01', 'week')).toBe('2026-12-28')
  })
})

describe('grouping', () => {
  it('adds up the days inside each bucket, oldest first', () => {
    const grouped = groupMomentum(
      [entry('2026-12-23', 2), entry('2026-12-21'), entry('2026-11-30', 4)],
      'month',
    )
    expect(grouped).toEqual([
      { start: '2026-11-01', count: 4 },
      { start: '2026-12-01', count: 3 },
    ])
  })

  // AC-INS-08: a period with nothing recorded is a zero, not a gap. Leaving it
  // out would draw a flat line across a pause and read as steady activity.
  it('fills a stretch with nothing recorded with zeros', () => {
    const grouped = groupMomentum([entry('2026-09-10'), entry('2026-12-10')], 'month')
    expect(grouped).toEqual([
      { start: '2026-09-01', count: 1 },
      { start: '2026-10-01', count: 0 },
      { start: '2026-11-01', count: 0 },
      { start: '2026-12-01', count: 1 },
    ])
  })

  it('steps a period correctly across a year boundary', () => {
    const grouped = groupMomentum([entry('2026-12-10'), entry('2027-02-10')], 'month')
    expect(grouped.map(bucket => bucket.start))
      .toEqual(['2026-12-01', '2027-01-01', '2027-02-01'])
  })

  it.each([
    ['day', ['2026-12-28', '2026-12-29', '2026-12-30']],
    ['week', ['2026-12-28', '2027-01-04']],
    ['year', ['2026-01-01', '2027-01-01']],
  ])('fills %s periods without a gap', (grouping, expected) => {
    const grouped = groupMomentum(
      [entry(grouping === 'year' ? '2026-03-10' : '2026-12-28'),
        entry(grouping === 'day' ? '2026-12-30' : grouping === 'week' ? '2027-01-05' : '2027-06-10')],
      grouping,
    )
    expect(grouped.map(bucket => bucket.start)).toEqual(expected)
  })

  it.each([null, undefined, [{}], [entry('nope')], [{ date: '2026-12-10', count: 'two' }]])(
    'ignores unusable input %s',
    entries => {
      expect(groupMomentum(entries, 'day')).toEqual([])
    },
  )
})

// AC-INS-08: the series runs to the period the reader is in. Ending at the
// last application would hide the silence since -- which is the fact the chart
// is there to show.
describe('running the series up to today', () => {
  it('fills the empty periods between the last application and now', () => {
    expect(groupMomentum([entry('2026-12-01', 3)], 'week', '2026-12-28'))
      .toEqual([
        { start: '2026-11-30', count: 3 },
        { start: '2026-12-07', count: 0 },
        { start: '2026-12-14', count: 0 },
        { start: '2026-12-21', count: 0 },
        { start: '2026-12-28', count: 0 },
      ])
  })

  it('does the same by month and by year', () => {
    expect(groupMomentum([entry('2026-10-10', 2)], 'month', '2026-12-28')
      .map(bucket => bucket.start)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01'])

    expect(groupMomentum([entry('2024-05-10', 2)], 'year', '2026-12-28')
      .map(bucket => bucket.start)).toEqual(['2024-01-01', '2025-01-01', '2026-01-01'])
  })

  it('stops at the last application when today is inside its period', () => {
    expect(groupMomentum([entry('2026-12-22', 3)], 'week', '2026-12-25'))
      .toEqual([{ start: '2026-12-21', count: 3 }])
  })

  // A date the frontend cannot read is not a reason to invent periods.
  it('ignores a today it cannot read, and one before the data', () => {
    const only = [{ start: '2026-12-21', count: 3 }]
    expect(groupMomentum([entry('2026-12-22', 3)], 'week', 'yesterday')).toEqual(only)
    expect(groupMomentum([entry('2026-12-22', 3)], 'week', null)).toEqual(only)
    expect(groupMomentum([entry('2026-12-22', 3)], 'week', '2026-01-01')).toEqual(only)
    expect(groupMomentum([entry('2026-12-22', 3)], 'week', '2026-02-30')).toEqual(only)
  })

  it('still has nothing to draw when there are no applications at all', () => {
    expect(groupMomentum([], 'week', '2026-12-28')).toEqual([])
  })
})

describe('the window', () => {
  // One application a day for 40 days, ending 2026-12-28.
  const forty = Array.from({ length: 40 }, (_, index) => {
    const day = new Date(Date.parse('2026-11-19T00:00:00Z') + index * 86_400_000)
    return entry(day.toISOString().slice(0, 10))
  })

  it('shows the most recent buckets first, newest last in the window', () => {
    const window = momentumWindow(forty, 'day')
    // AC-INS-07: a day window is 30 periods.
    expect(window.items).toHaveLength(30)
    expect(window.items.at(-1).start).toBe('2026-12-28')
    expect(window.items[0].start).toBe('2026-11-29')
    expect(window.offset).toBe(0)
    expect(window.hasNewer).toBe(false)
    expect(window.hasOlder).toBe(true)
  })

  it('steps back a whole window at a time', () => {
    const window = momentumWindow(forty, 'day', 1)
    expect(window.items.at(-1).start).toBe('2026-11-28')
    expect(window.items[0].start).toBe('2026-11-19')
    expect(window.hasNewer).toBe(true)
  })

  it('stops at the oldest window rather than running off the end', () => {
    const window = momentumWindow(forty, 'day', 99)
    expect(window.offset).toBe(window.windows - 1)
    expect(window.items[0].start).toBe('2026-11-19')
    expect(window.hasOlder).toBe(false)
  })

  it('reports the total and the peak of the window it shows', () => {
    const window = momentumWindow([entry('2026-12-20', 3), entry('2026-12-21', 5)], 'day')
    expect(window.total).toBe(8)
    expect(window.peak).toBe(5)
  })

  it('survives having nothing to show', () => {
    const window = momentumWindow([], 'month')
    expect(window.items).toEqual([])
    expect(window.windows).toBe(1)
    expect(window.peak).toBe(0)
    expect(window.hasOlder).toBe(false)
    expect(window.hasNewer).toBe(false)
  })
})

describe('bucket labels', () => {
  it.each([
    ['day', '2026-12-23', '23 Dec', '23 Dec 2026'],
    ['week', '2026-12-21', '21 Dec', 'Week of 21 Dec 2026'],
    ['month', '2026-12-01', 'Dec 26', 'Dec 2026'],
    ['year', '2026-01-01', '2026', '2026'],
  ])('labels a %s bucket', (grouping, start, short, full) => {
    expect(momentumBucketLabel(start, grouping)).toBe(short)
    expect(momentumBucketTitle(start, grouping)).toBe(full)
  })
})

describe('the last seven days against the seven before', () => {
  const entries = [
    { date: '2026-12-10', count: 2 }, // 18 days back: outside both weeks
    { date: '2026-12-16', count: 3 }, // prior week
    { date: '2026-12-21', count: 1 }, // prior week, its last day
    { date: '2026-12-22', count: 4 }, // recent week, its first day
    { date: '2026-12-28', count: 1 }, // today
  ]

  it('splits the two weeks at the day boundaries, today included', () => {
    expect(momentumPace(entries, '2026-12-28')).toEqual({ recent: 5, prior: 4, change: 1 })
  })

  it('leaves out anything recorded after today', () => {
    expect(momentumPace([{ date: '2026-12-31', count: 9 }], '2026-12-28'))
      .toEqual({ recent: 0, prior: 0, change: 0 })
  })

  it('reads a quieter week as a negative change', () => {
    expect(momentumPace(entries, '2026-12-28').change).toBe(1)
    expect(momentumPace([{ date: '2026-12-16', count: 5 }], '2026-12-28'))
      .toEqual({ recent: 0, prior: 5, change: -5 })
  })

  it('ignores a malformed entry and a malformed today', () => {
    expect(momentumPace([{ date: 'soon', count: 3 }, null], '2026-12-28').recent).toBe(0)
    expect(momentumPace(entries, 'today')).toEqual({ recent: 0, prior: 0, change: 0 })
  })
})
