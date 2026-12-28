import {
  BriefcaseBusiness, CalendarCheck, Clock, ListChecks, Trophy,
} from 'lucide-react'

import { useAuth } from '../../auth/hooks/useAuth'
import InsightsBarList from '../components/InsightsBarList'
import InsightsBreakdownTable from '../components/InsightsBreakdownTable'
import InsightsStat from '../components/InsightsStat'
import MomentumChart from '../components/MomentumChart'
import {
  FOLLOW_UP_STATES, INSIGHT_RANGES, INTERVIEW_STATES, PIPELINE_STAGES,
} from '../insightsConstants'
import { useInsights } from '../hooks/useInsights'
import { formatDate } from '../../../shared/utils/formatDate'
import { PLATFORMS, labelOf } from '../../applications/constants'

// The sample workspace is mock-mode only and is fetched on click, so its data
// never reaches a production bundle.
const SAMPLE_WORKSPACE_ENABLED = import.meta.env.VITE_USE_MOCK !== 'false'

import '../styles/insights.css'

// A rate with nothing to divide by is not 0%: it is unknown, and says so.
const percentText = value => (value === null ? '—' : `${value}%`)

const plural = (count, word) => `${count} ${count === 1 ? word : `${word}s`}`

function PageHeader({ range, onRangeChange, onLoadSample }) {
  return (
    <header className="page-head">
      <div>
        <h1>Job search insights</h1>
        <p className="subtitle">
          Understand your application activity, channels and interview progress.
        </p>
      </div>
      {onRangeChange && (
        <div className="head-actions insights-controls">
          {/* Mock mode only: with a real backend these records would never
            * reach the server. */}
          {onLoadSample && SAMPLE_WORKSPACE_ENABLED && (
            <button type="button" className="btn btn-secondary" onClick={onLoadSample}>
              Load sample data
            </button>
          )}
          <label htmlFor="insights-range">Applications</label>
          <select
            id="insights-range"
            value={range}
            onChange={event => onRangeChange(event.target.value)}
          >
            {INSIGHT_RANGES.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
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

// The API sends the platform code the contract defines; the reader sees the
// name the Applications page gives it. An unknown code passes through as it is.
const namePlatforms = rows =>
  rows.map(row => ({ ...row, label: labelOf(PLATFORMS, row.label) }))

// "Top 8 of 14 platforms" when the API cut the list, otherwise what the rows are.
const listNote = (shown, total, noun, fallback) =>
  (total > shown ? `Top ${shown} of ${total} ${noun}` : fallback)

function InsightsWorkspace({ user }) {
  const { range, setRange, data, loadError, retry } = useInsights(user)

  // Replacing the mock stores throws away whatever is in them, so it asks.
  async function loadSample() {
    const warning = 'Replace the applications, interviews and follow-ups in this '
      + 'browser with the sample job search?'
    if (!window.confirm(warning)) return
    const { loadSampleWorkspace } = await import('../../../shared/dev/sampleWorkspace')
    loadSampleWorkspace(user)
    retry()
  }

  if (loadError) {
    return (
      <>
        <PageHeader range={range} onRangeChange={setRange} onLoadSample={loadSample} />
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

  const { awaiting, breakdown, followUpCompletion, offers } = data
  const cohortLabel = data.from
    ? `${formatDate(data.from)} – ${formatDate(data.to)}`
    : 'All recorded applications'

  return (
    <>
      <PageHeader range={range} onRangeChange={setRange} onLoadSample={loadSample} />

      {/* One line that fixes what every number below is counted from, so no
        * panel has to repeat it and none can be read against the wrong window. */}
      <p className="insights-scope">
        As of {formatDate(data.to)} &middot; <span>{cohortLabel}</span> &middot; All metrics use
        the selected application cohort except the momentum chart.
      </p>

      <section className="insights-stats" aria-label="Headline numbers">
        <InsightsStat
          label="Applications"
          value={data.applications}
          detail="Selected application cohort"
          Icon={BriefcaseBusiness}
        />
        <InsightsStat
          label="Interviews"
          value={data.interviews.count}
          detail={`Across ${plural(data.interviews.applications, 'application')}`}
          Icon={CalendarCheck}
        />
        <InsightsStat
          label="Current offers"
          value={offers.count}
          detail={offers.percent === null
            ? 'No applications in this cohort'
            : `${offers.percent}% of selected applications`}
          Icon={Trophy}
        />
        <InsightsStat
          label="Follow-up completion"
          value={percentText(followUpCompletion.percent)}
          detail={`${followUpCompletion.completed} of ${followUpCompletion.tracked} tracked tasks in cohort`}
          Icon={ListChecks}
        />
        <InsightsStat
          label="Awaiting update"
          value={awaiting.count}
          detail={`No recorded change for ${awaiting.thresholdDays}+ days`}
          Icon={Clock}
          tone={awaiting.count > 0 ? 'warn' : undefined}
        />
      </section>

      <div className="insights-grid">
        <MomentumChart entries={data.momentum} today={data.to} />

        <section className="insights-panel" aria-labelledby="insights-pipeline-title">
          <header className="insights-card-head">
            <div>
              <h2 id="insights-pipeline-title">Current pipeline</h2>
              <p className="subtitle">Selected application cohort &middot; not a historical funnel</p>
            </div>
          </header>
          <InsightsBarList
            items={PIPELINE_STAGES.map(stage => ({
              key: stage.key,
              label: stage.label,
              count: breakdown.pipeline[stage.key] ?? 0,
              series: stage.key,
            }))}
            empty="No applications in this period."
          />
          <p className="insights-caption">
            Each record appears once at its current status; no inferred stage conversion.
          </p>
          <p className="insights-readout">
            <b>
              {plural(awaiting.count, 'ongoing application')} in this cohort
            </b>{' '}
            {awaiting.count === 1 ? 'has' : 'have'} no recorded status change for at least{' '}
            {awaiting.thresholdDays} days. This does not prove rejection.
          </p>
        </section>

        <section
          className="insights-panel insights-panel-wide"
          aria-labelledby="insights-platforms-title"
        >
          <header className="insights-card-head">
            <div>
              <h2 id="insights-platforms-title">Applications by platform</h2>
              <p className="subtitle">
                {listNote(
                  breakdown.platforms.length,
                  breakdown.platformsTotal,
                  'platforms',
                  'By the platform recorded on each application',
                )}
              </p>
            </div>
          </header>
          <InsightsBreakdownTable
            head="Platform"
            items={namePlatforms(breakdown.platforms)}
            caption="Counted from the platform recorded on each application."
            empty="No applications in this period."
          />
        </section>

        <section
          className="insights-panel insights-panel-wide"
          aria-labelledby="insights-positions-title"
        >
          <header className="insights-card-head">
            <div>
              <h2 id="insights-positions-title">Applications by position</h2>
              <p className="subtitle">
                {listNote(
                  breakdown.positions.length,
                  breakdown.positionsTotal,
                  'job titles',
                  'Grouped by recorded job title, ignoring capitalization',
                )}
              </p>
            </div>
          </header>
          <InsightsBreakdownTable
            head="Position"
            items={breakdown.positions}
            caption="Different titles are not automatically grouped into the same role, and a small sample is not evidence of fit."
            empty="No applications in this period."
          />
        </section>

        <section className="insights-panel" aria-labelledby="insights-interviews-title">
          <header className="insights-card-head">
            <div>
              <h2 id="insights-interviews-title">Interview status</h2>
              <p className="subtitle">Linked interview records &middot; selected application cohort</p>
            </div>
          </header>
          <InsightsBarList
            items={rows(INTERVIEW_STATES, breakdown.interviewStatus)}
            empty="No interviews yet."
          />
          <p className="insights-readout">
            <b>{plural(breakdown.interviewStatus.COMPLETED ?? 0, 'completed interview record')}.</b>{' '}
            Completion does not imply a successful interview or an offer.
          </p>
        </section>

        <section className="insights-panel" aria-labelledby="insights-follow-ups-title">
          <header className="insights-card-head">
            <div>
              <h2 id="insights-follow-ups-title">Follow-up discipline</h2>
              <p className="subtitle">Selected application cohort &middot; excluding cancelled</p>
            </div>
          </header>
          <InsightsBarList
            items={rows(FOLLOW_UP_STATES, breakdown.followUpStatus)}
            empty="No follow-ups yet."
          />
          <p className="insights-readout">
            <b>{percentText(followUpCompletion.percent)} marked completed.</b>{' '}
            {breakdown.followUpStatus.OVERDUE ?? 0} of {followUpCompletion.tracked} recorded tasks
            are overdue. Completion reflects task status, not whether an employer responded.
          </p>
        </section>
      </div>
    </>
  )
}

export default function JobSearchInsightsPage() {
  const { user } = useAuth()

  // A fresh workspace per user, as elsewhere: insights are one person's data.
  if (!user) return <PageHeader />
  return <InsightsWorkspace key={user.id} user={user} />
}
