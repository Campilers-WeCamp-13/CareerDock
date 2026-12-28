import {
  BriefcaseBusiness, CalendarCheck, Clock, ListChecks, Trophy,
} from 'lucide-react'

import { useAuth } from '../../auth/hooks/useAuth'
import InsightsBarList from '../components/InsightsBarList'
import InsightsStat from '../components/InsightsStat'
import MomentumChart from '../components/MomentumChart'
import {
  FOLLOW_UP_STATES, INSIGHT_RANGES, INTERVIEW_STATES, PIPELINE_STAGES,
} from '../insightsConstants'
import { useInsights } from '../hooks/useInsights'
import { formatDate } from '../../../shared/utils/formatDate'

import '../styles/insights.css'

// A rate with nothing to divide by is not 0%: it is unknown, and says so.
const percentText = value => (value === null ? '—' : `${value}%`)

function PageHeader({ range, onRangeChange, caption }) {
  return (
    <header className="page-head">
      <div>
        <h1>Job search insights</h1>
        <p className="subtitle">{caption ?? 'How your applications are going.'}</p>
      </div>
      {onRangeChange && (
        <label className="insights-range">
          <span className="insights-range-label">Range</span>
          <select value={range} onChange={event => onRangeChange(event.target.value)}>
            {INSIGHT_RANGES.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      )}
    </header>
  )
}

function rows(states, counts) {
  return states.map(state => ({
    key: state.key,
    label: state.label,
    count: counts[state.key] ?? 0,
    series: state.key,
  }))
}

function InsightsWorkspace({ user }) {
  const { range, setRange, data, loadError, retry } = useInsights(user)

  const caption = data
    ? (data.from
      ? `${formatDate(data.from)} to ${formatDate(data.to)}`
      : `Everything up to ${formatDate(data.to)}`)
    : undefined

  if (loadError) {
    return (
      <>
        <PageHeader range={range} onRangeChange={setRange} />
        <section className="card">
          <div className="state" role="alert">
            <h2>We could not load your insights.</h2>
            <button type="button" className="btn btn-secondary" onClick={retry}>Try again</button>
          </div>
        </section>
      </>
    )
  }

  if (!data) {
    return (
      <>
        <PageHeader range={range} onRangeChange={setRange} />
        <section className="card">
          <div className="state" role="status">Loading…</div>
        </section>
      </>
    )
  }

  const { breakdown } = data

  return (
    <>
      <PageHeader range={range} onRangeChange={setRange} caption={caption} />

      <section className="insights-stats" aria-label="Headline numbers">
        <InsightsStat
          label="Applications"
          value={data.applications}
          detail="Sent in this range"
          Icon={BriefcaseBusiness}
        />
        <InsightsStat
          label="Interviews"
          value={data.interviews.count}
          detail={`Across ${data.interviews.applications} ${data.interviews.applications === 1 ? 'application' : 'applications'}`}
          Icon={CalendarCheck}
        />
        <InsightsStat
          label="Offer rate"
          value={percentText(data.offers.percent)}
          detail={`${data.offers.count} ${data.offers.count === 1 ? 'offer' : 'offers'} so far`}
          Icon={Trophy}
        />
        <InsightsStat
          label="Follow-ups done"
          value={percentText(data.followUpCompletion.percent)}
          detail={`${data.followUpCompletion.completed} of ${data.followUpCompletion.tracked} tracked`}
          Icon={ListChecks}
        />
        <InsightsStat
          label="Awaiting a reply"
          value={data.awaiting.count}
          detail={`No change for ${data.awaiting.thresholdDays}+ days`}
          Icon={Clock}
          tone={data.awaiting.count > 0 ? 'warn' : undefined}
        />
      </section>

      <div className="insights-grid">
        <section className="card insights-panel" aria-labelledby="insights-pipeline-title">
          <header className="insights-card-head">
            <div>
              <h2 id="insights-pipeline-title">Pipeline</h2>
              <p className="subtitle">Where this range&rsquo;s applications stand today.</p>
            </div>
          </header>
          <InsightsBarList
            items={PIPELINE_STAGES.map(stage => ({
              key: stage.key,
              label: stage.label,
              count: breakdown.pipeline[stage.key] ?? 0,
              series: stage.key,
            }))}
            empty="No applications in this range."
          />
        </section>

        <section className="card insights-panel" aria-labelledby="insights-platforms-title">
          <header className="insights-card-head">
            <div>
              <h2 id="insights-platforms-title">Where you applied</h2>
              <p className="subtitle">
                {breakdown.platformsTotal > breakdown.platforms.length
                  ? `Top ${breakdown.platforms.length} of ${breakdown.platformsTotal} platforms.`
                  : 'By platform.'}
              </p>
            </div>
          </header>
          <InsightsBarList items={breakdown.platforms} empty="No platforms recorded yet." />
        </section>

        <section className="card insights-panel" aria-labelledby="insights-positions-title">
          <header className="insights-card-head">
            <div>
              <h2 id="insights-positions-title">What you applied for</h2>
              <p className="subtitle">
                {breakdown.positionsTotal > breakdown.positions.length
                  ? `Top ${breakdown.positions.length} of ${breakdown.positionsTotal} job titles.`
                  : 'By job title.'}
              </p>
            </div>
          </header>
          <InsightsBarList items={breakdown.positions} empty="No job titles recorded yet." />
        </section>

        <section className="card insights-panel" aria-labelledby="insights-activity-title">
          <header className="insights-card-head">
            <div>
              <h2 id="insights-activity-title">Interviews and follow-ups</h2>
              <p className="subtitle">The work attached to this range&rsquo;s applications.</p>
            </div>
          </header>
          <h3 className="insights-subhead">Interviews</h3>
          <InsightsBarList
            items={rows(INTERVIEW_STATES, breakdown.interviewStatus)}
            empty="No interviews yet."
          />
          <h3 className="insights-subhead">Follow-ups</h3>
          <InsightsBarList
            items={rows(FOLLOW_UP_STATES, breakdown.followUpStatus)}
            empty="No follow-ups yet."
          />
        </section>
      </div>

      <MomentumChart entries={data.momentum} />
    </>
  )
}

export default function JobSearchInsightsPage() {
  const { user } = useAuth()

  // A fresh workspace per user, as elsewhere: insights are one person's data.
  if (!user) return <PageHeader />
  return <InsightsWorkspace key={user.id} user={user} />
}
