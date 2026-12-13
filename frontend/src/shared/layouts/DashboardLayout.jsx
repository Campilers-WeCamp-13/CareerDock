
import {
  BriefcaseBusiness,
  SquareKanban,
  LogOut,
  X,
} from 'lucide-react'

import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'

import ThemeSwitch from './ThemeSwitch'
import { useAuth } from '../../features/auth/hooks/useAuth'

import './dashboard-auth.css'

export default function DashboardLayout() {
  const [toast, setToast] = useState(null)
  const { user, logout } = useAuth()

  function showToast(message) {
    setToast({ message })
  }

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
        </nav>

        <ThemeSwitch />

        <div className="sidebar-account">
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
                @{user?.username}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary sidebar-logout"
            onClick={logout}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <main className="content">
        <Outlet context={{ showToast }} />
      </main>

      {toast && (
        <div className="toast-region" role="status">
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
        </div>
      )}
    </div>
  )
}
