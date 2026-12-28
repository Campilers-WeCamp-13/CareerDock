// A labelled horizontal bar per row. Every value is printed beside its bar, so
// nothing is reachable only by hovering and the rows read as a table would.
// Colour is identity here (a stage, a state), never rank: the fill comes from
// the row's own key, so filtering the list cannot repaint the survivors.
export default function InsightsBarList({ items, scale, empty = 'Nothing recorded yet.', unit }) {
  if (items.length === 0) return <p className="subtitle insights-empty">{empty}</p>

  // Bars are read against the largest row, not against the total: a stage with
  // two of three applications should look like two thirds, not like a sliver.
  const peak = scale ?? items.reduce((most, item) => Math.max(most, item.count), 0)

  return (
    <ul className="insights-bars">
      {items.map(item => (
        <li key={item.key ?? item.label} className="insights-bar-row">
          <span className="insights-bar-label" title={item.label}>{item.label}</span>
          <span className="insights-bar-track">
            <span
              className="insights-bar-fill"
              data-series={item.series}
              style={{ width: peak > 0 ? `${Math.max((item.count / peak) * 100, item.count > 0 ? 2 : 0)}%` : 0 }}
              aria-hidden="true"
            />
          </span>
          <span className="insights-bar-value">
            {item.count}
            {unit && <span className="insights-bar-unit"> {unit}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}
