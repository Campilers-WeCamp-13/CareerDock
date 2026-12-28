import { useCallback, useSyncExternalStore } from 'react'
import {
  addNotification,
  countUnreadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  readNotifications,
  subscribeToNotifications,
} from './notificationStore'

const EMPTY = []

// Reads the notification centre for one workspace. Producers write through
// addNotification from anywhere; every bell and badge mounted on the page
// re-renders from the same store, so the indicator can never drift from the list.
export function useNotificationCenter(scope) {
  const items = useSyncExternalStore(
    subscribeToNotifications,
    useCallback(() => (scope ? readNotifications(scope) : EMPTY), [scope]),
  )

  const markAllRead = useCallback(() => markAllNotificationsRead(scope), [scope])
  const markRead = useCallback(id => markNotificationRead(scope, id), [scope])
  const publish = useCallback(item => addNotification(scope, item), [scope])

  return { items, unread: countUnreadNotifications(items), markAllRead, markRead, publish }
}
