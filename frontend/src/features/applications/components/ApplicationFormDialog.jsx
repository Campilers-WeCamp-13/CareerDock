import { useLayoutEffect, useRef, useState } from 'react'
import { createApplication, updateApplication } from '../services/applicationService'
import { CURRENCIES, PLATFORM_CHOICES, STATUSES } from '../constants'
import { todayISO } from '../../../shared/utils/dateHelpers'
import { platformChoice } from '../utils/platform'
import { toApplicationPayload, validateApplication } from '../utils/applicationValidation'
import Dialog from '../../../shared/components/ui/Dialog'
import FormField from '../../../shared/components/ui/FormField'

function initialValues(application) {
  return {
    companyName: application?.companyName ?? '',
    jobTitle: application?.jobTitle ?? '',
    platform: application ? platformChoice(application) : 'LINKEDIN',
    platformOtherName: application?.platformOtherName ?? '',
    jobUrl: application?.jobUrl ?? '',
    appliedDate: application?.appliedDate ?? todayISO(),
    status: application?.status ?? 'APPLIED',
    location: application?.location ?? '',
    salary: String(application?.salary ?? ''),
    salaryCurrency: application?.salaryCurrency ?? '',
    notes: application?.notes ?? '',
    // Status timeline dates (F04). Empty string means "no date": the payload
    // turns it into null, which clears the stage.
    inProgressDate: application?.inProgressDate ?? '',
    interviewDate: application?.interviewDate ?? '',
    offerDate: application?.offerDate ?? '',
  }
}

const toOptions = (options) =>
  options.map(({ value, label }) => (
    <option key={value} value={value}>
      {label}
    </option>
  ))

// Pass `application` to edit it, leave it out to create a new one.
export default function ApplicationFormDialog({ application, onClose, onSaved }) {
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
    const changes = { [name]: value }
    if (name === 'salary' && value === '') changes.salaryCurrency = ''
    setValues((current) => ({ ...current, ...changes }))

    const fixed = { [name]: undefined }
    if (name === 'salary') fixed.salaryCurrency = undefined
    if (name === 'platform') fixed.platformOtherName = undefined
    setErrors((current) => ({ ...current, ...fixed }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) return
    setSaveError('')

    const fieldErrors = validateApplication(values)
    if (Object.keys(fieldErrors).length > 0) {
      showErrors(fieldErrors)
      return
    }

    setSaving(true)
    try {
      const payload = toApplicationPayload(values)
      const saved = application
        ? await updateApplication(application.id, payload)
        : await createApplication(payload)
      onSaved(saved)
    } catch (error) {
      if (error.fields && Object.keys(error.fields).length > 0) showErrors(error.fields)
      else setSaveError('We could not save this application. Please try again.')
      setSaving(false)
    }
  }

  const control = (name) => ({ name, value: values[name], onChange: handleChange })

  return (
    <Dialog title={application ? 'Edit application' : 'Add application'} onClose={onClose}>
      <form className="dialog-form" ref={formRef} onSubmit={handleSubmit} noValidate>
        <div className="dialog-body form-grid">
          {saveError && (
            <p className="banner-error span-2" role="alert">
              {saveError}
            </p>
          )}
          <FormField label="Company name" required error={errors.companyName}>
            {(field) => (
              <input
                {...field}
                {...control('companyName')}
                data-autofocus
                placeholder="e.g. Acme Vietnam"
              />
            )}
          </FormField>
          <FormField label="Job title" required error={errors.jobTitle}>
            {(field) => (
              <input {...field} {...control('jobTitle')} placeholder="e.g. Business Analyst" />
            )}
          </FormField>
          <FormField label="Platform" required error={errors.platform}>
            {(field) => (
              <select {...field} {...control('platform')}>
                {toOptions(PLATFORM_CHOICES)}
              </select>
            )}
          </FormField>
          {values.platform === 'OTHER' && (
            <FormField label="Other platform name" required error={errors.platformOtherName}>
              {(field) => (
                <input
                  {...field}
                  {...control('platformOtherName')}
                  autoFocus
                  placeholder="e.g. JobStreet"
                />
              )}
            </FormField>
          )}
          <FormField label="Job URL" error={errors.jobUrl}>
            {(field) => (
              <input
                {...field}
                {...control('jobUrl')}
                inputMode="url"
                placeholder="https://company.com/jobs/123"
              />
            )}
          </FormField>
          <FormField label="Applied date" required error={errors.appliedDate}>
            {(field) => (
              <input {...field} {...control('appliedDate')} type="date" max={todayISO()} />
            )}
          </FormField>
          <FormField label="Status" required error={errors.status}>
            {(field) => (
              <select {...field} {...control('status')}>
                {toOptions(STATUSES)}
              </select>
            )}
          </FormField>
          <FormField label="Location" error={errors.location}>
            {(field) => (
              <input {...field} {...control('location')} placeholder="e.g. Ho Chi Minh City" />
            )}
          </FormField>
          <FormField label="Salary" error={errors.salary}>
            {(field) => (
              // Not type="number": it reports letters as an empty value, hiding the mistake.
              <input
                {...field}
                {...control('salary')}
                inputMode="decimal"
                placeholder="e.g. 25000000"
              />
            )}
          </FormField>
          <FormField
            label="Currency"
            hint="(required with salary)"
            error={errors.salaryCurrency}
          >
            {(field) => (
              <select {...field} {...control('salaryCurrency')}>
                <option value="">Select currency</option>
                {CURRENCIES.map((currency) => (
                  <option key={currency}>{currency}</option>
                ))}
              </select>
            )}
          </FormField>
          <fieldset className="span-2 timeline-fieldset">
            <legend>Status timeline</legend>
            <p className="field-hint timeline-fieldset-hint">
              Filled automatically when the status moves forward. Clear a date to empty that stage.
            </p>
            <div className="form-grid">
              <FormField label="In Progress date" error={errors.inProgressDate}>
                {(field) => (
                  <input {...field} {...control('inProgressDate')} type="date" />
                )}
              </FormField>
              <FormField label="Interview date" error={errors.interviewDate}>
                {(field) => (
                  <input {...field} {...control('interviewDate')} type="date" />
                )}
              </FormField>
              <FormField label="Offer date" error={errors.offerDate}>
                {(field) => (
                  <input {...field} {...control('offerDate')} type="date" />
                )}
              </FormField>
            </div>
          </fieldset>
          <FormField label="Notes" className="span-2" error={errors.notes}>
            {(field) => (
              <>
                <textarea
                  {...field}
                  {...control('notes')}
                  rows={4}
                  placeholder="Add context, recruiter updates or next steps..."
                />
                <span className="counter">{values.notes.length} / 2000</span>
              </>
            )}
          </FormField>
        </div>
        <footer className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : application ? 'Save changes' : 'Save application'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
