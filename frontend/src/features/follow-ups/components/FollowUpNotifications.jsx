import { useState } from 'react'
import { Bell } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatFollowUpReminder, getDueFollowUpReminders } from '../utils/followUpReminders'
import {
  loadReadReminders, markRemindersRead, readFollowUpNotifications, saveReadReminders,
} from '../utils/followUpNotifications'
import { followUpDetailPath } from '../utils/followUpRoutes'

// The reminders that are live right now, kept on the page instead of only in
// the toast: a toast lasts five seconds and is gone, and this is the page where
// the user acts on it. Read state is per browser (the contract puts it in the
// frontend), so it is a marker, not task data.
//
// Driven by every pending task, not by the filtered list: a reminder that
// disappeared because the user typed in the search box would be a missed one.
export default function FollowUpNotifications({ records, scope, now }) {
  const [read, setRead] = useState(() => loadReadReminders(scope, now))

  const reminders = getDueFollowUpReminders(records, now)
  const { items, unread } = readFollowUpNotifications(reminders, read)

  if (items.length === 0) return null

  // Expired markers are pruned here and when the page loads them, so no effect
  // has to reach back into state while rendering.
  function markRead(toMark) {
    const next = markRemindersRead(read, toMark, now)
    setRead(next)
    saveReadReminders(scope, next)
  }

  return (
    <section className="card follow-up-notifications" aria-labelledby="follow-up-notifications-title">
      <div className="follow-up-notifications-head">
        <Bell size={20} aria-hidden="true" />
        <div>
          <h2 id="follow-up-notifications-title">
            Reminders
            {unread > 0 && <span className="follow-up-notifications-count">{unread} new</span>}
          </h2>
          <p className="subtitle">
            {items.length} {items.length === 1 ? 'reminder is' : 'reminders are'} due now.
          </p>
        </div>
        {unread > 0 && (
          <button
            type="button"
            className="btn btn-secondary follow-up-notifications-read-all"
            onClick={() => markRead(items.filter(item => !item.read))}
          >
            Mark all as read
          </button>
        )}
      </div>
      <ul className="follow-up-notifications-list">
        {items.map(item => (
          <li key={item.key} className="follow-up-notification" data-read={item.read || undefined}>
            <span className="follow-up-notification-dot" aria-hidden="true" />
            <Link className="follow-up-notification-text" to={followUpDetailPath(item.id)}>
              {formatFollowUpReminder(item, now)}
            </Link>
            {!item.read && (
              <button
                type="button"
                className="follow-up-notification-read"
                aria-label={`Mark the reminder for ${item.title} as read`}
                onClick={() => markRead([item])}
              >
                Mark as read
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
