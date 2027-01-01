// A vertical column per row: the shape the team asked for, and the one that
// reads as "how many" at a glance when the categories are few and named.
//
// Every value is printed above its column, so nothing is reachable only by
// hovering and the chart reads as a table would. Colour is identity here (a
// stage, a state), never rank: the fill comes from the row's own key, so
// filtering the list cannot repaint the survivors.
//
// With onSelect a column becomes a button that opens the matching list
// (AC-INS-13). The column keeps its shape either way: the button is the column.
export default function InsightsColumnChart({
  items,
  scale,
  empty = 'Nothing recorded yet.',
  unit,
  onSelect,
  selectLabel = label => `Show ${label}`,
}) {
  if (items.length === 0) return <p className="subtitle insights-empty">{empty}</p>

  // Columns are read against the tallest, not against the total: a stage with
  // two of three applications should look like two thirds, not like a sliver.
  const peak = scale ?? items.reduce((most, item) => Math.max(most, item.count), 0)

  return (
    <ul className="insights-vbars" data-count={items.length}>
      {items.map(item => {
        // A recorded count always draws something: a column of zero height and
        // a column of one would otherwise look alike.
        const height = peak > 0
          ? Math.max((item.count / peak) * 100, item.count > 0 ? 3 : 0)
          : 0

        const body = (
          <>
            <span className="insights-vbar-value">
              {item.count}
              {unit && <span className="insights-vbar-unit"> {unit}</span>}
            </span>
            <span className="insights-vbar-track">
              <span
                className="insights-vbar-fill"
                data-series={item.series}
                style={{ height: `${height}%` }}
                aria-hidden="true"
              />
            </span>
            <span className="insights-vbar-name" title={item.label}>{item.label}</span>
          </>
        )

        return (
          <li key={item.key ?? item.label}>
            {onSelect ? (
              <button
                type="button"
                className="insights-vbar insights-vbar-button"
                aria-label={selectLabel(item.label, item)}
                onClick={() => onSelect(item)}
              >
                {body}
              </button>
            ) : (
              <div className="insights-vbar">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
