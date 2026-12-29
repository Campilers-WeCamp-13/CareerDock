import { useCallback, useRef, useState } from 'react'
import { LockKeyhole, Pencil } from 'lucide-react'
import PasswordInput from '../../auth/components/PasswordInput'
import FormField from '../../../shared/components/ui/FormField'
import { ApiError } from '../../../shared/api/client'
import {
  createSettingsValues,
  validateSettings,
  toSettingsPayload,
  SETTINGS_NO_CHANGES,
} from '../utils/settingsValidation'

export default function AccountProfile({ user, updateAccount, showToast }) {
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState(() => createSettingsValues(user))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [passwordVersion, setPasswordVersion] = useState(0)
  const savingRef = useRef(false)
  const returnFocusRef = useRef(false)
  const editEntry = useRef('fullName')
  const initialFocus = useRef(null)

  const focusName = useCallback(node => {
    if (node && initialFocus.current === 'fullName') {
      node.focus()
      initialFocus.current = null
    }
  }, [])

  const focusPassword = useCallback(node => {
    if (node && initialFocus.current === 'currentPassword') {
      node.focus()
      initialFocus.current = null
    }
  }, [])

  const restoreEditFocus = useCallback(node => {
    if (node && returnFocusRef.current && editEntry.current === 'fullName') {
      node.focus()
      returnFocusRef.current = false
    }
  }, [])

  const restorePasswordFocus = useCallback(node => {
    if (node && returnFocusRef.current && editEntry.current === 'currentPassword') {
      node.focus()
      returnFocusRef.current = false
    }
  }, [])

  function startEditing(field) {
    editEntry.current = field
    initialFocus.current = field
    setValues(createSettingsValues(user))
    setErrors({})
    setEditing(true)
  }

  function cancel() {
    if (savingRef.current) return
    returnFocusRef.current = true
    setEditing(false)
    setValues(createSettingsValues(user))
    setErrors({})
  }

  function changeField(event) {
    const { name, value } = event.target
    setValues(previous => ({ ...previous, [name]: value }))
    setErrors({})
  }

  async function submit(event) {
    event.preventDefault()
    if (savingRef.current) return

    const validation = validateSettings(values, user)
    setErrors(validation)
    if (Object.keys(validation).length) {
      const firstInvalid = ['fullName', 'currentPassword', 'newPassword', 'confirmPassword'].find(field => validation[field])
      if (firstInvalid) event.currentTarget.elements.namedItem(firstInvalid)?.focus()
      return
    }

    savingRef.current = true
    setSaving(true)
    try {
      const updated = await updateAccount(toSettingsPayload(values, user))
      setValues(createSettingsValues(updated))
      returnFocusRef.current = true
      setEditing(false)
      showToast('Account information updated.')
    } catch (error) {
      // Retain the name for retry, but never keep submitted secrets after a failed request.
      setValues(previous => ({ ...previous, currentPassword: '', newPassword: '', confirmPassword: '' }))
      setPasswordVersion(previous => previous + 1)
      if (error instanceof ApiError && error.code === 'NO_CHANGES') {
        setErrors({ form: SETTINGS_NO_CHANGES })
      } else if (error instanceof ApiError && error.code === 'VALIDATION_ERROR') {
        const fields = {}
        for (const field of ['fullName', 'currentPassword', 'newPassword', 'confirmPassword']) {
          if (error.fields[field]) fields[field] = field === 'currentPassword' && error.fields[field] === 'Current password is incorrect'
            ? 'Current password is incorrect.' : error.fields[field]
        }
        setErrors(Object.keys(fields).length ? fields : { form: 'Please check your account information and try again.' })
      } else if (error instanceof ApiError && error.code === 'MOCK_ACCOUNT_UNAVAILABLE') {
        setErrors({ form: 'This demo account is no longer in memory. Sign out and register a new demo account.' })
      } else {
        setErrors({ form: 'Something went wrong. Please try again later.' })
      }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <section className="card card-body settings-card" aria-labelledby="account-heading">
      <div className="settings-account-heading">
        <div>
          <h2 id="account-heading">Account</h2>
          <p className="subtitle">Your current signed-in profile.</p>
        </div>
        {!editing && (
          <button ref={restoreEditFocus} className="btn btn-secondary" type="button" onClick={() => startEditing('fullName')}>
            <Pencil size={16} aria-hidden="true" /> Edit profile
          </button>
        )}
      </div>

      {editing ? (
        <form className="settings-account-form" noValidate onSubmit={submit} aria-busy={saving}>
          {errors.form && <p className="banner-error" role="alert">{errors.form}</p>}
          <div className="form-grid">
            <FormField label="Full name" required error={errors.fullName}>
              {props => (
                <input
                  {...props}
                  ref={focusName}
                  name="fullName"
                  autoComplete="name"
                  value={values.fullName}
                  disabled={saving}
                  onChange={changeField}
                />
              )}
            </FormField>
            <FormField label="Email address">
              {props => <input {...props} value={user?.email ?? ''} readOnly />}
            </FormField>
          </div>
          <fieldset className="settings-password-group" key={passwordVersion}>
            <legend>Security — Change password</legend>
            <p className="subtitle" id="settings-password-hint">
              Leave all password fields blank to keep your current password. Use 8–72 characters with uppercase, lowercase, a number and a special character.
            </p>
            <div className="form-grid">
              <FormField label="Current password" error={errors.currentPassword}>
                {props => (
                  <PasswordInput
                    {...props}
                    ref={focusPassword}
                    name="currentPassword"
                    autoComplete="current-password"
                    value={values.currentPassword}
                    disabled={saving}
                    onChange={changeField}
                  />
                )}
              </FormField>
              <FormField label="New password" error={errors.newPassword}>
                {props => (
                  <PasswordInput
                    {...props}
                    aria-describedby={['settings-password-hint', props['aria-describedby']].filter(Boolean).join(' ')}
                    name="newPassword"
                    autoComplete="new-password"
                    value={values.newPassword}
                    disabled={saving}
                    onChange={changeField}
                  />
                )}
              </FormField>
              <FormField label="Confirm new password" error={errors.confirmPassword}>
                {props => (
                  <PasswordInput
                    {...props}
                    name="confirmPassword"
                    autoComplete="new-password"
                    value={values.confirmPassword}
                    disabled={saving}
                    onChange={changeField}
                  />
                )}
              </FormField>
            </div>
          </fieldset>
          <div className="settings-account-actions">
            <button className="btn btn-secondary" type="button" onClick={cancel} disabled={saving}>Cancel</button>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <dl className="settings-profile">
            <div>
              <dt>Full name</dt>
              <dd>{user?.fullName}</dd>
            </div>
            <div>
              <dt>Email address</dt>
              <dd>
                {user?.email ?? '—'}
                <span className="field-hint">Used to sign in. Cannot be changed here.</span>
              </dd>
            </div>
          </dl>
          <div className="settings-security-summary">
            <div>
              <h3>Security</h3>
              <p className="subtitle">Manage your account password.</p>
            </div>
            <button ref={restorePasswordFocus} className="btn btn-secondary" type="button"
              onClick={() => startEditing('currentPassword')}>
              <LockKeyhole size={16} aria-hidden="true" /> Change password
            </button>
          </div>
        </>
      )}
    </section>
  )
}
