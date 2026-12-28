import { SMALL_SAMPLE_LIMIT } from '../insightsConstants'

// A platform or a job title carries more than one measure, so these rows are a
// table and not a bar: applications, how many of them reached an interview, and
// how many stand at an offer today. A bar can only show the first of the three.
//
// The two extra columns appear only when the payload carries them, so the page
// never prints a measure the API did not send.
export default function InsightsBreakdownTable({ caption, head, items, empty }) {
  if (items.length === 0) return <p className="subtitle insights-empty">{empty}</p>

  const detailed = items.every(item =>
    Number.isFinite(item.interviewApplications) && Number.isFinite(item.offers))

  return (
    <div className="insights-table-wrap">
      <table className="insights-breakdown">
        <caption className="insights-caption">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{head}</th>
            <th scope="col">Applications</th>
            {detailed && <th scope="col">Applications with interviews</th>}
            {detailed && <th scope="col">Current offers</th>}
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
              {detailed && <td>{item.interviewApplications}</td>}
              {detailed && <td>{item.offers}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
