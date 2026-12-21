
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/client';
import FormField from '../../../shared/components/ui/FormField';
import EmailVerificationForm from '../components/EmailVerificationForm';
import PasswordInput from '../components/PasswordInput';
import { register } from '../services/authService';
import {
  validateEmailRegistration,
  normalizeEmailRegistration,
} from '../utils/emailAuthValidation';

const INITIAL_VALUES = {
  fullName: '',
  email: '',
  password: '',
};

export default function RegistrationPage() {
  const [verification, setVerification] = useState(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  function handleChange(event) {
    const { name, value } = event.target;
    setValues(prev => ({ ...prev, [name]: value }));
    setErrors(prev => ({ ...prev, [name]: '' }));
    setServerError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSubmitting) return;

    setServerError('');

    const validationErrors = validateEmailRegistration(values);
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) return;

    const payload = normalizeEmailRegistration(values);
    setIsSubmitting(true);

    try {
      const response = await register(payload);
      setValues(INITIAL_VALUES);
      setVerification({ email: payload.email, expiresIn: response.expiresIn, resendAfter: response.resendAfter });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409 && error.code === 'EMAIL_TAKEN') {
          setErrors({ email: 'This email address is already registered. Please sign in.' });
        } else if (error.code === 'EMAIL_SEND_FAILED') {
          setServerError("We couldn't send the verification code. Please try again later.");
        } else if (error.status === 429) {
          setServerError('Please wait before requesting another verification code.');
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
          <p className="subtitle">Your email has been verified. Your account is ready.</p>
        </header>
        <Link to="/login" replace className="btn btn-primary auth-submit">Sign in</Link>
      </div>
    );
  }

  if (verification) {
    return (
      <EmailVerificationForm
        initialVerification={verification}
        onVerified={() => { setVerification(null); setIsSuccess(true); }}
        onBack={() => { setVerification(null); setErrors({}); setServerError(''); }}
      />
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

        <FormField label="Email Address" required error={errors.email}>
          {fieldProps => (
            <input
              {...fieldProps}
              name="email"
              type="email"
              value={values.email}
              onChange={handleChange}
              placeholder="Enter your email address"
              autoComplete="email"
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

        <button
          type="submit"
          className="btn btn-primary auth-submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Sending code...' : 'Verify email'}
        </button>
      </form>

      <p className="auth-page-footer">
        Already have an account?{' '}
        <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}
