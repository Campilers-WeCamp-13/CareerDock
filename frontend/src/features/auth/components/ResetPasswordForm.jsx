import { useEffect, useRef, useState } from 'react';
import FormField from '../../../shared/components/ui/FormField';
import { ApiError } from '../../../shared/api/client';
import PasswordInput from './PasswordInput';
import { resetPassword } from '../services/authService';
import { validateResetPassword } from '../utils/emailAuthValidation';

const EMPTY_VALUES = { newPassword: '', confirmPassword: '' };

export default function ResetPasswordForm({ session, onRestart, onSuccess, onSignIn }) {
  const [values, setValues] = useState(EMPTY_VALUES);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [expired, setExpired] = useState(() => Date.now() >= session.expiresAt);
  const busy = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setExpired(true);
      setValues(EMPTY_VALUES);
    }, Math.max(0, session.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [session.expiresAt]);

  function change(event) {
    const { name, value } = event.target;
    setValues(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: '', ...(name === 'newPassword' ? { confirmPassword: '' } : {}) }));
    setMessage('');
  }

  async function submit(event) {
    event.preventDefault();
    if (busy.current || expired) return;
    if (Date.now() >= session.expiresAt) {
      setExpired(true);
      setValues(EMPTY_VALUES);
      return;
    }
    const validation = validateResetPassword(values);
    setErrors(validation);
    setMessage('');
    if (Object.keys(validation).length) return;
    busy.current = true;
    setPending(true);
    try {
      await resetPassword({ resetToken: session.resetToken, ...values });
      setValues(EMPTY_VALUES);
      onSuccess();
    } catch (failure) {
      if (failure instanceof ApiError && ['INVALID_RESET_TOKEN', 'RESET_TOKEN_EXPIRED'].includes(failure.code)) {
        setExpired(true);
        setValues(EMPTY_VALUES);
      } else if (failure instanceof ApiError && failure.code === 'VALIDATION_ERROR') {
        setErrors(failure.fields);
        setMessage('Please check your password information.');
      } else {
        setMessage('Something went wrong. Please try again later.');
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-page-header">
        <h1>Reset password</h1>
        <p className="subtitle">Choose a new password for your account.</p>
      </header>
      <form className="auth-form" noValidate onSubmit={submit}>
        {(expired || message) && <div role="alert" className="banner-error">
          {expired ? 'Your reset session has expired. Please request a new code.' : message}
        </div>}
        <FormField label="New Password" required error={errors.newPassword} hint="8–72 characters, uppercase, lowercase, number and special character.">
          {props => <PasswordInput {...props} name="newPassword" value={values.newPassword}
            onChange={change} autoComplete="new-password" disabled={pending || expired} />}
        </FormField>
        <FormField label="Confirm New Password" required error={errors.confirmPassword}>
          {props => <PasswordInput {...props} name="confirmPassword" value={values.confirmPassword}
            onChange={change} autoComplete="new-password" disabled={pending || expired} />}
        </FormField>
        <button type="submit" className="btn btn-primary auth-submit" disabled={pending || expired}>
          {pending ? 'Resetting password...' : 'Reset password'}
        </button>
        <button type="button" className="btn btn-secondary auth-submit" onClick={onRestart} disabled={pending}>
          Request a new code
        </button>
        {onSignIn && (
          <button type="button" className="btn btn-secondary auth-submit" onClick={onSignIn} disabled={pending}>
            Back to sign in
          </button>
        )}
      </form>
    </div>
  );
}
