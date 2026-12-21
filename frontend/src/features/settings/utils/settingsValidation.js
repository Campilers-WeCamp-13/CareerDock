import { validateNewPassword } from '../../auth/utils/emailAuthValidation'

export const SETTINGS_NO_CHANGES =
  'No changes to save.'

export function createSettingsValues(user) {
  return {
    fullName: user?.fullName ?? '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  }
}

// Only the name is normalized. Credentials must be compared and sent exactly
// as entered. An empty password means that the existing password stays intact.
function normalizeSettingsInput(values) {
  return {
    fullName: values.fullName.trim(),
    currentPassword: values.currentPassword,
    newPassword: values.newPassword,
    confirmPassword: values.confirmPassword,
  }
}

export function validateSettings(values, user) {
  const { fullName, currentPassword, newPassword, confirmPassword } = normalizeSettingsInput(values)
  const errors = {}

  if (!fullName) {
    errors.fullName = 'Please enter your full name.'
  } else if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Enter a name between 2 and 100 characters.'
  }

  if (currentPassword || newPassword || confirmPassword) {
    if (!currentPassword) errors.currentPassword = 'Please enter your current password.'
    if (newPassword && newPassword === currentPassword) {
      errors.newPassword = 'New password must be different from your current password'
    }
  }

  if (newPassword) {
    const invalidPassword = validateNewPassword(newPassword)
    if (invalidPassword) errors.newPassword = invalidPassword

    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your new password.'
    } else if (newPassword !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.'
    }
  } else if (confirmPassword || currentPassword) {
    errors.newPassword = 'Enter a new password.'
  }

  if (Object.keys(errors).length === 0
      && fullName === (user?.fullName ?? '').trim() && !newPassword) {
    errors.form = SETTINGS_NO_CHANGES
  }

  return errors
}

// PATCH must contain only changed fields. Refuse invalid input rather than
// silently generating an empty or partially valid request.
export function toSettingsPayload(values, user) {
  if (Object.keys(validateSettings(values, user)).length > 0) {
    throw new Error('Invalid settings form.')
  }

  const { fullName, currentPassword, newPassword, confirmPassword } = normalizeSettingsInput(values)
  const payload = {}

  if (fullName !== (user?.fullName ?? '').trim()) {
    payload.fullName = fullName
  }

  if (newPassword) {
    payload.currentPassword = currentPassword
    payload.newPassword = newPassword
    payload.confirmPassword = confirmPassword
  }

  return payload
}
