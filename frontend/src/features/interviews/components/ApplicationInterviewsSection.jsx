import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import { useAuth } from '../../auth/hooks/useAuth'
import { useInterviewData } from '../hooks/useInterviewData'
import { INTERVIEW_MOCK_MODE, INTERVIEW_API_ENABLED, getInterviewScope } from '../services/interviewService'
import { formatInterviewSchedule } from '../utils/interviewDetail'
import { findInterviewApplication, sortInterviewRecords } from '../utils/interviewRecords'
import { interviewDetailPath } from '../utils/interviewRoutes'
import InterviewFormDialog from './InterviewFormDialog'

import '../styles/interview-detail.css'

// CDK-75 integration point: mount this component inside ApplicationDetailPage
// with the current application ID. CDK-84 owns interview data and form logic.
function LinkedInterviews({ applicationId, scope }) {
  const { data, loadError, retry, save } = useInterviewData(scope)
  const { showToast } = useOutletContext()
  const [adding, setAdding] = useState(false)
  const linked = data ? sortInterviewRecords(data.records.filter(record => String(record.applicationId) === String(applicationId))) : []
  const canAdd = Boolean(data && !loadError && findInterviewApplication(data.applications, applicationId))

  async function handleSave(draft, id) {
    await save(draft, id)
    showToast('Interview created.')
  }

  return (
    <section className="card card-body interview-detail-section" aria-label="Interviews">
      <div className="interview-linked-heading">
        <div>
          <h2>Interviews</h2>
          {data && !loadError && (
            <p className="subtitle">{linked.length} {linked.length === 1 ? 'interview' : 'interviews'} linked to this application.</p>
          )}
        </div>
        <button type="button" className="btn btn-secondary" disabled={!canAdd} onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" /> Add interview
        </button>
      </div>
      {loadError ? (
        <div role="alert" className="interview-linked-error">
          <p>We could not load linked interviews.</p>
          <button type="button" className="btn btn-secondary" onClick={retry}>Try again</button>
        </div>
      ) : !data ? (
        <p className="subtitle" role="status">Loading interviews...</p>
      ) : linked.length ? (
        <ul className="interview-linked-list">
          {linked.map(record => (
            <li key={record.id}>
              <div><strong>{record.round}</strong><p className="subtitle">{formatInterviewSchedule(record)}</p></div>
              <Link to={interviewDetailPath(record.id)} aria-label={`View details for ${record.round}`}>View details</Link>
            </li>
          ))}
        </ul>
      ) : <p className="subtitle">No interviews added.</p>}
      {adding && (
        <InterviewFormDialog
          prefill={{ applicationId }}
          applications={data.applications}
          interviews={data.records}
          onSave={handleSave}
          onClose={() => setAdding(false)}
        />
      )}
    </section>
  )
}

export default function ApplicationInterviewsSection({ applicationId }) {
  const { user } = useAuth()
  if (!user || applicationId == null) return null
  if (!INTERVIEW_MOCK_MODE && !INTERVIEW_API_ENABLED) {
    return (
      <section className="card card-body interview-detail-section" aria-label="Interviews">
        <h2>Interviews</h2>
        <p className="subtitle">Interview API integration is not available yet.</p>
      </section>
    )
  }
  const scope = getInterviewScope(user)
  return <LinkedInterviews key={JSON.stringify([scope, String(applicationId)])} scope={scope} applicationId={applicationId} />
}
