
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';

import { ApiError } from '../../../shared/api/client';
import FormField from '../../../shared/components/ui/FormField';

import PasswordInput from '../components/PasswordInput';
import { useAuth } from '../hooks/useAuth';

import {
  validateLogin,
  normalizeLoginInput,
} from '../utils/loginValidation';

const INITIAL_VALUES = {
  username: '',
  password: '',
};

export default function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [successToast, setSuccessToast] = useState(() => {
    if (location.state?.passwordResetSuccess === true) {
      return 'Password reset successfully. Please sign in.';
    }
    return location.state?.registrationSuccess === true
      ? 'Account created. Sign in to continue.'
      : '';
  });

  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  // Consume the one-time navigation signal but keep the visible toast
  // in component state until it is dismissed.
  useEffect(() => {
    if (location.state?.registrationSuccess !== true
        && location.state?.passwordResetSuccess !== true) return;

    const nextState = { ...location.state };
    delete nextState.registrationSuccess;
    delete nextState.passwordResetSuccess;

    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      {
        replace: true,
        state: Object.keys(nextState).length ? nextState : null,
      }
    );
  }, [location, navigate]);

  useEffect(() => {
    if (!successToast) return;

    const timer = window.setTimeout(
      () => setSuccessToast(''),
      5000
    );

    return () => window.clearTimeout(timer);
  }, [successToast]);

  function handleChange(event) {
    const { name, value } = event.target;

    setValues(prev => ({
      ...prev,
      [name]: value,
    }));

    setErrors(prev => ({
      ...prev,
      [name]: '',
    }));

    setServerError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSubmitting) return;

    setServerError('');

    const validationErrors = validateLogin(values);
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const payload = normalizeLoginInput(values);

    setIsSubmitting(true);

    try {
      await login(payload);

      setValues(INITIAL_VALUES);
    } catch (error) {
      if (error instanceof ApiError) {
        if (
          error.status === 401 &&
          error.code === 'INVALID_CREDENTIALS'
        ) {
          setServerError(
            'Invalid username or password.'
          );
        } else if (
          error.status === 400 &&
          error.code === 'VALIDATION_ERROR'
        ) {
          setErrors(error.fields);

          setServerError(
            'Please check your login information.'
          );
        } else {
          setServerError(
            'Unable to sign in. Please try again.'
          );
        }
      } else {
        setServerError(
          'Unable to complete sign in. Please try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-page-header">
        <h1>Welcome back!</h1>

        <p className="subtitle">
          Sign in to continue your career journey.
        </p>
      </header>

      <form
        className="auth-form"
        onSubmit={handleSubmit}
        noValidate
      >
        {serverError && (
          <div className="banner-error" role="alert">
            {serverError}
          </div>
        )}

        <FormField
          label="Username"
          required
          error={errors.username}
        >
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

        <FormField
          label="Password"
          required
          error={errors.password}
        >
          {fieldProps => (
            <PasswordInput
              {...fieldProps}
              name="password"
              value={values.password}
              onChange={handleChange}
              placeholder="Enter your password"
              autoComplete="current-password"
              disabled={isSubmitting}
            />
          )}
        </FormField>

        <p className="auth-page-footer">
          <Link to="/forgot-password">Forgot password?</Link>
        </p>

        <button
          type="submit"
          className="btn btn-primary auth-submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <div className="toast-region" role="status">
        {successToast && (
          <div className="toast">
            <span>{successToast}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setSuccessToast('')}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <p className="auth-page-footer">
        Don't have an account?{' '}
        <Link to="/register">Sign up</Link>
      </p>
    </div>
  );
}
