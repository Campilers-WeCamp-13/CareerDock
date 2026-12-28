import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { MOMENTUM_GROUPINGS } from '../insightsConstants'
import {
  momentumBucketLabel, momentumBucketTitle, momentumPace, momentumWindow,
} from '../utils/insightsMomentum'

// Columns, because this is change over time and the reader compares one period
// with the next. One series, so there is no legend: the heading says what is
// plotted. The peak is labelled directly and every value is in the table view,
// so the tooltip only ever saves a click.
const VIEW_HEIGHT = 160
const COLUMN_MAX = 24

export default function MomentumChart({ entries, today }) {
  const [grouping, setGrouping] = useState('month')
  const [offset, setOffset] = useState(0)
  const [active, setActive] = useState(null)

  const window = momentumWindow(entries, grouping, offset)
  // The week-over-week line reads the whole list, not the window on screen: it
  // answers "am I keeping pace", which does not change because you paged back.
  const pace = today ? momentumPace(entries, today) : null
  const { items, peak } = window
  // A flat row of ones should not look like a full-height wall, so the axis
  // keeps a little headroom above the tallest column.
  const top = Math.max(peak + (peak > 0 ? 1 : 1), 2)

  function changeGrouping(next) {
    setGrouping(next)
    setOffset(0)
    setActive(null)
  }

  function step(by) {
    setOffset(current => Math.max(0, Math.min(current + by, window.windows - 1)))
    setActive(null)
  }

  const activeBucket = items.find(item => item.start === active)

  return (
    <section className="insights-panel insights-momentum" aria-labelledby="insights-momentum-title">
      <header className="insights-card-head">
        <div>
          <h2 id="insights-momentum-title">Application momentum</h2>
          <p className="subtitle">
            All applications &middot; independent of the range above
          </p>
        </div>
        <div className="insights-momentum-controls">
          {/* Same control format as the range picker in the page head. */}
          <div className="insights-controls">
            <label htmlFor="insights-grouping">Group by</label>
            <select
              id="insights-grouping"
              value={grouping}
              onChange={event => changeGrouping(event.target.value)}
            >
              {MOMENTUM_GROUPINGS.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="insights-momentum-steps">
            <button
              type="button"
              className="icon-btn"
              disabled={!window.hasOlder}
              aria-label="Show the period before"
              onClick={() => step(1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={!window.hasNewer}
              aria-label="Show the period after"
              onClick={() => step(-1)}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {items.length === 0 ? (
        <p className="subtitle insights-empty">No applications recorded yet.</p>
      ) : (
        <>
          <p className="insights-momentum-total">
            {window.total} {window.total === 1 ? 'application' : 'applications'} in this period
          </p>

          <div className="insights-plot">
            {activeBucket && (
              <p className="insights-tooltip" role="status">
                <strong>{activeBucket.count}</strong>{' '}
                {activeBucket.count === 1 ? 'application' : 'applications'}
                <span className="insights-tooltip-label">
                  {momentumBucketTitle(activeBucket.start, grouping)}
                </span>
              </p>
            )}
            <svg
              className="insights-columns"
              viewBox={`0 0 ${items.length * 48} ${VIEW_HEIGHT}`}
              preserveAspectRatio="none"
              role="presentation"
              style={{ height: VIEW_HEIGHT }}
            >
              <line
                className="insights-axis"
                x1="0"
                y1={VIEW_HEIGHT - 0.5}
                x2={items.length * 48}
                y2={VIEW_HEIGHT - 0.5}
              />
              {items.map((bucket, index) => {
                const height = Math.round((bucket.count / top) * (VIEW_HEIGHT - 8))
                const slot = index * 48
                return (
                  <g
                    key={bucket.start}
                    className="insights-column"
                    data-active={bucket.start === active || undefined}
                    tabIndex={0}
                    role="img"
                    aria-label={`${momentumBucketTitle(bucket.start, grouping)}: ${bucket.count} ${bucket.count === 1 ? 'application' : 'applications'}`}
                    onPointerEnter={() => setActive(bucket.start)}
                    onPointerLeave={() => setActive(current => (current === bucket.start ? null : current))}
                    onFocus={() => setActive(bucket.start)}
                    onBlur={() => setActive(current => (current === bucket.start ? null : current))}
                  >
                    {/* The hit target is the whole slot, not the painted column. */}
                    <rect className="insights-column-hit" x={slot} y="0" width="48" height={VIEW_HEIGHT} />
                    <rect
                      className="insights-column-fill"
                      x={slot + (48 - COLUMN_MAX) / 2}
                      y={VIEW_HEIGHT - height}
                      width={COLUMN_MAX}
                      height={Math.max(height, bucket.count > 0 ? 2 : 0)}
                      rx="4"
                    />
                  </g>
                )
              })}
            </svg>
            <ol className="insights-column-labels">
              {items.map(bucket => (
                <li key={bucket.start}>
                  <span className="insights-column-label">
                    {momentumBucketLabel(bucket.start, grouping)}
                  </span>
                  {bucket.count === peak && peak > 0 && (
                    <span className="insights-column-peak">{bucket.count}</span>
                  )}
                </li>
              ))}
            </ol>
          </div>

          {pace && (
            <p className="insights-readout">
              <b>
                {pace.recent} {pace.recent === 1 ? 'application' : 'applications'} in the
                last 7 days.
              </b>{' '}
              {pace.change === 0
                ? 'Unchanged from the preceding 7 days.'
                : `${Math.abs(pace.change)} ${pace.change > 0 ? 'more' : 'fewer'} than the preceding 7 days (${pace.prior}).`}
            </p>
          )}

          <details className="insights-data-table">
            <summary>Table view</summary>
            <table>
              <caption>Applications per period</caption>
              <thead>
                <tr><th scope="col">Period</th><th scope="col">Applications</th></tr>
              </thead>
              <tbody>
                {items.map(bucket => (
                  <tr key={bucket.start}>
                    <th scope="row">{momentumBucketTitle(bucket.start, grouping)}</th>
                    <td>{bucket.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  )
}
