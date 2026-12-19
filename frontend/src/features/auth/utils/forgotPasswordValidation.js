export function normalizeForgotPasswordInput(values) {
  return {
    username: values.username.trim().toLowerCase(),
    newPassword: values.newPassword,
    confirmPassword: values.confirmPassword,
  };
}

export function validateForgotPassword(values) {
  const { username, newPassword, confirmPassword } =
    normalizeForgotPasswordInput(values);
  const errors = {};

  if (!username) {
    errors.username = 'Username is required.';
  } else if (username.length < 3 || username.length > 30) {
    errors.username = 'Username must be between 3 and 30 characters.';
  } else if (!/^[a-z0-9_]+$/.test(username)) {
    errors.username = 'Username can only contain letters, numbers and underscores.';
  }

  if (!newPassword) {
    errors.newPassword = 'Password is required.';
  } else if (newPassword.length < 8 || newPassword.length > 72) {
    errors.newPassword = 'Password must be between 8 and 72 characters.';
  } else if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword)
    || !/[0-9]/.test(newPassword) || !/[\p{P}\p{S}]/u.test(newPassword)) {
    errors.newPassword =
      'Password must include an uppercase letter, a lowercase letter, a number and a special character.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your new password.';
  } else if (newPassword !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}
