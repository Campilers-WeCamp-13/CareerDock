import { useOutletContext } from 'react-router-dom'
import AccountProfile from '../components/AccountProfile'
import InactivityThresholdSetting from '../components/InactivityThresholdSetting'
import { useAuth } from '../../auth/hooks/useAuth'
import ThemeSwitch from '../../../shared/layouts/ThemeSwitch'

import '../styles/settings.css'

export default function UserSettingsPage() {
  const { user, updateAccount } = useAuth()
  const { showToast } = useOutletContext()

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Preferences</p>
          <h1>Settings</h1>
          <p className="subtitle">Manage your CareerDock account preferences.</p>
        </div>
      </header>

      <section className="card card-body settings-card" aria-labelledby="appearance-heading">
        <h2 id="appearance-heading">Appearance</h2>
        <p className="subtitle">Choose how CareerDock looks on this device.</p>
        <ThemeSwitch variant="appearance" />
      </section>

      <InactivityThresholdSetting key={`threshold-${user?.id}`} user={user} />

      <AccountProfile key={user?.id} user={user} updateAccount={updateAccount} showToast={showToast} />
    </>
  )
}
