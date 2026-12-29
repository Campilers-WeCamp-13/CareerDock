import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CalendarRange, CheckCircle2, ListTodo, Plus } from 'lucide-react'
import { useOutletContext, useSearchParams } from 'react-router-dom'

import { useAuth } from '../../auth/hooks/useAuth'
import { useFollowUpData } from '../hooks/useFollowUpData'
import FollowUpCalendar from '../components/FollowUpCalendar'
import FollowUpFormDialog from '../components/FollowUpFormDialog'
import DeleteFollowUpDialog from '../components/DeleteFollowUpDialog'
import FollowUpNotifications from '../components/FollowUpNotifications'
import FollowUpTaskList from '../components/FollowUpTaskList'
import OverdueFollowUps from '../components/OverdueFollowUps'
import { getFollowUpScope } from '../services/followUpService'
import { OVERDUE_FILTER_VALUE } from '../followUpConstants'
import { filterFollowUps, followUpFiltersFromSearch } from '../utils/followUpFilters'
import { isFollowUpDraftUnchanged } from '../utils/followUpFormValues'
import { calendarPeriodRange } from '../utils/followUpCalendar'
import { getFollowUpToday, isValidFollowUpDate } from '../utils/followUpDates'
import { findFollowUpApplication, getFollowUpSummary } from '../utils/followUpRecords'

import '../styles/follow-up-management.css'

function PageHeader({ canAdd = false, onAdd }) {
  return (
    <header className="page-head">
      <div>
        <h1>Follow-up tasks</h1>
        <p className="subtitle">Track what you owe each application, and never miss a due date.</p>
      </div>
      {onAdd && (
        <button type="button" className="btn btn-primary" disabled={!canAdd} onClick={onAdd}>
          <Plus size={18} aria-hidden="true" /> Add follow-up
        </button>
      )}
    </header>
  )
}

function FollowUpSummary({ records, now, period }) {
  const summary = getFollowUpSummary(records, now, period)
  const cards = [
    { label: 'Open tasks', value: summary.open, Icon: ListTodo },
    { label: 'Overdue', value: summary.overdue, Icon: AlertTriangle },
    { label: 'In this period', value: summary.inPeriod, Icon: CalendarRange },
    { label: 'Completed', value: summary.completed, Icon: CheckCircle2 },
  ]

  return (
    <section className="follow-up-summary" aria-label="Follow-up summary">
      {cards.map(({ label, value, Icon }) => (
        <article key={label} className="card follow-up-summary-card" aria-label={label}>
          <div className="follow-up-summary-label">
            <p className="subtitle">{label}</p>
            <Icon size={18} aria-hidden="true" />
          </div>
          <h2>{value}</h2>
        </article>
      ))}
    </section>
  )
}

function FollowUpWorkspace({ scope, initialStatus, initialDate, initialView }) {
  const { showToast } = useOutletContext()
  const { data, loadError, retry, save, setStatus, remove } = useFollowUpData(scope)
  const [form, setForm] = useState(null)
  const [deleting, setDeleting] = useState(null)
  // ?application=<id> is how the Kanban board's "Review follow-up" link arrives
  // (AC-KANB-04, 08): the board cannot open this page's dialog across features,
  // so it hands over a filter instead. Read once, as the starting filters --
  // the user is free to change them from here, and clearing one should not be
  // undone by the URL it was opened with.
  const [params] = useSearchParams()
  const [filters, setFilters] = useState(() => followUpFiltersFromSearch(params))
  const [params] = useSearchParams()
  const [filters, setFilters] = useState(() => ({
    ...followUpFiltersFromSearch(params),
    status: initialStatus,
  }))
  const [now, setNow] = useState(Date.now)
  const [view, setView] = useState(initialView)
  const [anchor, setAnchor] = useState(() => initialDate ?? getFollowUpToday())
  const [busyId, setBusyId] = useState(null)
  const statusPending = useRef(false)

  // Overdue is time-sensitive: refresh it on a long-running page without
  // refetching. A minute is enough for a date-only deadline.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  async function handleSave(draft, id) {
    if (id !== null) {
      const record = data.records.find(item => String(item.id) === String(id))
      if (isFollowUpDraftUnchanged(draft, record)) {
        showToast('No changes to save.')
        return
      }
    }
    await save(draft, id)
    setNow(Date.now())
    showToast(id === null ? 'Follow-up created.' : 'Follow-up updated.')
  }

  async function handleDelete(id) {
    await remove(id)
    setForm(null)
    setNow(Date.now())
    showToast('Follow-up deleted.')
  }

  async function handleToggleComplete(record) {
    if (statusPending.current) return
    const next = record.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED'
    statusPending.current = true
    setBusyId(record.id)
    try {
      await setStatus(record.id, next)
      setNow(Date.now())
      showToast(next === 'COMPLETED' ? 'Follow-up completed.' : 'Follow-up reopened.')
    } catch (error) {
      showToast(error?.status === 404
        ? 'This follow-up no longer exists. Reload the page.'
        : 'We could not update this follow-up. Please try again.')
    } finally {
      statusPending.current = false
      setBusyId(null)
    }
  }

  const matchingRecords = data ? filterFollowUps(data.records, data.applications, filters, now) : []
  const period = calendarPeriodRange(anchor, view)
  const openForm = next => {
    if (!statusPending.current) setForm(next)
  }

  return (
    <>
      <PageHeader
        canAdd={Boolean(data?.applications.length) && !loadError}
        onAdd={() => openForm({ followUp: null })}
      />
      {loadError ? (
        <section className="card">
          <div className="state" role="alert">
            <h2>We could not load your follow-ups.</h2>
            <button type="button" className="btn btn-secondary" onClick={retry}>Try again</button>
          </div>
        </section>
      ) : !data ? (
        <section className="card">
          <div className="state" role="status">Loading...</div>
        </section>
      ) : (
        <>
          <FollowUpSummary records={data.records} now={now} period={period} />
          <FollowUpNotifications records={data.records} scope={scope} now={now} />
          {!data.applications.length && (
            <p className="follow-up-no-applications subtitle">
              Add an application before creating a follow-up task.
            </p>
          )}
          <OverdueFollowUps
            records={matchingRecords}
            applications={data.applications}
            now={now}
            busyId={busyId}
            onEdit={record => openForm({ followUp: record })}
            onDelete={setDeleting}
            onToggleComplete={handleToggleComplete}
          />
          <div className="follow-up-workspace">
            <FollowUpTaskList
              records={matchingRecords}
              applications={data.applications}
              filters={filters}
              now={now}
              busyId={busyId}
              onFiltersChange={setFilters}
              onEdit={record => openForm({ followUp: record })}
              onDelete={setDeleting}
              onToggleComplete={handleToggleComplete}
            />
            <FollowUpCalendar
              records={matchingRecords}
              applications={data.applications}
              now={now}
              canAdd={Boolean(data.applications.length)}
              view={view}
              anchor={anchor}
              onViewChange={setView}
              onAnchorChange={setAnchor}
              onEdit={record => openForm({ followUp: record })}
              onAdd={prefill => openForm({ followUp: null, prefill })}
            />
          </div>

          {form && (
            <FollowUpFormDialog
              followUp={form.followUp}
              prefill={form.prefill}
              applications={data.applications}
              onSave={handleSave}
              onClose={() => setForm(null)}
              onDelete={setDeleting}
            />
          )}
          {deleting && (
            <DeleteFollowUpDialog
              followUp={deleting}
              application={findFollowUpApplication(data.applications, deleting.applicationId)}
              onDelete={handleDelete}
              onClose={() => setDeleting(null)}
            />
          )}
        </>
      )}
    </>
  )
}

export default function FollowUpManagementPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const date = searchParams.get('date')
  const initialDate = isValidFollowUpDate(date) ? date : null
  const initialStatus = searchParams.get('status') === OVERDUE_FILTER_VALUE ? OVERDUE_FILTER_VALUE : 'ALL'
  // Overdue uses an unrestricted task list and a year calendar; a specific
  // date opens Day view, and Workspace's pending KPI opens the current Week.
  const initialView = initialStatus === OVERDUE_FILTER_VALUE ? 'year'
    : initialDate ? 'day' : searchParams.get('view') === 'week' ? 'week' : 'month'

  // A fresh workspace per user prevents stale drafts and lists crossing logins.
  if (!user) return <PageHeader />
  const scope = getFollowUpScope(user)
  return <FollowUpWorkspace
    key={JSON.stringify([scope, initialStatus, initialDate, initialView, searchParams.get('application')])}
    scope={scope}
    initialStatus={initialStatus}
    initialDate={initialDate}
    initialView={initialView}
  />
}
