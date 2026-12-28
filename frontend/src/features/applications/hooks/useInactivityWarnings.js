import { useEffect } from 'react'
import {
  addNotification, retainNotifications,
} from '../../../shared/notifications/notificationStore'
import { listApplications } from '../services/applicationService'
import { DEFAULT_INACTIVITY_THRESHOLD_DAYS } from '../constants'
import {
  applicationToday,
  awaitingApplications,
  inactivityNotification,
  isInactivityNotification,
} from '../utils/applicationInactivity'

// Whether an application has gone quiet changes once a day at most, so this
// checks far less often than the interview and follow-up reminders do. A focus
// check covers the tab that was left open past midnight.
const POLL_MS = 10 * 60_000

// Brings the bell in line with a set of application records: raises a warning
// for every application that is awaiting an update, and takes back every
// warning it would no longer raise.
//
// Both halves matter. Adding is deduplicated by the id, which carries the day
// the inactivity clock counts from, so re-finding the same stale card adds
// nothing. Retiring is what AC-NT-15 asks for: moving a card out of a waiting
// status, or deleting it, must clear its warning rather than leave the bell
// asserting something that has stopped being true.
//
// Every alert of one pass shares `now`, so the bell orders them by the day
// count each carries -- longest wait first (BR-NT-07).
//
// Exported because the board calls it too: a status change the user just made
// should not wait out the poll interval before the bell agrees.
export function syncInactivityWarnings(
  scope,
  records,
  thresholdDays = DEFAULT_INACTIVITY_THRESHOLD_DAYS,
  today = applicationToday(),
  now = Date.now(),
) {
  if (!scope) return { added: 0, removed: 0 }

  const live = new Set()
  let added = 0

  for (const application of awaitingApplications(records, thresholdDays, today)) {
    const notification = inactivityNotification(application, today)
    if (!notification) continue
    live.add(notification.id)
    if (addNotification(scope, notification, now)) added += 1
  }

  return { added, removed: retainNotifications(scope, isInactivityNotification, live, now) }
}

// Inactivity warnings reach the notification centre only; they are not toasted.
// A stale application is a backlog to review, not something happening now, and
// a workspace with several of them would otherwise open behind a stack of
// toasts. The bell's unread count is the indicator that new ones arrived.
export function useInactivityWarnings({
  scope,
  enabled,
  thresholdDays = DEFAULT_INACTIVITY_THRESHOLD_DAYS,
}) {
  useEffect(() => {
    if (!scope || !enabled) return

    let active = true
    let checking = false

    async function check() {
      if (!active || checking || document.visibilityState === 'hidden') return
      checking = true
      try {
        const records = await listApplications()
        if (!active) return

        syncInactivityWarnings(scope, records, thresholdDays)
      } catch {
        // A warning must not block the page. Retry on the next check.
      } finally {
        checking = false
      }
    }

    void check()
    const timer = setInterval(check, POLL_MS)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)

    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [scope, enabled, thresholdDays])
}
