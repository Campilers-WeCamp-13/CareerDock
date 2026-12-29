import {
  BriefcaseBusiness,
  LayoutDashboard,
  SquareKanban,
  CalendarDays,
  ChartNoAxesColumn,
  ListTodo,
  Settings,
  LogOut,
  X,
} from 'lucide-react'

import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import ThemeSwitch from './ThemeSwitch'

import { useAuth } from '../../features/auth/hooks/useAuth'
import { getUserIdentity } from '../../features/auth/utils/userIdentity'
import { useInterviewReminders } from '../../features/interviews/hooks/useInterviewReminders'
import { useFollowUpReminders } from '../../features/follow-ups/hooks/useFollowUpReminders'
import { useInactivityWarnings } from '../../features/applications/hooks/useInactivityWarnings'
import { useInactivityThreshold } from '../settings/useInactivityThreshold'
import { getNotificationSettings } from '../../features/settings/services/notificationSettingsService'
import { acceptServerInactivityThreshold, getNotificationPreferenceScope } from '../notifications/notificationPreferences'
import NotificationCenter from '../notifications/NotificationCenter'
import { addNotification, buildNotificationScope } from '../notifications/notificationStore'

import './dashboard-auth.css'

export default function DashboardLayout() {
  const [toast, setToast] = useState(null)

  const {
    user,
    isAuthenticated,
    logout,
    isLoggingOut,
    logoutError,
  } = useAuth()

  const active = isAuthenticated && !isLoggingOut && !logoutError
  const scope = active ? buildNotificationScope(user?.id, getUserIdentity(user)) : null

  const preferenceScope = active ? getNotificationPreferenceScope(user) : null
  const onSettingsPage = useLocation().pathname === '/settings'

  // Settings loads its own editable copy. On other authenticated pages,
  // hydrate the shared threshold from the API without depending on a visit
  // to Settings. Ignore responses after navigation or account changes.
  useEffect(() => {
    if (!preferenceScope?.startsWith('real:') || onSettingsPage) return
    let ignore = false
    getNotificationSettings().then(settings => {
      if (!ignore) acceptServerInactivityThreshold(preferenceScope, settings.inactivityThresholdDays)
    }).catch(() => {
      // Keep the last confirmed threshold (or the contract default).
      // Settings reports an unavailable endpoint and prevents pretend saves.
    })
    return () => { ignore = true }
  }, [preferenceScope, onSettingsPage])

  // Pages call this with a message alone; a reminder also passes the entry to
  // keep. One call site for both means the bell can never miss an alert that
  // was toasted, and the toast stays the only thing that interrupts.
  const showToast = useCallback((message, notification) => {
    if (notification) addNotification(scope, notification)
    setToast({ message })
  }, [scope])

  useInterviewReminders({
    user,
    enabled: active,
    paused: Boolean(toast),
    showToast,
  })

  useFollowUpReminders({
    user,
    enabled: active,
    paused: Boolean(toast),
    showToast,
  })

  // Inactivity warnings go straight to the bell, so a toast does not pause them.
  // One threshold for the whole session: the Settings page writes it, the poll
  // below measures against it, and the board reads it from the same store.
  const [thresholdDays] = useInactivityThreshold(scope)

  useInactivityWarnings({ scope, enabled: active, thresholdDays })

  useEffect(() => {
    if (!toast) return

    const timer = setTimeout(
      () => setToast(null),
      5000
    )

    return () => clearTimeout(timer)
  }, [toast])

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src="/logo-mark.png" alt="" />
          <span>CareerDock</span>
        </div>

        <nav aria-label="Main">
          <NavLink to="/workspace" className="nav-link" aria-label="My Workspace">
            <LayoutDashboard size={18} aria-hidden="true" />
            <span>My Workspace</span>
          </NavLink>
          <div className="sidebar-nav-group" role="group" aria-label="Applications">
            <p className="sidebar-nav-group-title" aria-hidden="true">APPLICATIONS</p>
            <NavLink
              to="/applications"
              className="nav-link"
              aria-label="Applications"
            >
              <BriefcaseBusiness
                size={18}
                aria-hidden="true"
              />
              <span>Applications</span>
            </NavLink>

            <NavLink
              to="/board"
              className="nav-link"
              aria-label="Kanban board"
            >
              <SquareKanban
                size={18}
                aria-hidden="true"
              />
              <span>Kanban board</span>
            </NavLink>
          </div>

          <div className="sidebar-nav-group" role="group" aria-label="Schedule">
            <p className="sidebar-nav-group-title" aria-hidden="true">SCHEDULE</p>
            <NavLink
              to="/interviews"
              className="nav-link"
              aria-label="Interviews"
            >
              <CalendarDays
                size={18}
                aria-hidden="true"
              />
              <span>Interviews</span>
            </NavLink>

          <NavLink
            to="/follow-ups"
            className="nav-link"
            aria-label="Follow-ups"
          >
            <ListTodo
              size={18}
              aria-hidden="true"
            />
            <span>Follow-ups</span>
          </NavLink>

          <NavLink
            to="/insights"
            className="nav-link"
            aria-label="Job search insights"
          >
            <ChartNoAxesColumn
              size={18}
              aria-hidden="true"
            />
            <span>Insights</span>
          </NavLink>
            <NavLink
              to="/follow-ups"
              className="nav-link"
              aria-label="Follow-ups"
            >
              <ListTodo
                size={18}
                aria-hidden="true"
              />
              <span>Follow-ups</span>
            </NavLink>
          </div>
        </nav>

        <div className="sidebar-account" role="group" aria-label="Account">
          <p className="sidebar-account-label" aria-hidden="true">Account</p>
          <div className="sidebar-user">
            <div
              className="sidebar-avatar"
              aria-hidden="true"
            >
              {user?.fullName?.charAt(0).toUpperCase()}
            </div>

            <div className="sidebar-user-info">
              <span className="sidebar-user-name">
                {user?.fullName}
              </span>

              <span className="sidebar-username">
                {user?.email ?? (user?.username ? '@' + user.username : '')}
              </span>
            </div>
          </div>

          <NavLink to="/settings" className="nav-link sidebar-settings" aria-label="Settings">
            <Settings size={18} aria-hidden="true" />
            <span>Settings</span>
          </NavLink>

          <button
            type="button"
            className="btn btn-secondary sidebar-logout"
            onClick={logout}
            disabled={isLoggingOut}
            aria-busy={Boolean(isLoggingOut)}
          >
            <LogOut size={18} aria-hidden="true" />

            <span>
              {isLoggingOut
                ? 'Logging out...'
                : 'Log out'}
            </span>
          </button>

          {logoutError && (
            <p
              className="sidebar-logout-error"
              role="alert"
            >
              {logoutError}
            </p>
          )}
        </div>
      </aside>

      <main className="content">
        <div className="dashboard-tools" role="group" aria-label="Workspace controls">
          <ThemeSwitch variant="icon" />
          {active && <NotificationCenter key={scope} scope={scope} />}
        </div>
        {isLoggingOut || logoutError ? (
          <div className="state" role="status">
            {isLoggingOut
              ? 'Signing out...'
              : 'Please retry logout to continue.'}
          </div>
        ) : (
          <>
            <Outlet context={{ showToast, notificationScope: scope }} />
          </>
        )}
      </main>

      <div className="toast-region" role="status">
        {toast && (
          <div className="toast">
            <span>{toast.message}</span>

            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
