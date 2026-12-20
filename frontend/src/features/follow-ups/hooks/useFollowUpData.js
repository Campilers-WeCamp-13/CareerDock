import { useEffect, useState } from 'react'
import { listApplications } from '../../applications/services/applicationService'
import {
  changeFollowUpStatus, deleteFollowUp, listFollowUps, saveFollowUp,
} from '../services/followUpService'

// Call from a workspace keyed by user scope. Keep the complete record set
// available for the summary cards, regardless of the displayed subset.
export function useFollowUpData(scope) {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([listApplications(), listFollowUps(scope)]).then(
      ([applications, records]) => {
        if (!active) return
        setData({ applications, records })
        setLoadError(false)
      },
      () => { if (active) setLoadError(true) },
    )
    return () => { active = false }
  }, [scope, reloadKey])

  function replace(id, saved) {
    setData(current => current && ({
      ...current,
      records: id === null
        ? [...current.records, saved]
        : current.records.map(record => String(record.id) === String(id) ? saved : record),
    }))
  }

  async function save(draft, id = null) {
    const original = id === null
      ? undefined
      : data?.records.find(record => String(record.id) === String(id))
    const saved = await saveFollowUp(scope, draft, id, original)
    replace(id, saved)
    return saved
  }

  async function setStatus(id, status) {
    const saved = await changeFollowUpStatus(scope, id, status)
    replace(id, saved)
    return saved
  }

  async function remove(id) {
    await deleteFollowUp(scope, id)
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

  return { data, loadError, retry, save, setStatus, remove }
}
