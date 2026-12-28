import { SMALL_SAMPLE_LIMIT } from '../insightsConstants'

// The breakdown rows as a table, the form the Sprint 3 prototype uses for
// platforms and job titles. It shows the one measure the Insights schema
// defines for these lists - the number of applications - and nothing else.
export default function InsightsBreakdownTable({ caption, head, items, empty }) {
  if (items.length === 0) return <p className="subtitle insights-empty">{empty}</p>

  return (
    <div className="insights-table-wrap">
      <table className="insights-breakdown">
        {caption && <caption className="insights-caption">{caption}</caption>}
        <thead>
          <tr>
            <th scope="col">{head}</th>
            <th scope="col">Applications</th>
          </tr>
        </thead>
        <tbody>
          {items.map(item => (
            <tr key={item.label}>
              <td>
                {item.label}
                {/* Three applications cannot tell you a platform works; saying
                  * so beside the row is cheaper than a reader guessing. */}
                {item.count < SMALL_SAMPLE_LIMIT && (
                  <span className="insights-small-sample"> (small sample)</span>
                )}
              </td>
              <td>{item.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
