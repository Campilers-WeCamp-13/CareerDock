import { AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import { buildAccountScope } from '../../../shared/account/accountScope'
import {
  MAX_INACTIVITY_THRESHOLD_DAYS,
  MIN_INACTIVITY_THRESHOLD_DAYS,
  isInactivityThresholdInput,
} from '../../../shared/settings/inactivityThreshold'
import { useInactivityThreshold } from '../../../shared/settings/useInactivityThreshold'
import { getUserIdentity } from '../../auth/utils/userIdentity'

// Where the Kanban board's "Configure threshold" link lands (AC-KANB-02). The
// board marks an open application as awaiting an update once it has gone this
// many days without a recorded status change, and the notification poll
// measures against the same number.
//
// Stored per browser, like the bell's read state: the contract agrees a
// settings endpoint but does not serve one yet (docs/api.md), so there is
// nothing to send and nothing to wait for.
const dayText = days => `${days} ${days === 1 ? 'day' : 'days'}`

export default function InactivityThresholdSetting({ user }) {
  const scope = buildAccountScope(user?.id, getUserIdentity(user))
  const [days, setDays] = useInactivityThreshold(scope)
  const [draft, setDraft] = useState(String(days))
  const [saved, setSaved] = useState(days)
  const [error, setError] = useState('')

  // The input follows the stored value whenever that changes under it -- a
  // second tab, or this one after a save -- but never while it is only being
  // typed in. Adjusting during render rather than in an effect keeps the field
  // and the example below from disagreeing for a frame.
  if (saved !== days) {
    setSaved(days)
    setDraft(String(days))
    setError('')
  }

  function save(event) {
    event.preventDefault()
    if (!isInactivityThresholdInput(draft)) {
      setError(`Enter a whole number between ${MIN_INACTIVITY_THRESHOLD_DAYS} and `
        + `${MAX_INACTIVITY_THRESHOLD_DAYS} days.`)
      return
    }
    setError('')
    setDays(draft)
  }

  return (
    <section className="card card-body settings-card" aria-labelledby="inactivity-heading">
      <h2 id="inactivity-heading">Notifications</h2>
      <p className="subtitle">
        Get an alert when an application has had no status update for a period you choose.
      </p>

      <form className="threshold-form" onSubmit={save} noValidate>
        <label htmlFor="inactivity-threshold">Alert me when an application is inactive for</label>
        <div className="threshold-row">
          <input
            id="inactivity-threshold"
            type="number"
            inputMode="numeric"
            min={MIN_INACTIVITY_THRESHOLD_DAYS}
            max={MAX_INACTIVITY_THRESHOLD_DAYS}
            value={draft}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'inactivity-threshold-error' : 'inactivity-threshold-note'}
            onChange={event => setDraft(event.target.value)}
          />
          <span>days</span>
          <button type="submit" className="btn btn-primary">Save</button>
        </div>
        {error
          ? <p className="field-error" id="inactivity-threshold-error" role="alert">{error}</p>
          : (
            <p className="subtitle" id="inactivity-threshold-note">
              CareerDock reads the last recorded status change. This is an inactivity
              warning, not a rejection.
            </p>
          )}
      </form>

      <p className="threshold-preview">
        <AlertTriangle size={16} aria-hidden="true" />
        <span>
          <b>Example alert</b> Software Engineer at ABC Company has no recorded status
          change for {dayText(days)}.
        </span>
      </p>
    </section>
  )
}
