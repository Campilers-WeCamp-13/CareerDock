// Normalization function
export function normalizeRegistrationInput(values) {
  return {
    fullName: values.fullName.trim(),
    username: values.username.trim().toLowerCase(),
    password: values.password,
  };
}

// registration validation logic
export function validateRegistration(values) {
  const { fullName, username, password } =
    normalizeRegistrationInput(values);

  const errors = {};

  // Validate full name
  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Full name must be between 2 and 100 characters.';
  }

  // Validate username
  if (!username) {
    errors.username = 'Username is required.';
  } else if (username.length < 3 || username.length > 30) {
    errors.username = 'Username must be between 3 and 30 characters.';
  } else if (!/^[A-Za-z0-9_]+$/.test(values.username.trim())) {
    errors.username = 'Username can only contain letters, numbers and underscores.';
  }

  // Validate password
  if (!password) {
    errors.password = 'Password is required.';
  } else if (password.length < 8 || password.length > 72) {
    errors.password = 'Password must be between 8 and 72 characters.';
  }

  return errors;
}