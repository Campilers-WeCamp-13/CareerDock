import { useCallback, useSyncExternalStore } from 'react'
import { buildAccountScope } from '../account/accountScope'
import {
  DEFAULT_INACTIVITY_THRESHOLD,
  getInactivityThreshold,
  getNotificationPreferenceScope,
  subscribeInactivityThreshold,
} from './notificationPreferences'

// Settings, global notifications and Workspace can all read the same preference.
export function useInactivityThreshold(user) {
  const scope = getNotificationPreferenceScope(user)
  const legacyScope = buildAccountScope(user?.id, user?.email?.trim().toLowerCase() || user?.username)
  const subscribe = useCallback(onChange => subscribeInactivityThreshold(scope, onChange, legacyScope), [scope, legacyScope])
  const getSnapshot = useCallback(() => getInactivityThreshold(scope, legacyScope), [scope, legacyScope])
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_INACTIVITY_THRESHOLD)
}
