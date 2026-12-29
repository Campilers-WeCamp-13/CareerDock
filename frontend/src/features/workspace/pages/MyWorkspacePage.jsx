import { useEffect, useState } from 'react'
import { AlertTriangle, BriefcaseBusiness, CalendarDays, ListTodo, Plus } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import ApplicationFormDialog from '../../applications/components/ApplicationFormDialog'
import { useAuth } from '../../auth/hooks/useAuth'
import { getInterviewScope } from '../../interviews/services/interviewService'
import { getFollowUpScope } from '../../follow-ups/services/followUpService'
import WorkspaceWeek from '../components/WorkspaceWeek'
import WorkspaceUpcoming from '../components/WorkspaceUpcoming'
import { useWorkspaceData } from '../hooks/useWorkspaceData'
import { getWorkspacePresentation } from '../utils/workspacePresentation'
import '../styles/workspace.css'

const metricLabels = {
  workspace: 'workspace',
  applications: 'applications',
  interviews: 'interviews',
  followUps: 'follow-ups',
}

function WorkspaceMetrics({ overview }) {
  const cards = [
    { label: 'Upcoming interviews', value: overview.counts.upcomingInterviews, hint: 'Scheduled in the future', to: '/interviews', Icon: CalendarDays },
    { label: 'Pending follow-ups', value: overview.counts.pendingFollowUps, hint: 'Including overdue', to: '/follow-ups?view=week', Icon: ListTodo },
    { label: 'Active applications', value: overview.counts.activeApplications, hint: 'In active stages', to: '/applications', Icon: BriefcaseBusiness },
  ]
  return (
    <section className="workspace-metrics" aria-label="Workspace overview">
      {cards.map(({ label, value, hint, to, Icon }) => (
        <Link key={label} to={to} className="card workspace-metric" aria-label={label} aria-describedby={'workspace-metric-value-' + to.split('?')[0].slice(1)}>
          <div className="workspace-metric-heading"><span>{label}</span><Icon size={19} aria-hidden="true" /></div>
          <div className="workspace-metric-value" id={'workspace-metric-value-' + to.split('?')[0].slice(1)}>
            <strong>{value ?? '—'}</strong>
            <small>{value == null ? 'Unavailable' : hint}</small>
          </div>
        </Link>
      ))}
    </section>
  )
}

function OverdueWarning({ count }) {
  if (!count) return null
  return (
    <section className="workspace-overdue" aria-label="Overdue follow-ups">
      <div className="workspace-overdue-copy">
        <AlertTriangle size={21} aria-hidden="true" />
        <div>
          <strong>{count} overdue follow-up{count === 1 ? '' : 's'}</strong>
          <p>Some applications need your attention.</p>
        </div>
      </div>
      <Link className="btn btn-secondary" to="/follow-ups?status=OVERDUE">Review follow-ups →</Link>
    </section>
  )
}

function WorkspaceContent({ user, interviewScope, followUpScope }) {
  const { result, retry } = useWorkspaceData(interviewScope, followUpScope)
  const [now, setNow] = useState(Date.now)
  const [adding, setAdding] = useState(false)
  const { showToast } = useOutletContext() ?? {}
  const overview = result && getWorkspacePresentation(result, now)

  function handleApplicationSaved() {
    setAdding(false)
    retry()
    showToast?.('Application created.')
  }

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  return (
    <>
      <header className="page-head">
        <div>
          <h1>My Workspace</h1>
          <p className="subtitle">Hello, {user.fullName || 'there'}. Here is your job search at a glance.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Plus size={18} aria-hidden="true" /> Add application
        </button>
      </header>
      {result === null ? (
        <section className="card"><div className="state" role="status">Loading workspace…</div></section>
      ) : (
        <>
          {result.failed.length > 0 && (
            <div className="card workspace-load-error" role="alert">
              <p>Could not load {result.failed.map(name => metricLabels[name]).join(', ')}. Some totals are unavailable.</p>
              <button type="button" className="btn btn-secondary" onClick={retry}>Retry</button>
            </div>
          )}
          <WorkspaceMetrics overview={overview} />
          <OverdueWarning count={overview.counts.overdueFollowUps} />
          <WorkspaceWeek overview={overview} />
          <WorkspaceUpcoming overview={overview} applications={overview.applications} />
        </>
      )}
      {adding && (
        <ApplicationFormDialog onClose={() => setAdding(false)} onSaved={handleApplicationSaved} />
      )}
    </>
  )
}

export default function MyWorkspacePage() {
  const { user } = useAuth()
  if (!user) return null
  const interviewScope = getInterviewScope(user)
  const followUpScope = getFollowUpScope(user)
  return <WorkspaceContent key={JSON.stringify([interviewScope, followUpScope])} user={user} interviewScope={interviewScope} followUpScope={followUpScope} />
}
