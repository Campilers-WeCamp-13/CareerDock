import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../shared/api/client';
import FormField from '../../../shared/components/ui/FormField';
import PasswordInput from '../components/PasswordInput';
import { isForgotPasswordDemoEnabled, resetDemoPassword } from '../services/forgotPasswordService';
import { normalizeForgotPasswordInput, validateForgotPassword } from '../utils/forgotPasswordValidation';

const INITIAL_VALUES = { username: '', newPassword: '', confirmPassword: '' };

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const enabled = isForgotPasswordDemoEnabled();

  function handleChange(event) {
    const { name, value } = event.target;
    setValues(prev => ({ ...prev, [name]: value }));
    setErrors(prev => ({ ...prev, [name]: '' }));
    setServerError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!enabled || isSubmitting) return;
    setServerError('');
    const nextErrors = validateForgotPassword(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setIsSubmitting(true);

    try {
      await resetDemoPassword(normalizeForgotPasswordInput(values));
      setValues(INITIAL_VALUES);
      navigate('/login', { replace: true, state: { passwordResetSuccess: true } });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'USER_NOT_FOUND') {
        setErrors({ username: 'No account was found with this username.' });
      } else if (error instanceof ApiError && error.code === 'VALIDATION_ERROR') {
        setErrors(error.fields);
      } else {
        setServerError('Unable to reset your password. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-page-header">
        <h1>Forgot password?</h1>
        <p className="subtitle">
          {enabled
            ? 'Local demo only. Use a mock account, never real credentials.'
            : 'Password recovery is currently unavailable. Please contact your administrator.'}
        </p>
      </header>
      {enabled && (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {serverError && <div className="banner-error" role="alert">{serverError}</div>}
          <FormField label="Username" required error={errors.username}>
            {fieldProps => (
              <input {...fieldProps} name="username" value={values.username}
                autoComplete="username" placeholder="Enter your username"
                onChange={handleChange} disabled={isSubmitting} />
            )}
          </FormField>
          <FormField label="New password" required error={errors.newPassword}
            hint="8–72 characters, including uppercase, lowercase, number and special character.">
            {fieldProps => (
              <PasswordInput {...fieldProps} name="newPassword" value={values.newPassword}
                autoComplete="new-password" placeholder="Enter a new password"
                onChange={handleChange} disabled={isSubmitting} />
            )}
          </FormField>
          <FormField label="Confirm new password" required error={errors.confirmPassword}>
            {fieldProps => (
              <PasswordInput {...fieldProps} name="confirmPassword" value={values.confirmPassword}
                autoComplete="new-password" placeholder="Confirm your new password"
                onChange={handleChange} disabled={isSubmitting} />
            )}
          </FormField>
          <button type="submit" className="btn btn-primary auth-submit" disabled={isSubmitting}>
            {isSubmitting ? 'Resetting password...' : 'Reset password'}
          </button>
        </form>
      )}
      <p className="auth-page-footer"><Link to="/login">Back to sign in</Link></p>
    </div>
  );
}
