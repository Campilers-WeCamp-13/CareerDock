import { useRef, useState } from 'react'
import Dialog from '../../../shared/components/ui/Dialog'
import FormField from '../../../shared/components/ui/FormField'
import { ApiError } from '../../../shared/api/client'
import {
  FOLLOW_UP_DESCRIPTION_MAX,
  FOLLOW_UP_REMINDERS,
  FOLLOW_UP_STATUSES,
  FOLLOW_UP_TIME_FORMATS,
  FOLLOW_UP_TITLE_MAX,
  NO_FOLLOW_UP_REMINDER,
} from '../followUpConstants'
import { FOLLOWUP_REMINDER_API_READY } from '../services/followUpApi'
import { getFollowUpFormValues, toFollowUpDraft } from '../utils/followUpFormValues'
import { parseFollowUpTime } from '../utils/followUpDates'
import { validateFollowUp } from '../utils/followUpValidation'
import { followUpApplicationLabel } from '../utils/followUpRecords'

import '../styles/follow-up-form.css'

export default function FollowUpFormDialog({
  followUp = null, prefill, applications = [], onSave, onClose, onDelete,
}) {
  const [values, setValues] = useState(() => getFollowUpFormValues(followUp, prefill))
  const [errors, setErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const pendingRef = useRef(false)
  const isEdit = followUp !== null
  // Half-typed input is not an appointment yet, so it is not announced as one.
  const dueTimeText = parseFollowUpTime(values.dueTime, values.timeFormat)
    ? values.dueTime.trim()
    : ''

  function closeDialog() {
    if (!pendingRef.current) onClose()
  }

  function update(field, value) {
    setValues(current => ({ ...current, [field]: value }))
    setErrors(current => ({ ...current, [field]: undefined }))
    setSaveError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (pendingRef.current) return

    const found = validateFollowUp(values, { applications })
    if (Object.keys(found).length) {
      setErrors(found)
      return
    }

    pendingRef.current = true
    setSaving(true)
    setSaveError('')

    try {
      await onSave(toFollowUpDraft(values), isEdit ? followUp.id : null)
    } catch (error) {
      // Field errors from the API win over the local message for that field.
      if (error instanceof ApiError && Object.keys(error.fields ?? {}).length) {
        setErrors(error.fields)
        setSaveError(error.message)
      } else {
        setSaveError(error?.status === 404
          ? 'This follow-up no longer exists. Close this dialog and reload the page.'
          : 'We could not save this follow-up. Please try again.')
      }
      return
    } finally {
      pendingRef.current = false
      setSaving(false)
    }

    onClose()
  }

  return (
    <Dialog title={isEdit ? 'Edit follow-up' : 'Add follow-up'} onClose={closeDialog}>
      <form className="dialog-form follow-up-form" onSubmit={handleSubmit} noValidate>
        <div className="dialog-body form-grid">
          {saveError && <p className="banner-error span-2" role="alert">{saveError}</p>}

          <FormField label="Application" required className="span-2" error={errors.applicationId}>
            {props => (
              <select
                {...props}
                data-autofocus
                value={values.applicationId}
                onChange={event => update('applicationId', event.target.value)}
              >
                <option value="">Select an application</option>
                {applications.map(application => (
                  <option key={application.id} value={String(application.id)}>
                    {followUpApplicationLabel(application)}
                  </option>
                ))}
              </select>
            )}
          </FormField>

          <FormField label="Task title" required className="span-2" error={errors.title}>
            {props => (
              <input
                {...props}
                type="text"
                maxLength={FOLLOW_UP_TITLE_MAX}
                placeholder="Follow up with the recruiter"
                value={values.title}
                onChange={event => update('title', event.target.value)}
              />
            )}
          </FormField>

          <FormField label="Due date" required error={errors.dueDate}>
            {props => (
              <input
                {...props}
                type="date"
                value={values.dueDate}
                onChange={event => update('dueDate', event.target.value)}
              />
            )}
          </FormField>

          <FormField label="Due time" required hint="(GMT+7)" error={errors.dueTime}>
            {props => (
              <input
                {...props}
                type="text"
                autoComplete="off"
                placeholder={values.timeFormat === '12h' ? 'e.g. 2:30 PM' : 'e.g. 14:30'}
                value={values.dueTime}
                onChange={event => update('dueTime', event.target.value)}
              />
            )}
          </FormField>

          <FormField label="Time format" required error={errors.timeFormat}>
            {props => (
              <select
                {...props}
                value={values.timeFormat}
                onChange={event => update('timeFormat', event.target.value)}
              >
                {FOLLOW_UP_TIME_FORMATS.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            )}
          </FormField>

          <FormField label="Status" required error={errors.status}>
            {props => (
              <select
                {...props}
                value={values.status}
                onChange={event => update('status', event.target.value)}
              >
                {FOLLOW_UP_STATUSES.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            )}
          </FormField>

          <FormField
            label="Reminder"
            className="span-2"
            hint={FOLLOWUP_REMINDER_API_READY ? undefined : '(saved on this browser only)'}
            error={errors.reminderMinutes}
          >
            {props => (
              <>
                <select
                  {...props}
                  value={values.reminderMinutes}
                  onChange={event => update('reminderMinutes', event.target.value)}
                >
                  {FOLLOW_UP_REMINDERS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                {dueTimeText && values.reminderMinutes !== NO_FOLLOW_UP_REMINDER && (
                  <span className="field-hint">
                    You are also alerted at {dueTimeText}, when the task is due.
                  </span>
                )}
              </>
            )}
          </FormField>

          <FormField label="Description" className="span-2" error={errors.description}>
            {props => (
              <>
                <textarea
                  {...props}
                  rows={4}
                  maxLength={FOLLOW_UP_DESCRIPTION_MAX}
                  placeholder="What do you need to do?"
                  value={values.description}
                  onChange={event => update('description', event.target.value)}
                />
                <span className="counter">
                  {values.description.length} / {FOLLOW_UP_DESCRIPTION_MAX}
                </span>
              </>
            )}
          </FormField>
        </div>

        <footer className="dialog-foot">
          {isEdit && onDelete && (
            <button
              type="button"
              className="btn btn-danger follow-up-form-delete"
              disabled={saving}
              onClick={() => onDelete(followUp)}
            >
              Delete
            </button>
          )}
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={closeDialog}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add follow-up'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
