import { useOutletContext } from 'react-router-dom'
import AccountProfile from '../components/AccountProfile'
import NotificationPreferences from '../components/NotificationPreferences'
import { getNotificationPreferenceScope } from '../../../shared/notifications/notificationPreferences'
import { useAuth } from '../../auth/hooks/useAuth'

import '../styles/settings.css'

export default function UserSettingsPage() {
  const { user, updateAccount } = useAuth()
  const { showToast } = useOutletContext()

  return (
    <div className="settings-page">
      <header className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="subtitle">Manage your CareerDock account preferences.</p>
        </div>
      </header>

      <AccountProfile key={user?.id} user={user} updateAccount={updateAccount} showToast={showToast} />
      <NotificationPreferences key={getNotificationPreferenceScope(user)} user={user} showToast={showToast} />
    </div>
  )
}
