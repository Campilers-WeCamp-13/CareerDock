import { useState } from 'react'
import { ArrowLeft, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/hooks/useAuth'
import { useInterviewData } from '../hooks/useInterviewData'
import { INTERVIEW_MOCK_MODE, INTERVIEW_API_ENABLED, getInterviewScope } from '../services/interviewService'
import { INTERVIEW_COLORS, INTERVIEW_REMINDERS, INTERVIEW_STATUSES, INTERVIEW_TYPES, NO_INTERVIEW_REMINDER } from '../interviewConstants'
import { formatInterviewSchedule, isMeetingUrl } from '../utils/interviewDetail'
import { isInterviewDraftUnchanged } from '../utils/interviewFormValues'
import { findInterviewApplication, interviewApplicationLabel } from '../utils/interviewRecords'
import InterviewFormDialog from '../components/InterviewFormDialog'
import DeleteInterviewDialog from '../components/DeleteInterviewDialog'

import { calendarEventColor } from '../utils/interviewCalendar'
import '../styles/interview-detail.css'
import '../styles/interview-colors.css'

function BackToInterviews() {
  return (
    <Link to="/interviews" className="back-link">
      <ArrowLeft size={16} aria-hidden="true" /> Back to interviews
    </Link>
  )
}

function MeetingInformation({ value }) {
  if (!value?.trim()) return '—'
  if (!isMeetingUrl(value)) return value
  return (
    <a href={value} target="_blank" rel="noopener noreferrer" className="interview-meeting-link">
      {value} <ExternalLink size={14} aria-hidden="true" />
    </a>
  )
}

function InterviewDetailWorkspace({ scope, id }) {
  const { data, loadError, save, remove } = useInterviewData(scope)
  const { showToast } = useOutletContext()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(null)

  if (loadError) return <Navigate to="/interviews" replace />
  if (!data) return <p className="state" role="status">Loading interview...</p>
  const interview = data.records.find(record => String(record.id) === id)
  if (!interview) return <Navigate to="/interviews" replace />

  const application = findInterviewApplication(data.applications, interview.applicationId)
  const type = INTERVIEW_TYPES.find(option => option.value === interview.type)?.label ?? '—'
  const status = INTERVIEW_STATUSES.find(option => option.value === interview.status)?.label ?? '—'

  const color = calendarEventColor(interview)
  const colorLabel = INTERVIEW_COLORS.find(option => option.value === color)?.label
  const reminder = INTERVIEW_REMINDERS.find(option =>
    option.value === String(interview.reminderMinutes === undefined ? NO_INTERVIEW_REMINDER : interview.reminderMinutes),
  )?.label ?? '—'

  async function handleSave(draft, interviewId) {
    if (isInterviewDraftUnchanged(draft, interview, data.applications)) {
      showToast('No changes to save.')
      return
    }
    await save(draft, interviewId)
    showToast('Interview updated.')
  }

  async function handleDelete(interviewId) {
    await remove(interviewId)
    setEditing(false)
    showToast('Interview deleted.')
    // Removing the current record makes the missing-record guard redirect.
  }

  return (
    <>
      <BackToInterviews />
      <header className="page-head">
        <div>
          <h1>{interview.round}</h1>
          <p className="subtitle">{interviewApplicationLabel(application)}</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
            <Pencil size={18} aria-hidden="true" /> Edit interview
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setDeleting(interview)}>
            <Trash2 size={18} aria-hidden="true" /> Delete interview
          </button>
        </div>
      </header>

      <section className="card card-body interview-detail-section" aria-labelledby="interview-overview-title">
        <h2 id="interview-overview-title">Interview Overview</h2>
        <dl className="interview-detail-grid">
          <div><dt>Date &amp; Time</dt><dd>{formatInterviewSchedule(interview)}</dd></div>
          <div><dt>Interview Type</dt><dd>{type}</dd></div>
          <div><dt>Meeting Link / Location</dt><dd><MeetingInformation value={interview.meetingLink} /></dd></div>
          <div><dt>Result</dt><dd><span className="interview-detail-status" data-status={interview.status}>{status}</span></dd></div>
          <div><dt>Reminder</dt><dd>{reminder}</dd></div>
          <div>
            <dt>Calendar Color</dt>
            <dd className="interview-detail-color">
              <span className="interview-color-swatch" data-color={color} aria-hidden="true" />
              {colorLabel}
            </dd>
          </div>
          <div><dt>Duration</dt><dd>{interview.durationMinutes} minutes</dd></div>
        </dl>
      </section>

      <section className="card card-body interview-detail-section" aria-labelledby="interview-skills-title">
        <h2 id="interview-skills-title">Skills to Prepare</h2>
        {interview.skills?.length ? (
          <ul className="interview-skill-list">
            {interview.skills.map((skill, index) => <li key={index}>{skill}</li>)}
          </ul>
        ) : <p className="subtitle">No skills added.</p>}
      </section>

      <section className="card card-body interview-detail-section" aria-labelledby="interview-notes-title">
        <h2 id="interview-notes-title">Interview Notes</h2>
        <p className={interview.notes?.trim() ? 'interview-detail-note' : 'subtitle'}>{interview.notes?.trim() ? interview.notes : 'No notes added.'}</p>
      </section>

      <section className="card card-body interview-detail-section" aria-labelledby="interview-lessons-title">
        <h2 id="interview-lessons-title">Lessons Learned</h2>
        <p className={interview.lessons?.trim() ? 'interview-detail-note' : 'subtitle'}>{interview.lessons?.trim() ? interview.lessons : 'No lessons recorded yet.'}</p>
      </section>

      {editing && (
        <InterviewFormDialog
          interview={interview}
          applications={data.applications}
          interviews={data.records}
          onSave={handleSave}
          onClose={() => setEditing(false)}
          onDelete={setDeleting}
        />
      )}
      {deleting && (
        <DeleteInterviewDialog
          interview={deleting}
          application={application}
          onDelete={handleDelete}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}

export default function InterviewDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  if (!INTERVIEW_MOCK_MODE && !INTERVIEW_API_ENABLED) {
    return (
      <>
        <BackToInterviews />
        <div className="card state" role="status">Interview API integration is not available yet.</div>
      </>
    )
  }
  if (!user || !id) return <Navigate to="/interviews" replace />
  const scope = getInterviewScope(user)
  return <InterviewDetailWorkspace key={JSON.stringify([scope, id])} scope={scope} id={id} />
}
