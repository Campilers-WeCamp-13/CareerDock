import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_INSIGHT_RANGE } from '../insightsConstants'
import { getInsights } from '../services/insightsService'

// One load per user and range. A range change refetches rather than filtering
// what is already loaded: the cohort, and everything derived from it, is the
// server's answer to that range, not a subset of a wider one.
//
// The answer is stored with the request it belongs to. Comparing that key is
// what makes the page show "loading" again on a range change, and it also drops
// a slow answer that arrives after the user has moved on to another range.
export function useInsights(user) {
  const [range, setRange] = useState(DEFAULT_INSIGHT_RANGE)
  const [reloads, setReloads] = useState(0)
  const [answer, setAnswer] = useState(null)

  const key = user ? JSON.stringify([user.id, range, reloads]) : null

  useEffect(() => {
    if (!key) return undefined
    let active = true

    getInsights(user, range)
      .then(data => { if (active) setAnswer({ key, data, failed: false }) })
      .catch(() => { if (active) setAnswer({ key, data: null, failed: true }) })

    return () => { active = false }
  }, [key, user, range])

  const current = answer?.key === key ? answer : null
  const retry = useCallback(() => setReloads(count => count + 1), [])

  return {
    range,
    setRange,
    data: current?.data ?? null,
    loadError: Boolean(current?.failed),
    retry,
  }
}
