import { useId, useLayoutEffect, useRef, useState } from 'react'

import Dialog from '../../../shared/components/ui/Dialog'
import FormField from '../../../shared/components/ui/FormField'
import {
  INTERVIEW_COLORS,
  INTERVIEW_DURATIONS,
  INTERVIEW_REMINDERS,
  INTERVIEW_STATUSES,
  INTERVIEW_TYPES,
  TIME_FORMATS,
} from '../interviewConstants'
import { formatInterviewTime, parseInterviewTime } from '../utils/interviewDateTime'
import { getInterviewFormValues, toInterviewDraft } from '../utils/interviewFormValues'
import { validateInterview } from '../utils/interviewValidation'
import '../styles/interview-form.css'
import '../styles/interview-colors.css'

const renderOptions = options => options.map(({ value, label }) => (
  <option key={value} value={value}>{label}</option>
))

const scheduleFields = ['interviewDate', 'interviewTime', 'timeFormat', 'durationMinutes', 'status']

const meetingPlaceholder = {
  ONLINE: 'https://meet.google.com/xxx-xxxx-xxx',
  ON_SITE: 'Enter office address or venue',
  PHONE: 'Enter phone contact details',
}

// Mount a fresh dialog for each Create/Edit action. The parent provides the
// complete application/interview lists and an async save callback; the form
// owns only the unsaved draft. onSave(draft, id) receives null for Create.
export default function InterviewFormDialog({
  interview = null,
  prefill,
  applications = [],
  interviews = [],
  onSave,
  onClose,
  onDelete,
}) {
  const [values, setValues] = useState(() => getInterviewFormValues(interview, prefill))
  const [errors, setErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const pendingRef = useRef(false)
  const formRef = useRef(null)
  const focusFirstError = useRef(false)
  const colorErrorId = useId()
  const isEdit = interview !== null

  useLayoutEffect(() => {
    if (!focusFirstError.current) return
    focusFirstError.current = false
    formRef.current.querySelector('[aria-invalid="true"]')?.focus()
  }, [errors, saving])

  function showErrors(fieldErrors) {
    focusFirstError.current = true
    setErrors(fieldErrors)
  }

  function handleChange({ target: { name, value } }) {
    if (pendingRef.current) return

    setValues(current => {
      if (name !== 'timeFormat') return { ...current, [name]: value }

      const canonical = parseInterviewTime(current.interviewTime, current.timeFormat)

      // Changing the format must preserve the instant, e.g. 14:30 -> 2:30 PM.
      // Keep an invalid draft visible so the user can correct it.
      return {
        ...current,
        timeFormat: value,
        interviewTime: canonical === null
          ? current.interviewTime
          : formatInterviewTime(canonical, value),
      }
    })

    setErrors(current => {
      const next = { ...current }
      delete next[name]
      if (name === 'type') delete next.meetingLink
      if (scheduleFields.includes(name)) {
        delete next.interviewTime
        delete next.durationMinutes
      }
      return next
    })
    setSaveError('')
  }

  function closeDialog() {
    if (!pendingRef.current) onClose()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (pendingRef.current) return

    setSaveError('')
    const fieldErrors = validateInterview(values, {
      applications,
      interviews,
      mode: isEdit ? 'edit' : 'create',
      editingId: interview?.id ?? null,
    })

    if (Object.keys(fieldErrors).length) {
      showErrors(fieldErrors)
      return
    }

    setErrors({})
    pendingRef.current = true
    setSaving(true)

    try {
      await onSave(toInterviewDraft(values, applications), interview?.id ?? null)
    } catch (error) {
      // The future service layer maps backend field names to form field names.
      if (error?.fields && Object.keys(error.fields).length) {
        const knownErrors = {}
        for (const [field, message] of Object.entries(error.fields)) {
          if (Object.hasOwn(values, field) || field === 'form') knownErrors[field] = message
        }
        if (Object.keys(knownErrors).length) showErrors(knownErrors)
        else setSaveError('We could not save this interview. Please try again.')
      } else {
        setSaveError('We could not save this interview. Please try again.')
      }
      return
    } finally {
      pendingRef.current = false
      setSaving(false)
    }

    onClose()
  }

  const control = name => ({
    name,
    value: values[name],
    onChange: handleChange,
    disabled: saving,
  })

  return (
    <Dialog
      title={isEdit ? 'Edit interview' : 'Add interview'}
      onClose={closeDialog}
    >
      <form
        className="dialog-form interview-form"
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        aria-busy={saving}
      >
        <div className="dialog-body form-grid">
          {(errors.form || saveError) && (
            <p className="banner-error span-2" role="alert">{errors.form || saveError}</p>
          )}
          <FormField label="Application" required className="span-2" error={errors.applicationId}>
            {field => (
              <select {...field} {...control('applicationId')} data-autofocus>
                <option value="">Select an application</option>
                {applications.map(application => (
                  <option key={application.id} value={String(application.id)}>
                    {application.companyName} — {application.jobTitle}
                  </option>
                ))}
              </select>
            )}
          </FormField>

          <FormField label="Interview round" required error={errors.round}>
            {field => <input {...field} {...control('round')} placeholder="e.g. HR Interview" />}
          </FormField>
          <FormField label="Interview type" required error={errors.type}>
            {field => (
              <select {...field} {...control('type')}>
                <option value="">Select interview type</option>
                {renderOptions(INTERVIEW_TYPES)}
              </select>
            )}
          </FormField>

          <FormField label="Interview date" required className="span-2" error={errors.interviewDate}>
            {field => <input {...field} {...control('interviewDate')} type="date" />}
          </FormField>
          <FormField label="Interview time" hint="(GMT+7)" required error={errors.interviewTime}>
            {field => (
              <input
                {...field}
                {...control('interviewTime')}
                placeholder={values.timeFormat === '12h' ? 'e.g. 2:30 PM' : 'e.g. 14:30'}
                autoComplete="off"
              />
            )}
          </FormField>
          <FormField label="Time format" required error={errors.timeFormat}>
            {field => (
              <select {...field} {...control('timeFormat')}>
                {renderOptions(TIME_FORMATS)}
              </select>
            )}
          </FormField>
          <FormField label="Duration" required error={errors.durationMinutes}>
            {field => (
              <select {...field} {...control('durationMinutes')}>
                <option value="">Select duration</option>
                {INTERVIEW_DURATIONS.map(duration => (
                  <option key={duration} value={String(duration)}>{duration} minutes</option>
                ))}
              </select>
            )}
          </FormField>

          <FormField label="Reminder" required error={errors.reminderMinutes}>
            {field => (
              <select {...field} {...control('reminderMinutes')}>
                {renderOptions(INTERVIEW_REMINDERS)}
              </select>
            )}
          </FormField>

          <fieldset className="interview-color-field span-2">
            <legend>Calendar color</legend>
            <div className="interview-color-options">
              {INTERVIEW_COLORS.map(({ value, label }) => (
                <label key={value} className="interview-color-option">
                  <input
                    type="radio"
                    name="color"
                    value={value}
                    checked={values.color === value}
                    onChange={handleChange}
                    disabled={saving}
                    aria-invalid={errors.color ? true : undefined}
                    aria-describedby={errors.color ? colorErrorId : undefined}
                  />
                  <span className="interview-color-swatch" data-color={value} aria-hidden="true" />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            {errors.color && <p id={colorErrorId} className="field-error">{errors.color}</p>}
          </fieldset>
          <FormField
            label="Meeting Link / Location"
            className="span-2"
            required={values.type === 'ONLINE' || values.type === 'ON_SITE'}
            error={errors.meetingLink}
          >
            {field => (
              <input
                {...field}
                {...control('meetingLink')}
                inputMode={values.type === 'ONLINE' ? 'url' : 'text'}
                placeholder={meetingPlaceholder[values.type] ?? 'Meeting URL or meeting location/details'}
              />
            )}
          </FormField>

          <FormField label="Skills to prepare" hint="(max 20 skills)" className="span-2" error={errors.skills}>
            {field => (
              <input {...field} {...control('skills')} placeholder="Separate skills with commas" />
            )}
          </FormField>
          <FormField label="Interview notes" className="span-2" error={errors.notes}>
            {field => (
              <>
                <textarea
                  {...field}
                  {...control('notes')}
                  rows={3}
                  placeholder="Preparation notes and discussion points"
                />
                <span className="counter">{values.notes.length} / 3000</span>
              </>
            )}
          </FormField>
          <FormField label="Lessons learned" className="span-2" error={errors.lessons}>
            {field => (
              <>
                <textarea
                  {...field}
                  {...control('lessons')}
                  rows={3}
                  placeholder="What went well and what to improve"
                />
                <span className="counter">{values.lessons.length} / 3000</span>
              </>
            )}
          </FormField>
          <FormField label="Interview status" required className="span-2" error={errors.status}>
            {field => (
              <select {...field} {...control('status')}>
                {renderOptions(INTERVIEW_STATUSES)}
              </select>
            )}
          </FormField>
        </div>
        <footer className="dialog-foot">
          {isEdit && onDelete && (
            <button
              type="button"
              className="btn btn-danger interview-form-delete"
              disabled={saving}
              onClick={() => { if (!pendingRef.current) onDelete(interview) }}
            >
              Delete interview
            </button>
          )}
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={closeDialog}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save interview'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
