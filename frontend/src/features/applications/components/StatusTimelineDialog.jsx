import { useLayoutEffect, useRef, useState } from 'react'
import { updateApplication } from '../services/applicationService'
import { TIMELINE_STAGES } from '../utils/statusTimeline'
import { toTimelinePayload, validateTimelineDates } from '../utils/applicationValidation'
import { todayISO } from '../../../shared/utils/dateHelpers'
import Dialog from '../../../shared/components/ui/Dialog'
import FormField from '../../../shared/components/ui/FormField'

// Each stage of the timeline is one date field. The labels come from the same
// list the timeline itself renders, so the two can never drift apart.
const FIELDS = TIMELINE_STAGES.map(({ label, field }) => ({
  label: `${label} date`,
  name: field,
  // Only the applied date is required; a milestone may legitimately be empty.
  required: field === 'appliedDate',
}))

function initialValues(application) {
  return Object.fromEntries(FIELDS.map(({ name }) => [name, application?.[name] ?? '']))
}

// Corrects the timeline dates on their own, for when the automatic fill got a
// date wrong. Everything else about the application is left untouched.
export default function StatusTimelineDialog({ application, onClose, onSaved }) {
  const [values, setValues] = useState(() => initialValues(application))
  const [errors, setErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const formRef = useRef(null)
  const focusFirstError = useRef(false)

  useLayoutEffect(() => {
    if (!focusFirstError.current) return
    focusFirstError.current = false
    formRef.current.querySelector('[aria-invalid="true"]')?.focus()
  })

  function showErrors(fieldErrors) {
    focusFirstError.current = true
    setErrors(fieldErrors)
  }

  function handleChange({ target: { name, value } }) {
    setValues(current => ({ ...current, [name]: value }))
    setErrors(current => ({ ...current, [name]: undefined }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) return
    setSaveError('')

    const fieldErrors = validateTimelineDates(values)
    if (Object.keys(fieldErrors).length > 0) {
      showErrors(fieldErrors)
      return
    }

    setSaving(true)
    try {
      const saved = await updateApplication(application.id, toTimelinePayload(values))
      onSaved(saved)
    } catch (error) {
      if (error.fields && Object.keys(error.fields).length > 0) showErrors(error.fields)
      else setSaveError('We could not save these dates. Please try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog title="Edit status timeline" size="dialog-small" onClose={onClose}>
      <form className="dialog-form" ref={formRef} onSubmit={handleSubmit} noValidate>
        <div className="dialog-body">
          {saveError && (
            <p className="banner-error" role="alert">
              {saveError}
            </p>
          )}
          <p className="field-hint timeline-dialog-hint">
            Correct a date the status change filled in wrongly, or clear a stage you have not
            reached yet. The status itself does not change.
          </p>
          <div className="form-grid timeline-dialog-grid">
            {FIELDS.map(({ label, name, required }, index) => (
              <FormField key={name} label={label} required={required} error={errors[name]}>
                {field => (
                  <input
                    {...field}
                    type="date"
                    name={name}
                    value={values[name]}
                    onChange={handleChange}
                    max={name === 'appliedDate' ? todayISO() : undefined}
                    data-autofocus={index === 0 || undefined}
                  />
                )}
              </FormField>
            ))}
          </div>
        </div>
        <footer className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save dates'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
