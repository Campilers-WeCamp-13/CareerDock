import { useEffect, useState } from 'react'
import { loadWorkspace } from '../services/workspaceService'

export function useWorkspaceData(interviewScope, followUpScope) {
  const [result, setResult] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    let inFlight = false
    let hasSnapshot = false

    async function load() {
      if (inFlight) return
      inFlight = true
      try {
        const next = await loadWorkspace(interviewScope, followUpScope)
        if (!active) return
        hasSnapshot = Boolean(next.snapshot)
        setResult(next)
      } finally {
        inFlight = false
      }
    }

    load()
    // Aggregate counts become stale as interviews start and days roll over.
    // Do not repeatedly probe an unimplemented endpoint while using the
    // existing adapters, whose records are recalculated in the page.
    const timer = setInterval(() => {
      if (hasSnapshot) load()
    }, 60_000)
    return () => { active = false; clearInterval(timer) }
  }, [interviewScope, followUpScope, reloadKey])

  function retry() {
    setResult(null)
    setReloadKey(key => key + 1)
  }

  return { result, retry }
}
