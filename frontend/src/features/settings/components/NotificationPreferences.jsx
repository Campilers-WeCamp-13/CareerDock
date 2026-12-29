import { useEffect, useId, useRef, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import {
  acceptServerInactivityThreshold,
  getMockInterviewEmailEnabled,
  getNotificationPreferenceScope,
  INACTIVITY_THRESHOLD_ERROR,
  parseInactivityThreshold,
  saveInactivityThreshold,
  saveMockInterviewEmailEnabled,
} from '../../../shared/notifications/notificationPreferences'
import { useInactivityThreshold } from '../../../shared/notifications/useInactivityThreshold'

import { getNotificationSettings, updateNotificationSettings } from '../services/notificationSettingsService'

export default function NotificationPreferences({ user, showToast }) {
  const scope = getNotificationPreferenceScope(user)
  const isReal = scope?.startsWith('real:') ?? false
  const savedDays = useInactivityThreshold(user)
  const [serverSettings, setServerSettings] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [mockEmail, setMockEmail] = useState(() => getMockInterviewEmailEnabled(scope))
  const [retry, setRetry] = useState(0)
  const active = useRef(false)
  const emailEnabled = isReal ? serverSettings?.interviewEmailEnabled ?? true : mockEmail
  const controlsDisabled = !scope || busy || (isReal && !serverSettings)

  useEffect(() => {
    active.current = true
    let ignore = false
    if (isReal) {
      getNotificationSettings().then(settings => {
        if (ignore) return
        acceptServerInactivityThreshold(scope, settings.inactivityThresholdDays)
        setServerSettings(settings)
        setLoadError('')
      }).catch(() => {
        if (!ignore) setLoadError('Notification settings are currently unavailable. Please try again.')
      })
    }
    return () => { ignore = true; active.current = false }
  }, [scope, isReal, retry])
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  const headingId = useId()
  const errorId = useId()
  const value = draft ?? String(savedDays)

  async function handleSave(event) {
    event.preventDefault()
    if (controlsDisabled) return
    const days = parseInactivityThreshold(value)
    if (days === null) {
      setError(INACTIVITY_THRESHOLD_ERROR)
      showToast(INACTIVITY_THRESHOLD_ERROR)
      inputRef.current?.focus()
      return
    }
    if (isReal) {
      setBusy(true)
      try {
        const settings = await updateNotificationSettings({ inactivityThresholdDays: days })
        if (!active.current) return
        acceptServerInactivityThreshold(scope, settings.inactivityThresholdDays)
        setServerSettings(settings)
        setDraft(null)
        setError('')
        const saved = settings.inactivityThresholdDays
        showToast(`Application inactivity warning set to ${saved} ${saved === 1 ? 'day' : 'days'}.`)
      } catch (reason) {
        if (active.current) setError(reason?.fields?.inactivityThresholdDays ?? 'Could not save your notification preference. Please try again.')
      } finally {
        if (active.current) setBusy(false)
      }
      return
    }
    if (!saveInactivityThreshold(scope, days)) {
      setError('Could not save your notification preference. Please try again.')
      return
    }
    setDraft(null)
    setError('')
    showToast(`Application inactivity warning set to ${days} ${days === 1 ? 'day' : 'days'}.`)
  }

  async function handleEmailChange(event) {
    if (controlsDisabled) return
    const enabled = event.target.checked
    setEmailError('')
    if (!isReal) {
      if (!saveMockInterviewEmailEnabled(scope, enabled)) {
        setEmailError('Could not save your notification preference. Please try again.')
        return
      }
      setMockEmail(enabled)
      showToast(`Email notifications for interviews ${enabled ? 'enabled' : 'disabled'}.`)
      return
    }
    setBusy(true)
    try {
      const settings = await updateNotificationSettings({ interviewEmailEnabled: enabled })
      if (!active.current) return
      acceptServerInactivityThreshold(scope, settings.inactivityThresholdDays)
      setServerSettings(settings)
      showToast(`Email notifications for interviews ${settings.interviewEmailEnabled ? 'enabled' : 'disabled'}.`)
    } catch (reason) {
      if (active.current) setEmailError(reason?.fields?.interviewEmailEnabled ?? 'Could not save your notification preference. Please try again.')
    } finally {
      if (active.current) setBusy(false)
    }
  }

  return (
    <section className="card card-body settings-card notification-preferences" aria-labelledby={headingId}>
      <h2 id={headingId}>Notification preferences</h2>
      <p className="subtitle">Get an alert when an application has not received a status update for a period you choose.</p>

      {isReal && !serverSettings && (
        loadError
          ? <div><p role="alert" className="field-error">{loadError}</p><button type="button" className="btn btn-secondary" onClick={() => { setLoadError(''); setRetry(n => n + 1) }}>Retry</button></div>
          : <p role="status" className="subtitle">Loading notification preferences…</p>
      )}
      <form className="settings-warning-form" onSubmit={handleSave} noValidate>
        <div className="settings-warning-copy">
          <strong>Alert me when an application is inactive for</strong>
          <p className="subtitle">CareerDock checks the last application status update. This is an inactivity warning, not an automatic rejection decision.</p>
        </div>
        <div className="field settings-warning-threshold">
          <div className="settings-warning-controls">
            <input
              ref={inputRef}
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              step={1}
              aria-label="Inactivity threshold in days"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              value={value}
              disabled={controlsDisabled}
              onChange={event => {
                setDraft(event.target.value)
                setError('')
              }}
            />
            <span>days</span>
            <button type="submit" className="btn btn-primary" disabled={controlsDisabled}>Save</button>
          </div>
          {error && <p id={errorId} className="field-error" role="alert">{error}</p>}
        </div>
      </form>

      <div className="settings-email-preference">
        <div>
          <strong>Email notifications for interviews</strong>
          <p className="subtitle">Receive email reminders for upcoming scheduled interviews based on each interview's configured reminder timing.</p>
          {emailError && <p className="field-error" role="alert">{emailError}</p>}
        </div>
        <div className="settings-email-control">
          <span>{isReal && !serverSettings ? "—" : emailEnabled ? "On" : "Off"}</span>
          <label className="settings-email-switch">
            <input type="checkbox" role="switch" aria-label="Email notifications for interviews"
              checked={emailEnabled} disabled={controlsDisabled} onChange={handleEmailChange} />
            <span aria-hidden="true" className="settings-email-track" />
          </label>
        </div>
      </div>

      {(!isReal || serverSettings) && <div className="settings-warning-preview">
        <TriangleAlert size={20} aria-hidden="true" />
        <div>
          <strong>Example notification</strong>
          <p>“Software Engineer at ABC Company has had no status update for {savedDays} {savedDays === 1 ? 'day' : 'days'}. Review its status.”</p>
        </div>
      </div>}
    </section>
  )
}
