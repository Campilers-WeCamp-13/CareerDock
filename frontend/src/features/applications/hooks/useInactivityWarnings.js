import { useEffect } from 'react'
import { addNotification } from '../../../shared/notifications/notificationStore'
import { listApplications } from '../services/applicationService'
import { DEFAULT_INACTIVITY_THRESHOLD_DAYS } from '../constants'
import {
  applicationToday,
  awaitingApplications,
  inactivityNotification,
} from '../utils/applicationInactivity'

// Whether an application has gone quiet changes once a day at most, so this
// checks far less often than the interview and follow-up reminders do. A focus
// check covers the tab that was left open past midnight.
const POLL_MS = 10 * 60_000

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

        // addNotification is the duplicate guard: the id carries the day the
        // inactivity clock counts from, so re-finding the same stale card adds
        // nothing, while a status change and a later stall raise a new alert.
        for (const application of awaitingApplications(records, thresholdDays, applicationToday())) {
          const notification = inactivityNotification(application)
          if (notification) addNotification(scope, notification)
        }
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
