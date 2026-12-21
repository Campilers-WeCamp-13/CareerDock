export function normalizeEmail(value = '') {
  return value.trim().toLowerCase();
}

export function validateEmail(value) {
  const email = normalizeEmail(value);
  if (!email) return 'Please enter your email address.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }
  return '';
}

// Passwords are intentionally never trimmed or otherwise normalized.
export function validateNewPassword(password = '') {
  if (!password) return 'Please enter your password.';
  if (password.length < 8 || password.length > 72) {
    return 'Password must be between 8 and 72 characters.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) || !/[^A-Za-z0-9\s]/.test(password)) {
    return 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.';
  }
  return '';
}

export function validateVerificationCode(code = '') {
  if (!code) return 'Please enter the verification code.';
  return /^\d{6}$/.test(code) ? '' : 'Enter a valid 6-digit verification code.';
}

export function normalizeEmailRegistration({ fullName, email, password }) {
  return { fullName: fullName.trim(), email: normalizeEmail(email), password };
}

export function validateEmailRegistration(values) {
  const { fullName, email, password } = normalizeEmailRegistration(values);
  const errors = {};
  if (!fullName) errors.fullName = 'Please enter your full name.';
  else if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Enter a name between 2 and 100 characters.';
  }
  const emailError = validateEmail(email);
  const passwordError = validateNewPassword(password);
  if (emailError) errors.email = emailError;
  if (passwordError) errors.password = passwordError;
  return errors;
}

export function validateEmailLogin({ email, password }) {
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (!password) errors.password = 'Password is required.';
  return errors;
}

export function normalizeEmailLogin({ email, password }) {
  return { email: normalizeEmail(email), password };
}

export function validateResetPassword({ newPassword, confirmPassword }) {
  const errors = {};
  const passwordError = validateNewPassword(newPassword);
  if (passwordError) errors.newPassword = newPassword ? passwordError : 'Please enter your new password.';
  if (!confirmPassword) errors.confirmPassword = 'Please confirm your new password.';
  else if (newPassword !== confirmPassword) errors.confirmPassword = 'Passwords do not match.';
  return errors;
}
