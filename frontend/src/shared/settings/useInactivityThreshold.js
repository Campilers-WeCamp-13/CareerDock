import { useCallback, useSyncExternalStore } from 'react'
import {
  readInactivityThreshold,
  saveInactivityThreshold,
  subscribeToInactivityThreshold,
} from './inactivityThreshold'

// The threshold as the page should read it right now, and a setter. Every
// reader subscribes to the same store, so changing it in Settings moves the
// board's mark and the notification poll without a reload.
export function useInactivityThreshold(scope) {
  const days = useSyncExternalStore(
    subscribeToInactivityThreshold,
    useCallback(() => readInactivityThreshold(scope), [scope]),
  )

  const setDays = useCallback(value => saveInactivityThreshold(scope, value), [scope])

  return [days, setDays]
}
