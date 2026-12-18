import { ArrowLeft, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { getApplication } from '../services/applicationService'
import ApplicationFormDialog from '../components/ApplicationFormDialog'
import DeleteApplicationDialog from '../components/DeleteApplicationDialog'
import ApplicationInterviewsSection from '../../interviews/components/ApplicationInterviewsSection'
import { STATUSES, labelOf } from '../constants'
import { formatDate, formatDateTime } from '../../../shared/utils/formatDate'
import { platformText } from '../utils/platform'
import '../styles/applications.css'

export default function ApplicationDetailPage() {
  const { id } = useParams()
  const { showToast } = useOutletContext()
  const navigate = useNavigate()
  const backTo = useLocation().state?.from ?? '/applications'
  const [application, setApplication] = useState(null)
  const [error, setError] = useState(null)
  const [dialog, setDialog] = useState(null) // null | 'edit' | 'delete'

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

  const backLink = (
    <Link className="back-link" to={backTo}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to {backTo === '/board' ? 'board' : 'applications'}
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
    ['Salary', application.salary?.toLocaleString('en-US')],
    ['Salary currency', application.salaryCurrency],
    [
      'Job URL',
      application.jobUrl && (
        <a href={application.jobUrl} target="_blank" rel="noopener noreferrer">
          Open job posting <ExternalLink size={14} aria-hidden="true" />
        </a>
      ),
    ],
    ['Created', formatDateTime(application.createdAt)],
    ['Last updated', formatDateTime(application.updatedAt)],
  ]

  return (
    <>
      {backLink}
      <div className="page-head">
        <div>
          <p className="eyebrow">Application record</p>
          <h1>{application.companyName}</h1>
          <p className="subtitle">{application.jobTitle}</p>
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
      <ApplicationInterviewsSection applicationId={application.id} />
      <section className="card card-body">
        <h2>Notes</h2>
        <p className="notes">{application.notes || 'No notes added.'}</p>
      </section>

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
