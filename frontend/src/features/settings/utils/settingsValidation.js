export const SETTINGS_NO_CHANGES =
  'No changes to save. Update your name or enter a new password.'

export function createSettingsValues(user) {
  return {
    fullName: user?.fullName ?? '',
    newPassword: '',
    confirmPassword: '',
  }
}

// Only the name is normalized. Credentials must be compared and sent exactly
// as entered. An empty password means that the existing password stays intact.
function normalizeSettingsInput(values) {
  return {
    fullName: values.fullName.trim(),
    newPassword: values.newPassword,
    confirmPassword: values.confirmPassword,
  }
}

function passwordError(password) {
  if (password.length < 8 || password.length > 72) {
    return 'Password must be between 8 and 72 characters.'
  }

  // PRD BR-REG-04: whitespace alone is not a special character.
  // Punctuation and symbols count (including underscore).
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password)
      || !/[0-9]/.test(password) || !/[\p{P}\p{S}]/u.test(password)) {
    return 'Password must include an uppercase letter, a lowercase letter, a number and a special character.'
  }

  return ''
}

export function validateSettings(values, user) {
  const { fullName, newPassword, confirmPassword } = normalizeSettingsInput(values)
  const errors = {}

  if (!fullName) {
    errors.fullName = 'Full name is required.'
  } else if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Full name must be between 2 and 100 characters.'
  }

  if (newPassword) {
    const invalidPassword = passwordError(newPassword)
    if (invalidPassword) errors.newPassword = invalidPassword

    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your new password.'
    } else if (newPassword !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.'
    }
  } else if (confirmPassword) {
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

  const { fullName, newPassword, confirmPassword } = normalizeSettingsInput(values)
  const payload = {}

  if (fullName !== (user?.fullName ?? '').trim()) {
    payload.fullName = fullName
  }

  if (newPassword) {
    payload.newPassword = newPassword
    payload.confirmPassword = confirmPassword
  }

  return payload
}
