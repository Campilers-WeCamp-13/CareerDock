import { ArrowLeft, ExternalLink, Lightbulb, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { getApplication } from '../services/applicationService'
import ApplicationFormDialog from '../components/ApplicationFormDialog'
import DeleteApplicationDialog from '../components/DeleteApplicationDialog'
import StatusTimeline from '../components/StatusTimeline'
import StatusTimelineDialog from '../components/StatusTimelineDialog'
import ApplicationInterviewsSection from '../../interviews/components/ApplicationInterviewsSection'
import ApplicationFollowUpsSection from '../../follow-ups/components/ApplicationFollowUpsSection'
import { STATUSES, labelOf } from '../constants'
import { formatDate, formatDateTime } from '../../../shared/utils/formatDate'
import { platformText } from '../utils/platform'
import '../styles/applications.css'
import '../styles/application-detail.css'

function monogram(companyName) {
  return (companyName ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word[0].toUpperCase())
    .join('') || '—'
}

function formatSalary(application) {
  if (application.salary == null) return null
  const amount = application.salary.toLocaleString('en-US')
  return application.salaryCurrency ? `${amount} ${application.salaryCurrency}` : amount
}

export default function ApplicationDetailPage() {
  const { id } = useParams()
  const { showToast } = useOutletContext()
  const navigate = useNavigate()
  const backTo = useLocation().state?.from ?? '/applications'
  const [application, setApplication] = useState(null)
  const [error, setError] = useState(null)
  const [dialog, setDialog] = useState(null) // null | 'edit' | 'timeline' | 'delete'

  useEffect(() => {
    let ignore = false
    getApplication(id).then(
      (record) => !ignore && setApplication(record),
      (reason) => !ignore && setError(reason),
    )
    return () => {
      ignore = true
    }
  }, [id])

  const backLabel = backTo === '/board' ? 'board' : 'applications'
  const backLink = (
    <Link className="back-link" to={backTo}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to {backLabel}
    </Link>
  )

  if (error) {
    const notFound = error.status === 404 || error.status === 403
    return (
      <>
        {backLink}
        <div className="card state" role="alert">
          <h1>{notFound ? 'Application not found' : 'We could not load this application'}</h1>
        </div>
      </>
    )
  }
  if (!application) return <p className="state">Loading…</p>

  const fields = [
    ['Company name', application.companyName],
    ['Job title', application.jobTitle],
    ['Platform', platformText(application)],
    ['Applied date', formatDate(application.appliedDate)],
    ['Location', application.location],
    ['Salary', formatSalary(application)],
  ]

  return (
    <>
      <nav className="detail-breadcrumb" aria-label="Breadcrumb">
        {backLink}
        <span aria-hidden="true">/</span>
        <span>Application details</span>
      </nav>

      <div className="page-head detail-page-heading">
        <div className="detail-heading-text">
          <p className="eyebrow">Application record</p>
          <div className="detail-company-lockup">
            <div className="detail-monogram" aria-hidden="true">
              {monogram(application.companyName)}
            </div>
            <div className="detail-company-name">
              <h1>{application.companyName}</h1>
              <p className="subtitle">{application.jobTitle}</p>
            </div>
          </div>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setDialog('edit')}>
            <Pencil size={18} aria-hidden="true" /> Edit application
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setDialog('delete')}>
            <Trash2 size={18} aria-hidden="true" /> Delete
          </button>
        </div>
      </div>

      <div className="detail-page-grid">
        <div className="detail-main-column">
          <section className="card card-body">
            <div className="card-title">
              <h2>Application overview</h2>
              <span className="pill" data-status={application.status}>
                {labelOf(STATUSES, application.status)}
              </span>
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

          <StatusTimeline application={application} onEditDates={() => setDialog('timeline')} />

          <ApplicationInterviewsSection applicationId={application.id} />
          <ApplicationFollowUpsSection applicationId={application.id} />

          <section className="card card-body">
            <h2>Notes</h2>
            <p className="notes">{application.notes || 'No notes added.'}</p>
          </section>

          <section className="card card-body">
            <h2>Job posting</h2>
            {application.jobUrl ? (
              <a
                className="detail-job-link"
                href={application.jobUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open job posting <ExternalLink size={14} aria-hidden="true" />
              </a>
            ) : (
              <p className="subtitle">No job URL provided.</p>
            )}
          </section>
        </div>

        <aside className="detail-side-column">
          <section className="card card-body">
            <h2>Record information</h2>
            <div className="record-timestamp">
              <span>Created</span>
              <strong>{formatDateTime(application.createdAt)}</strong>
            </div>
            <div className="record-timestamp">
              <span>Last updated</span>
              <strong>{formatDateTime(application.updatedAt)}</strong>
            </div>
          </section>

          <section className="card card-body detail-tip-card">
            <Lightbulb size={20} aria-hidden="true" />
            <h2>Keep moving forward</h2>
            <p className="subtitle">
              Keep your application information up to date so you always know where this
              opportunity stands.
            </p>
          </section>
        </aside>
      </div>

      {dialog === 'edit' && (
        <ApplicationFormDialog
          application={application}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            setApplication(saved)
            setDialog(null)
            showToast('Application updated.')
          }}
        />
      )}
      {dialog === 'timeline' && (
        <StatusTimelineDialog
          application={application}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            setApplication(saved)
            setDialog(null)
            showToast('Status timeline updated.')
          }}
        />
      )}
      {dialog === 'delete' && (
        <DeleteApplicationDialog
          application={application}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            showToast('Application deleted.')
            navigate(backTo, { replace: true })
          }}
        />
      )}
    </>
  )
}
