import { useEffect, useRef } from 'react'
import { FOLLOW_UP_API_ENABLED, getFollowUpScope, listFollowUps } from '../services/followUpService'
import { followUpNotification, formatFollowUpReminder, getDueFollowUpReminders } from '../utils/followUpReminders'

const POLL_MS = 15_000
const API_POLL_MS = 60_000
const DELIVERED_PREFIX = 'careerdock.follow-ups.reminders.delivered.'

function loadDelivered(scope, now) {
  try {
    const entries = JSON.parse(sessionStorage.getItem(DELIVERED_PREFIX + scope) ?? '[]')
    if (!Array.isArray(entries)) return new Map()
    return new Map(entries.filter(entry =>
      Array.isArray(entry) && typeof entry[0] === 'string'
      && Number.isFinite(entry[1]) && entry[1] > now,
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

// Visible, authenticated workspace only. A due date changes far less often
// than an interview time, so this polls less aggressively than its counterpart.
export function useFollowUpReminders({ user, enabled, paused, showToast }) {
  const identity = user?.email ?? user?.username
  const scope = enabled && user?.id != null && identity ? getFollowUpScope(user) : null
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
        // Always use the latest records: edits, deletes and completions must
        // take effect without reopening the Follow-ups page.
        const records = await (FOLLOW_UP_API_ENABLED
          ? listFollowUps(scope, { status: 'PENDING' })
          : listFollowUps(scope))
        if (!active || document.visibilityState === 'hidden') return

        const now = Date.now()
        let changed = false
        // Entries are kept until the alert they stand for can no longer fire:
        // the due moment for an advance notice, the end of the grace window for
        // the "it is time" alert.
        for (const [key, expiresAt] of delivered) {
          if (expiresAt <= now) {
            delivered.delete(key)
            changed = true
          }
        }
        const reminder = getDueFollowUpReminders(records, now)
          .find(item => !delivered.has(item.key))

        if (reminder) {
          // The second argument records the alert in the notification centre,
          // so the bell keeps it after the toast has gone.
          showToast(formatFollowUpReminder(reminder, now), followUpNotification(reminder, now))
          delivered.set(reminder.key, reminder.expiresAt)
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
    const timer = setInterval(check, FOLLOW_UP_API_ENABLED ? API_POLL_MS : POLL_MS)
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
