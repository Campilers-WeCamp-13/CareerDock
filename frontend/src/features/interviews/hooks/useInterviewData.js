import { useEffect, useState } from 'react'
import { listApplications } from '../../applications/services/applicationService'
import { deleteInterview, listInterviews, rescheduleInterview, saveInterview } from '../services/interviewService'

// Call from a workspace keyed by user scope. Keep the complete record set
// available for validation, regardless of the currently displayed subset.
export function useInterviewData(scope) {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([listApplications(), listInterviews(scope)]).then(
      ([applications, records]) => {
        if (!active) return
        setData({ applications, records })
        setLoadError(false)
      },
      () => { if (active) setLoadError(true) },
    )
    return () => { active = false }
  }, [scope, reloadKey])

  async function save(draft, id = null) {
    const original = id === null ? undefined : data?.records.find(record => String(record.id) === String(id))
    const saved = await saveInterview(scope, draft, id, original)
    setData(current => current && ({
      ...current,
      records: id === null
        ? [...current.records, saved]
        : current.records.map(record => String(record.id) === String(id) ? saved : record),
    }))
    return saved
  }

  async function reschedule(id, date, time) {
    const saved = await rescheduleInterview(scope, id, date, time)
    setData(current => current && ({
      ...current,
      records: current.records.map(record => String(record.id) === String(id) ? saved : record),
    }))
    return saved
  }

  async function remove(id) {
    await deleteInterview(scope, id)
    setData(current => current && ({
      ...current,
      records: current.records.filter(record => String(record.id) !== String(id)),
    }))
  }

  function retry() {
    setData(null)
    setLoadError(false)
    setReloadKey(current => current + 1)
  }

  return { data, loadError, retry, save, reschedule, remove }
}
