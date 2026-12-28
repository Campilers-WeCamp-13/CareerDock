import {
  BriefcaseBusiness, CalendarCheck, ListChecks, Trophy,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { useAuth } from '../../auth/hooks/useAuth'
import InsightsBarList from '../components/InsightsBarList'
import InsightsStat from '../components/InsightsStat'
import MomentumChart from '../components/MomentumChart'
import {
  BREAKDOWN_DIMENSIONS, DEFAULT_BREAKDOWN_DIMENSION, FOLLOW_UP_STATES, INSIGHT_RANGES,
  INTERVIEW_STATES, PIPELINE_STAGES, SMALL_SAMPLE_LIMIT,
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
// name the Applications page gives it, and the link back carries the code.
// An unknown code passes through as it is.
const platformRows = rows => rows.map(row => ({
  key: row.label,
  label: labelOf(PLATFORMS, row.label),
  count: row.count,
}))

const positionRows = rows => rows.map(row => ({
  key: row.label,
  label: row.label,
  count: row.count,
}))

// "Top 8 of 14 platforms" when the API cut the list, otherwise what the rows are.
const listNote = (shown, total, noun, fallback) =>
  (total > shown ? `Top ${shown} of ${total} ${noun}` : fallback)

// A row under three applications is too small to read a rate into, so the
// caption says so rather than letting the bars imply one.
const smallSampleNote = rows =>
  (rows.some(row => row.count < SMALL_SAMPLE_LIMIT)
    ? ` A row under ${SMALL_SAMPLE_LIMIT} applications is a small sample.`
    : '')

// Everything the breakdown panel needs for one dimension: the rows, what the
// subtitle says about them, and the Applications filter a bar opens.
function breakdownView(dimension, breakdown) {
  const option = BREAKDOWN_DIMENSIONS.find(item => item.value === dimension)
    ?? BREAKDOWN_DIMENSIONS[0]

  if (option.value === 'position') {
    const rows = positionRows(breakdown.positions)
    return {
      ...option,
      rows,
      note: listNote(rows.length, breakdown.positionsTotal, option.noun,
        'Grouped by recorded job title, ignoring capitalization'),
      caption: 'Different titles are not automatically grouped into the same role,'
        + ' and a bar opens the applications whose title matches it.'
        + smallSampleNote(rows),
    }
  }

  const rows = platformRows(breakdown.platforms)
  return {
    ...option,
    rows,
    note: listNote(rows.length, breakdown.platformsTotal, option.noun,
      'By the platform recorded on each application'),
    caption: 'Counted from the platform recorded on each application;'
      + ' every custom platform counts as Other.'
      + smallSampleNote(rows),
  }
}

function InsightsWorkspace({ user }) {
  const { range, setRange, data, loadError, retry } = useInsights(user)
  const [dimension, setDimension] = useState(DEFAULT_BREAKDOWN_DIMENSION)
  const navigate = useNavigate()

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

  const current = breakdownView(dimension, breakdown)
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
            onSelect={stage => navigate(`/applications?status=${stage.key}`)}
            selectLabel={label => `Show ${label} applications`}
          />
          <p className="insights-caption">
            Each record appears once at its current status; no inferred stage conversion.
          </p>
          <p className="insights-readout">
            <b>
              {plural(awaiting.count, 'ongoing application')} in this cohort
            </b>{' '}
            {awaiting.count === 1 ? 'has' : 'have'} no recorded status change for at least{' '}
            {awaiting.thresholdDays} days. This does not prove rejection.{' '}
            <Link className="insights-link" to="/board?awaiting=1">
              Review all Awaiting in Kanban →
            </Link>
          </p>
        </section>

        {/* AC-INS-11, 12, 16: one breakdown, the dimension chosen from the
          * dropdown, each bar a way into the list it stands for. Two panels
          * side by side asked the reader to compare counts that are not
          * comparable; one panel asks what they want to break the cohort by. */}
        <section
          className="insights-panel insights-panel-wide"
          aria-labelledby="insights-breakdown-title"
        >
          <header className="insights-card-head">
            <div>
              <h2 id="insights-breakdown-title">Breakdown</h2>
              <p className="subtitle">{current.note}</p>
            </div>
            <div className="insights-momentum-controls">
              <div className="insights-controls">
                <label htmlFor="insights-breakdown">Break down by</label>
                <select
                  id="insights-breakdown"
                  value={dimension}
                  onChange={event => setDimension(event.target.value)}
                >
                  {BREAKDOWN_DIMENSIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/applications')}
              >
                All applications
              </button>
            </div>
          </header>

          <InsightsBarList
            items={current.rows}
            empty="No applications in this period."
            onSelect={row => navigate(`/applications?${current.filter}=${encodeURIComponent(row.key)}`)}
            selectLabel={label => `Show applications for ${label}`}
          />

          <p className="insights-caption">{current.caption}</p>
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
