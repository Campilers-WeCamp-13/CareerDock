import { AlertTriangle, Bell, Check, Clock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useNotificationCenter } from './useNotificationCenter'
import './notifications.css'

// Where "View details" goes for each producer. A notification with no target,
// or one whose record has since been deleted, simply shows no link.
const TARGET_PATHS = {
  application: id => `/applications/${id}`,
  interview: id => `/interviews/${id}`,
  'follow-up': id => `/follow-ups/${id}`,
}

function targetPath(target) {
  const build = target?.kind ? TARGET_PATHS[target.kind] : null
  return build && target.id != null ? build(target.id) : null
}

// The prototype positions the panel with script on every scroll and resize.
// Anchoring it to the button instead keeps it in place with no measuring, and
// the toolbar is already at the top right of the content column.
export default function NotificationCenter({ scope }) {
  const { items, unread, markAllRead, markRead } = useNotificationCenter(scope)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const buttonRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return

    function onPointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) setOpen(false)
    }

    function onKeyDown(event) {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function openTarget(item) {
    const path = targetPath(item.target)
    markRead(item.id)
    setOpen(false)
    if (path) navigate(path)
  }

  return (
    <div className="notification-wrap" ref={wrapRef}>
      <button
        type="button"
        ref={buttonRef}
        className="notification-bell"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        onClick={() => setOpen(current => !current)}
      >
        <Bell size={19} aria-hidden="true" />
        {unread > 0 && (
          <span className="notification-count" aria-hidden="true">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <section className="notification-popover" aria-label="Notifications">
          <div className="notification-popover-head">
            <h2>Notifications</h2>
            <button
              type="button"
              className="icon-btn"
              onClick={markAllRead}
              disabled={unread === 0}
              aria-label="Mark all as read"
              title="Mark all as read"
            >
              <Check size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="notification-list">
            {items.length === 0 ? (
              <p className="notification-empty">You are all caught up.</p>
            ) : (
              items.map(item => {
                const warning = item.kind === 'warning'
                const Icon = warning ? AlertTriangle : Clock
                return (
                  <article
                    key={item.id}
                    className="notification-item"
                    data-unread={item.read ? undefined : true}
                    aria-label={item.title}
                  >
                    <span className="notification-symbol" data-tone={warning ? 'warning' : undefined} aria-hidden="true">
                      <Icon size={17} />
                    </span>

                    <div className="notification-copy">
                      <strong>{item.title}</strong>
                      <p>{item.body}</p>

                      <div className="notification-meta">
                        {item.meta && <small>{item.meta}</small>}
                        {targetPath(item.target) && (
                          <button
                            type="button"
                            className="inline-link"
                            onClick={() => openTarget(item)}
                          >
                            View details
                          </button>
                        )}
                      </div>
                    </div>

                    {!item.read && <span className="notification-unread" aria-label="Unread" />}
                  </article>
                )
              })
            )}
          </div>
        </section>
      )}
    </div>
  )
}
