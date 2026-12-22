import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Pencil, Trash2, Undo2 } from 'lucide-react'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'

import { useAuth } from '../../auth/hooks/useAuth'
import FollowUpFormDialog from '../components/FollowUpFormDialog'
import DeleteFollowUpDialog from '../components/DeleteFollowUpDialog'
import {
  FOLLOW_UP_REMINDERS,
  FOLLOW_UP_STATUSES,
  FOLLOW_UP_TIMED_REMINDERS,
  NO_FOLLOW_UP_REMINDER,
} from '../followUpConstants'
import {
  changeFollowUpStatus, deleteFollowUp, getFollowUp, getFollowUpScope, saveFollowUp,
} from '../services/followUpService'
import { listApplications } from '../../applications/services/applicationService'
import { formatFollowUpDueLabel, isFollowUpOverdue, isValidFollowUpTime } from '../utils/followUpDates'
import { findFollowUpApplication, followUpApplicationLabel } from '../utils/followUpRecords'
import { formatDate, formatDateTime } from '../../../shared/utils/formatDate'

import '../styles/follow-up-detail.css'

const labelOf = (options, value) =>
  options.find(option => option.value === value)?.label ?? value

export default function FollowUpDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { showToast } = useOutletContext()
  const navigate = useNavigate()
  const backTo = useLocation().state?.from ?? '/follow-ups'
  const scope = user ? getFollowUpScope(user) : null

  const [record, setRecord] = useState(null)
  const [applications, setApplications] = useState([])
  const [error, setError] = useState(null)
  const [dialog, setDialog] = useState(null) // null | 'edit' | 'delete'
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!scope) return undefined
    let ignore = false
    Promise.all([getFollowUp(scope, id), listApplications()]).then(
      ([found, list]) => {
        if (ignore) return
        setRecord(found)
        setApplications(list)
      },
      reason => { if (!ignore) setError(reason) },
    )
    return () => { ignore = true }
  }, [scope, id])

  const backLink = (
    <Link className="back-link" to={backTo}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to follow-ups
    </Link>
  )

  if (!user) return <p className="state">Loading…</p>
  if (error) {
    const notFound = error.status === 404 || error.status === 403
    return (
      <>
        {backLink}
        <div className="card state" role="alert">
          <h1>{notFound ? 'Follow-up not found' : 'We could not load this follow-up'}</h1>
        </div>
      </>
    )
  }
  if (!record) return <p className="state">Loading…</p>

  const application = findFollowUpApplication(applications, record.applicationId)
  const overdue = isFollowUpOverdue(record)
  const completed = record.status === 'COMPLETED'
  const timed = isValidFollowUpTime(record.dueTime)
  const reminder = (timed ? FOLLOW_UP_TIMED_REMINDERS : FOLLOW_UP_REMINDERS).find(option =>
    option.value !== NO_FOLLOW_UP_REMINDER && option.value === String(record.reminderMinutes),
  )

  async function toggleComplete() {
    if (busy) return
    const next = completed ? 'PENDING' : 'COMPLETED'
    setBusy(true)
    try {
      setRecord(await changeFollowUpStatus(scope, record.id, next))
      showToast(next === 'COMPLETED' ? 'Follow-up completed.' : 'Follow-up reopened.')
    } catch (reason) {
      showToast(reason?.status === 404
        ? 'This follow-up no longer exists. Reload the page.'
        : 'We could not update this follow-up. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const fields = [
    ['Application', application
      ? (
        <Link to={`/applications/${application.id}`} state={{ from: `/follow-ups/${record.id}` }}>
          {followUpApplicationLabel(application)}
        </Link>
      )
      : 'Application unavailable'],
    ['Due date', formatDate(record.dueDate)],
    ['Due time', timed ? `${record.dueTime} (GMT+7)` : 'No set time'],
    ['Due', formatFollowUpDueLabel(record.dueDate)],
    ['Status', labelOf(FOLLOW_UP_STATUSES, record.status)],
    ['Reminder', reminder?.label ?? 'No reminder'],
    ['Created', record.createdAt && formatDateTime(record.createdAt)],
    ['Last updated', record.updatedAt && formatDateTime(record.updatedAt)],
  ]

  return (
    <>
      {backLink}
      <div className="page-head">
        <div>
          <p className="eyebrow">Follow-up task</p>
          <h1>{record.title}</h1>
          <p className="subtitle">{followUpApplicationLabel(application)}</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={toggleComplete}>
            {completed
              ? <><Undo2 size={18} aria-hidden="true" /> Reopen</>
              : <><Check size={18} aria-hidden="true" /> Mark completed</>}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setDialog('edit')}>
            <Pencil size={18} aria-hidden="true" /> Edit follow-up
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setDialog('delete')}>
            <Trash2 size={18} aria-hidden="true" /> Delete
          </button>
        </div>
      </div>

      <section className="card card-body">
        <div className="card-title">
          <h2>Task overview</h2>
          <span className="pill" data-status={record.status}>
            {labelOf(FOLLOW_UP_STATUSES, record.status)}
          </span>
          {overdue && <span className="pill follow-up-overdue-pill">Overdue</span>}
        </div>
        <dl className="detail-grid">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || '—'}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card card-body">
        <h2>Description</h2>
        <p className="notes">{record.description || 'No description added.'}</p>
      </section>

      {dialog === 'edit' && (
        <FollowUpFormDialog
          followUp={record}
          applications={applications}
          onSave={async (draft, followUpId) => {
            setRecord(await saveFollowUp(scope, draft, followUpId, record))
            showToast('Follow-up updated.')
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && (
        <DeleteFollowUpDialog
          followUp={record}
          application={application}
          onDelete={async followUpId => {
            await deleteFollowUp(scope, followUpId)
            showToast('Follow-up deleted.')
            navigate(backTo, { replace: true })
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  )
}
