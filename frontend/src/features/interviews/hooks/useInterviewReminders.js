import { useEffect, useRef } from 'react'
import { getUserIdentity } from '../../auth/utils/userIdentity'
import { getInterviewScope, INTERVIEW_MOCK_MODE, INTERVIEW_API_ENABLED, listInterviews } from '../services/interviewService'
import { formatInterviewReminder, getDueInterviewReminders, interviewNotification } from '../utils/interviewReminders'

const POLL_MS = 5_000
const API_POLL_MS = 30_000
const DELIVERED_PREFIX = 'careerdock.interviews.reminders.delivered.'

function loadDelivered(scope, now) {
  try {
    const entries = JSON.parse(sessionStorage.getItem(DELIVERED_PREFIX + scope) ?? '[]')
    if (!Array.isArray(entries)) return new Map()
    return new Map(entries.filter(entry =>
      Array.isArray(entry) && typeof entry[0] === 'string' &&
      Number.isFinite(entry[1]) && entry[1] > now
    ))
  } catch {
    return new Map()
  }
}

function persistDelivered(scope, delivered) {
  try {
    sessionStorage.setItem(DELIVERED_PREFIX + scope, JSON.stringify([...delivered]))
  } catch {
    // Keep in-memory deduplication when storage is unavailable.
  }
}

// Sprint 2: visible, authenticated workspace only. Draft real mode polls
// upcoming records less often, to avoid unnecessary server traffic.
export function useInterviewReminders({ user, enabled, paused, showToast }) {
  const scope = (INTERVIEW_MOCK_MODE || INTERVIEW_API_ENABLED) && enabled && user?.id != null && getUserIdentity(user)
    ? getInterviewScope(user)
    : null
  const deliveredRef = useRef({ scope: null, entries: new Map() })

  useEffect(() => {
    if (!scope || paused) return

    if (deliveredRef.current.scope !== scope) {
      deliveredRef.current = { scope, entries: loadDelivered(scope, Date.now()) }
    }
    const delivered = deliveredRef.current.entries
    let active = true
    let checking = false

    async function check() {
      if (!active || checking || document.visibilityState === 'hidden') return
      checking = true
      try {
        // Always use the latest records: edits, deletes and status changes
        // must take effect without reopening the Interviews page.
        const records = await (INTERVIEW_API_ENABLED
          ? listInterviews(scope, { upcoming: true })
          : listInterviews(scope))
        if (!active || document.visibilityState === 'hidden') return
        const now = Date.now()
        let changed = false
        for (const [key, start] of delivered) {
          if (start <= now) {
            delivered.delete(key)
            changed = true
          }
        }
        const reminder = getDueInterviewReminders(records, now)
          .find(item => !delivered.has(item.key))

        if (reminder) {
          // The second argument records the alert in the notification centre,
          // so the bell keeps it after the toast has gone.
          showToast(formatInterviewReminder(reminder, now), interviewNotification(reminder, now))
          delivered.set(reminder.key, reminder.start)
          changed = true
        }
        if (changed) persistDelivered(scope, delivered)
      } catch {
        // A reminder read must not block the dashboard. Retry on the next check.
      } finally {
        checking = false
      }
    }

    void check()
    const timer = setInterval(check, INTERVIEW_API_ENABLED ? API_POLL_MS : POLL_MS)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)

    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [scope, paused, showToast])
}
