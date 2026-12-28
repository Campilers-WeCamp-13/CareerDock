// A headline number: the form for a single value that needs no comparison.
// The big figure is the number itself; everything that qualifies it sits under
// it in text, never as a second number competing for the same glance.
export default function InsightsStat({ label, value, detail, Icon, tone }) {
  return (
    <article className="card insights-stat" data-tone={tone} aria-label={label}>
      <div className="insights-stat-head">
        <p className="subtitle">{label}</p>
        {Icon && <Icon size={18} aria-hidden="true" />}
      </div>
      <h2>{value}</h2>
      {detail && <p className="subtitle insights-stat-detail">{detail}</p>}
    </article>
  )
}
