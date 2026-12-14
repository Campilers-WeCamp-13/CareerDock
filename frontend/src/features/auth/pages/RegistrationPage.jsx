import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/client';
import FormField from '../../../shared/components/ui/FormField';
import PasswordInput from '../components/PasswordInput';
import { register } from '../services/authService';
import {
  validateRegistration,
  normalizeRegistrationInput,
} from '../utils/registrationValidation';

const INITIAL_VALUES = {
  fullName: '',
  username: '',
  password: '',
};

export default function RegistrationPage() {
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues(prev => ({ ...prev, [name]: value }));
    setErrors(prev => ({ ...prev, [name]: '' }));
    setServerError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting || isSuccess) return;

    setServerError('');
    const validationErrors = validateRegistration(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const payload = normalizeRegistrationInput(values);
    setIsSubmitting(true);

    try {
      await register(payload);
      setValues({ ...INITIAL_VALUES });
      setIsSuccess(true);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409 && error.code === 'USERNAME_TAKEN') {
          setErrors({ username: 'This username is already taken.' });
        } else if (error.status === 400 && error.code === 'VALIDATION_ERROR') {
          setErrors(error.fields);
          setServerError('Please check your registration information.');
        } else {
          setServerError('Unable to create your account. Please try again.');
        }
      } else {
        setServerError('Unable to complete registration. Please check your connection and try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isSuccess) {
    return (
      <div className="auth-page">
        <header className="auth-page-header" role="status">
          <h1>Account created successfully!</h1>
          <p className="subtitle">Your account is ready. Sign in to get started.</p>
        </header>
        <Link to="/login" className="btn btn-primary auth-submit">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <header className="auth-page-header">
        <h1>Create your account</h1>
        <p className="subtitle">Start your career journey with CareerDock.</p>
      </header>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {serverError && (
          <div className="banner-error" role="alert">{serverError}</div>
        )}

        <FormField label="Full name" required error={errors.fullName}>
          {fieldProps => (
            <input
              {...fieldProps}
              name="fullName"
              value={values.fullName}
              onChange={handleChange}
              placeholder="Enter your full name"
              autoComplete="name"
              disabled={isSubmitting}
            />
          )}
        </FormField>

        <FormField label="Username" required error={errors.username}>
          {fieldProps => (
            <input
              {...fieldProps}
              name="username"
              value={values.username}
              onChange={handleChange}
              placeholder="Enter your username"
              autoComplete="username"
              disabled={isSubmitting}
            />
          )}
        </FormField>

        <FormField label="Password" required error={errors.password}>
          {fieldProps => (
            <PasswordInput
              {...fieldProps}
              name="password"
              value={values.password}
              onChange={handleChange}
              placeholder="Enter your password"
              autoComplete="new-password"
              disabled={isSubmitting}
            />
          )}
        </FormField>

        <button type="submit" className="btn btn-primary auth-submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p className="auth-page-footer">
        Already have an account?{' '}
        <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}
