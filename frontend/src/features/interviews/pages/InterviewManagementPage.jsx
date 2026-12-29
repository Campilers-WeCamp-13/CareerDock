import { useEffect, useRef, useState } from 'react'
import { Plus, CalendarDays, Clock, CheckCircle2, BriefcaseBusiness } from 'lucide-react'
import { useOutletContext, useSearchParams } from 'react-router-dom'

import { useAuth } from '../../auth/hooks/useAuth'
import { useInterviewData } from '../hooks/useInterviewData'
import InterviewFormDialog from '../components/InterviewFormDialog'
import DeleteInterviewDialog from '../components/DeleteInterviewDialog'
import UpcomingInterviews from '../components/UpcomingInterviews'
import InterviewFilters from '../components/InterviewFilters'
import InterviewCalendar from '../components/InterviewCalendar'
import { DEFAULT_INTERVIEW_FILTERS, filterInterviews, hasActiveInterviewFilters } from '../utils/interviewFilters'
import { isInterviewDraftUnchanged } from '../utils/interviewFormValues'
import { interviewTimeToMinutes, isValidInterviewDate } from '../utils/interviewDateTime'
import { getInterviewConflictMessage } from '../utils/interviewValidation'
import {
  INTERVIEW_MOCK_MODE,
  INTERVIEW_API_ENABLED,
  getInterviewScope,
} from '../services/interviewService'
import {
  findInterviewApplication,
  getInterviewSummary,
  getUpcomingInterviews,
  sortInterviewRecords,
} from '../utils/interviewRecords'

import '../styles/interview-management.css'

function PageHeader({ canAdd = false, onAdd }) {
  return (
    <header className="page-head">
      <div>
        <h1>Interview schedule</h1>
        <p className="subtitle">Manage interview dates and organize what you need to prepare.</p>
      </div>
      {onAdd && (
        <button type="button" className="btn btn-primary" disabled={!canAdd} onClick={onAdd}>
          <Plus size={18} aria-hidden="true" /> Add interview
        </button>
      )}
    </header>
  )
}

function InterviewSummary({ records, now }) {
  const summary = getInterviewSummary(records, now)
  const cards = [
    { label: 'Total interviews', value: summary.total, Icon: CalendarDays },
    { label: 'Upcoming', value: summary.upcoming, Icon: Clock },
    { label: 'Completed', value: summary.completed, Icon: CheckCircle2 },
    { label: 'Applications', value: summary.applications, Icon: BriefcaseBusiness },
  ]

  return (
    <section className="interview-summary" aria-label="Interview summary">
      {cards.map(({ label, value, Icon }) => (
        <article key={label} className="card interview-summary-card" aria-label={label}>
          <div className="interview-summary-label">
            <p className="subtitle">{label}</p>
            <Icon size={18} aria-hidden="true" />
          </div>
          <h2>{value}</h2>
        </article>
      ))}
    </section>
  )
}

function InterviewWorkspace({ scope, initialDate }) {
  const { showToast } = useOutletContext()
  const { data, loadError, retry, save, reschedule, remove } = useInterviewData(scope)
  const [form, setForm] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [filters, setFilters] = useState(DEFAULT_INTERVIEW_FILTERS)
  const [now, setNow] = useState(Date.now)
  const [rescheduling, setRescheduling] = useState(false)
  const [rescheduleError, setRescheduleError] = useState('')
  const reschedulePending = useRef(false)

  // Refresh time-sensitive counts on a long-running page without refetching.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  async function handleSave(draft, id) {
    if (id !== null) {
      const interview = data.records.find(record => String(record.id) === String(id))
      if (isInterviewDraftUnchanged(draft, interview, data.applications)) {
        showToast('No changes to save.')
        return
      }
    }
    await save(draft, id)
    setNow(Date.now())
    showToast(id === null ? 'Interview created.' : 'Interview updated.')
  }

  async function handleDelete(id) {
    await remove(id)
    setForm(null)
    setNow(Date.now())
    showToast('Interview deleted.')
  }

  async function handleReschedule(id, date, time) {
    if (reschedulePending.current || form || deleting) return
    setRescheduleError('')
    const record = data?.records.find(item => String(item.id) === String(id))
    if (!record) return
    if (record.interviewDate === date && record.interviewTime === time) {
      showToast('No changes to save.')
      return
    }

    // Reject the exact destination before persistence, even in real API mode.
    // Keep service/backend validation as a second check against newer data.
    const conflict = getInterviewConflictMessage(
      { ...record, interviewDate: date },
      interviewTimeToMinutes(time, '24h'),
      data.records,
      id,
    )
    if (conflict) {
      setRescheduleError(conflict)
      return
    }

    reschedulePending.current = true
    setRescheduling(true)
    try {
      await reschedule(id, date, time)
      setNow(Date.now())
      showToast('Interview rescheduled.')
    } catch (error) {
      setRescheduleError(error?.fields?.interviewTime || error?.fields?.durationMinutes
        || (error?.status === 404 ? 'This interview no longer exists. Reload the schedule.'
          : 'We could not reschedule this interview. Please try again or open Edit interview.'))
    } finally {
      reschedulePending.current = false
      setRescheduling(false)
    }
  }

  const matchingRecords = data ? filterInterviews(data.records, data.applications, filters, now) : []
  const hasFilters = hasActiveInterviewFilters(filters)
  const listRecords = hasFilters ? sortInterviewRecords(matchingRecords) : getUpcomingInterviews(matchingRecords, now)
  const openEdit = record => {
    if (!reschedulePending.current) {
      setRescheduleError('')
      setForm({ interview: record })
    }
  }
  const openAdd = prefill => {
    if (!reschedulePending.current) {
      setRescheduleError('')
      setForm({ interview: null, prefill })
    }
  }
  const openDelete = record => {
    if (!reschedulePending.current) setDeleting(record)
  }

  return (
    <>
      <PageHeader canAdd={Boolean(data?.applications.length) && !loadError && !rescheduling} onAdd={() => openAdd()} />
      {loadError ? (
        <section className="card">
          <div className="state" role="alert">
            <h2>We could not load your interviews.</h2>
            <button type="button" className="btn btn-secondary" onClick={retry}>Try again</button>
          </div>
        </section>
      ) : !data ? (
        <section className="card">
          <div className="state" role="status">Loading...</div>
        </section>
      ) : (
        <>
          <InterviewSummary records={data.records} now={now} />
          {!data.applications.length && (
            <p className="interview-no-applications subtitle">Add an application before scheduling an interview.</p>
          )}
          <div className="interview-workspace">
            <InterviewFilters
              filters={filters}
              applications={data.applications}
              records={data.records}
              matchingCount={matchingRecords.length}
              onFiltersChange={setFilters}
            />
            <InterviewCalendar
              records={matchingRecords}
              allRecords={data.records}
              applications={data.applications}
              now={now}
              canAdd={Boolean(data.applications.length) && !rescheduling}
              onEdit={openEdit}
              onAdd={openAdd}
              onReschedule={handleReschedule}
              rescheduling={rescheduling}
              rescheduleError={rescheduleError}
              initialDate={initialDate}
            />
            <UpcomingInterviews
              records={listRecords}
              filtered={hasFilters}
              onResetFilters={() => setFilters(DEFAULT_INTERVIEW_FILTERS)}
              applications={data.applications}
              onEdit={openEdit}
              onDelete={openDelete}
            />
          </div>
          {form && (
            <InterviewFormDialog
              interview={form.interview}
              prefill={form.prefill}
              applications={data.applications}
              interviews={data.records}
              onSave={handleSave}
              onClose={() => setForm(null)}
              onDelete={openDelete}
            />
          )}
          {deleting && (
            <DeleteInterviewDialog
              interview={deleting}
              application={findInterviewApplication(data.applications, deleting.applicationId)}
              onDelete={handleDelete}
              onClose={() => setDeleting(null)}
            />
          )}
        </>
      )}
    </>
  )
}

export default function InterviewManagementPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const date = searchParams.get('date')
  const initialDate = isValidInterviewDate(date) ? date : null

  // A fresh workspace per user prevents stale drafts and lists crossing logins.
  if (!INTERVIEW_MOCK_MODE && !INTERVIEW_API_ENABLED) {
    return (
      <>
        <PageHeader />
        <section className="card"><div className="state" role="status">
          Interview API integration is not available yet.
        </div></section>
      </>
    )
  }

  if (!user) return <PageHeader />
  const scope = getInterviewScope(user)
  return <InterviewWorkspace key={JSON.stringify([scope, initialDate])} scope={scope} initialDate={initialDate} />
}
