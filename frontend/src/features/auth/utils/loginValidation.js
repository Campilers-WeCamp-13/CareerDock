export function normalizeLoginInput(values) {
  return {
    username: values.username.trim().toLowerCase(),
    password: values.password,
  };
}

export function validateLogin(values) {
  const { username, password } = normalizeLoginInput(values);

  const errors = {};

  if (!username) {
    errors.username = 'Username is required.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  }

  return errors;
}