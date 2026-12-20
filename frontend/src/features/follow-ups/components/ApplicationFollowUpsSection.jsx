import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import { useAuth } from '../../auth/hooks/useAuth'
import { useFollowUpData } from '../hooks/useFollowUpData'
import { getFollowUpScope } from '../services/followUpService'
import { FOLLOW_UP_STATUSES } from '../followUpConstants'
import { formatFollowUpDueLabel, isFollowUpOverdue } from '../utils/followUpDates'
import { findFollowUpApplication, sortFollowUpRecords } from '../utils/followUpRecords'
import { followUpDetailPath } from '../utils/followUpRoutes'
import FollowUpFormDialog from './FollowUpFormDialog'

import '../styles/follow-up-detail.css'

const labelOf = (options, value) =>
  options.find(option => option.value === value)?.label ?? value

// Mounted inside ApplicationDetailPage (CDK-75) with the current application ID.
function LinkedFollowUps({ applicationId, scope }) {
  const { data, loadError, retry, save } = useFollowUpData(scope)
  const { showToast } = useOutletContext()
  const [adding, setAdding] = useState(false)

  const linked = data
    ? sortFollowUpRecords(data.records.filter(record =>
      String(record.applicationId) === String(applicationId)))
    : []
  const canAdd = Boolean(data && !loadError
    && findFollowUpApplication(data.applications, applicationId))

  async function handleSave(draft, id) {
    await save(draft, id)
    showToast('Follow-up created.')
  }

  return (
    <section className="card card-body follow-up-detail-section" aria-label="Follow-up tasks">
      <div className="follow-up-linked-heading">
        <div>
          <h2>Follow-up tasks</h2>
          {data && !loadError && (
            <p className="subtitle">
              {linked.length} {linked.length === 1 ? 'task' : 'tasks'} linked to this application.
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!canAdd}
          onClick={() => setAdding(true)}
        >
          <Plus size={16} aria-hidden="true" /> Add follow-up
        </button>
      </div>

      {loadError ? (
        <div role="alert" className="follow-up-linked-error">
          <p>We could not load linked follow-ups.</p>
          <button type="button" className="btn btn-secondary" onClick={retry}>Try again</button>
        </div>
      ) : !data ? (
        <p className="subtitle" role="status">Loading follow-ups...</p>
      ) : linked.length ? (
        <ul className="follow-up-linked-list">
          {linked.map(record => (
            <li key={record.id} data-overdue={isFollowUpOverdue(record) || undefined}>
              <div>
                <strong>{record.title}</strong>
                <p className="subtitle">
                  {record.dueDate} · {formatFollowUpDueLabel(record.dueDate)}
                  {' · '}{labelOf(FOLLOW_UP_STATUSES, record.status)}
                </p>
              </div>
              <Link
                to={followUpDetailPath(record.id)}
                state={{ from: `/applications/${applicationId}` }}
                aria-label={`View details for ${record.title}`}
              >
                View details
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="subtitle">No follow-up tasks added.</p>}

      {adding && (
        <FollowUpFormDialog
          prefill={{ applicationId }}
          applications={data.applications}
          onSave={handleSave}
          onClose={() => setAdding(false)}
        />
      )}
    </section>
  )
}

export default function ApplicationFollowUpsSection({ applicationId }) {
  const { user } = useAuth()
  if (!user || applicationId == null) return null
  const scope = getFollowUpScope(user)
  return (
    <LinkedFollowUps
      key={JSON.stringify([scope, String(applicationId)])}
      scope={scope}
      applicationId={applicationId}
    />
  )
}
