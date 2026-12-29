import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DEFAULT_MOMENTUM_GROUPING, MOMENTUM_GROUPINGS } from '../insightsConstants'
import {
  momentumBucketLabel, momentumBucketTitle, momentumPace, momentumWindow,
} from '../utils/insightsMomentum'

// A line, because this is one quantity over evenly spaced periods and the
// reader follows its shape rather than comparing two columns (AC-INS-08).
// One series, so there is no legend: the heading says what is plotted. Every
// period is a real point, zeros included, so a pause in the search shows as a
// dip to the axis instead of a gap the line would smooth over.
//
// The plot is HTML positioned over an SVG line: the line stretches with the
// panel, the points do not, so a marker stays round at any width.
const PLOT_HEIGHT = 170

// Labels thin out rather than overlap; a 30-day window cannot carry 30 of them.
const MAX_LABELS = 8

export default function MomentumChart({ entries, today }) {
  const [grouping, setGrouping] = useState(DEFAULT_MOMENTUM_GROUPING)
  const [offset, setOffset] = useState(0)
  const [active, setActive] = useState(null)

  const window = momentumWindow(entries, grouping, offset, today)
  // The week-over-week line reads the whole list, not the window on screen: it
  // answers "am I keeping pace", which does not change because you paged back.
  const pace = today ? momentumPace(entries, today) : null
  const { items, peak } = window
  // A flat row of ones should not look like a full-height wall, so the axis
  // keeps a little headroom above the tallest point.
  const top = Math.max(peak + 1, 2)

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
  const labelEvery = Math.ceil(items.length / MAX_LABELS)

  // Percentages, so the plot keeps its shape at any panel width.
  const xOf = index => (items.length < 2 ? 50 : (index / (items.length - 1)) * 100)
  const yOf = count => (count / top) * 100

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

            <div className="insights-line-plot" style={{ height: PLOT_HEIGHT }}>
              <div className="insights-line-area">
                <svg
                  className="insights-line-svg"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  role="presentation"
                >
                  <line className="insights-axis" x1="0" y1="100" x2="100" y2="100" />
                  <polyline
                    className="insights-line-path"
                    vectorEffect="non-scaling-stroke"
                    points={items.map((bucket, index) =>
                      `${xOf(index)},${100 - yOf(bucket.count)}`).join(' ')}
                  />
                </svg>

                {activeBucket && (
                  <span
                    className="insights-crosshair"
                    style={{ left: `${xOf(items.indexOf(activeBucket))}%` }}
                    aria-hidden="true"
                  />
                )}

                {items.map((bucket, index) => (
                  <span
                    key={bucket.start}
                    className="insights-point"
                    data-active={bucket.start === active || undefined}
                    style={{ left: `${xOf(index)}%`, bottom: `${yOf(bucket.count)}%` }}
                    aria-hidden="true"
                  />
                ))}

                {/* The busiest period is labelled on the plot, so the one value
                  * worth reading off it needs no hover and no table. */}
                {peak > 0 && (
                  <span
                    className="insights-column-peak"
                    style={{
                      left: `${xOf(items.findIndex(bucket => bucket.count === peak))}%`,
                      bottom: `${yOf(peak)}%`,
                    }}
                  >
                    {peak}
                  </span>
                )}

                {/* The hit target is a whole slot of the plot, not the 8px dot. */}
                {items.map((bucket, index) => (
                  <span
                    key={bucket.start}
                    className="insights-point-hit"
                    style={{
                      left: `${xOf(index)}%`,
                      width: `${items.length < 2 ? 100 : 100 / (items.length - 1)}%`,
                    }}
                    tabIndex={0}
                    role="img"
                    aria-label={`${momentumBucketTitle(bucket.start, grouping)}: ${bucket.count} ${bucket.count === 1 ? 'application' : 'applications'}`}
                    onPointerEnter={() => setActive(bucket.start)}
                    onPointerLeave={() => setActive(current => (current === bucket.start ? null : current))}
                    onFocus={() => setActive(bucket.start)}
                    onBlur={() => setActive(current => (current === bucket.start ? null : current))}
                  />
                ))}
              </div>
            </div>

            <ol className="insights-line-labels">
              {items.map((bucket, index) => (
                <li key={bucket.start} style={{ left: `${xOf(index)}%` }}>
                  {(index % labelEvery === 0 || index === items.length - 1) && (
                    <span className="insights-column-label">
                      {momentumBucketLabel(bucket.start, grouping)}
                    </span>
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
