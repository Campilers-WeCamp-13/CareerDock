import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import FormField from '../../../shared/components/ui/FormField';
import { ApiError } from '../../../shared/api/client';
import { verifyEmail, resendVerification } from '../services/authService';
import { validateVerificationCode } from '../utils/emailAuthValidation';

function getDeadlines(response) {
  const now = Date.now();
  return {
    expiresAt: now + response.expiresIn * 1000,
    resendAt: now + response.resendAfter * 1000,
  };
}

function remaining(deadline, now) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

function formatTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function EmailVerificationForm({
  initialVerification, onVerified, onBack,
  verify = verifyEmail, resend = resendVerification,
  heading = 'Verify your email',
  verifyLabel = 'Verify and create account',
  backLabel = 'Back to sign up',
  onSignIn, onResent, initialNotice = '',
  resetVerification = false,
  missingRequestMessage = 'Registration request not found. Please return to sign up.',
}) {
  const email = initialVerification.email;
  const [deadlines, setDeadlines] = useState(() => Number.isFinite(initialVerification.expiresAt) && Number.isFinite(initialVerification.resendAt)
    ? { expiresAt: initialVerification.expiresAt, resendAt: initialVerification.resendAt }
    : getDeadlines(initialVerification));
  const [now, setNow] = useState(Date.now);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(initialNotice);
  const [pending, setPending] = useState('');
  const [blocked, setBlocked] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const expires = remaining(deadlines.expiresAt, now);
  const cooldown = remaining(deadlines.resendAt, now);

  function handleError(failure) {
    if (failure instanceof ApiError) {
      switch (failure.code) {
        case 'INVALID_VERIFICATION_CODE':
          setError('Invalid verification code. Please try again.');
          return;
        case 'VERIFICATION_EXPIRED':
          setBlocked(true);
          setError('Your verification code has expired. Please request a new code.');
          return;
        case 'VERIFICATION_MAX_ATTEMPTS':
          setBlocked(true);
          setError('Too many invalid attempts. Please request a new code.');
          return;
        case 'EMAIL_SEND_FAILED':
          setError("We couldn't send the verification code. Please try again later.");
          return;
        case 'TOO_MANY_REQUESTS':
          setError('Please wait before requesting another verification code.');
          return;
        case 'EMAIL_TAKEN':
          setBlocked(true);
          setError('This email address is already registered. Please sign in.');
          return;
        case 'USER_NOT_FOUND':
        case 'NOT_FOUND':
          setBlocked(true);
          setError(missingRequestMessage);
          return;
        case 'VALIDATION_ERROR':
          setError(failure.fields.code || failure.fields.email || 'Please check your verification information.');
          return;
      }
    }
    setError('Something went wrong. Please try again later.');
  }

  async function handleVerify(event) {
    event.preventDefault();
    if (busy.current || blocked || Date.now() >= deadlines.expiresAt) return;
    setNotice('');
    const validationError = validateVerificationCode(code);
    setError(validationError);
    if (validationError) return;
    busy.current = true;
    setPending('verify');
    try {
      const response = await verify({ email, code });
      onVerified(response);
    } catch (failure) {
      handleError(failure);
    } finally {
      busy.current = false;
      setPending('');
    }
  }

  async function handleResend() {
    if (busy.current || Date.now() < deadlines.resendAt) return;
    busy.current = true;
    setPending('resend');
    setError('');
    setNotice('');
    try {
      const response = await resend(email);
      const nextDeadlines = getDeadlines(response);
      setDeadlines(nextDeadlines);
      onResent?.(nextDeadlines);
      setNow(Date.now());
      setCode('');
      setBlocked(false);
      setNotice('A new verification code has been sent to your email address.');
    } catch (failure) {
      handleError(failure);
    } finally {
      busy.current = false;
      setPending('');
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-page-header">
        <h1>{heading}</h1>
        <p className="subtitle">{resetVerification ? 'Verification code sent to ' : 'Enter the 6-digit verification code sent to '}<strong>{email}</strong>.</p>
      </header>
      <form className="auth-form" noValidate onSubmit={handleVerify}>
        <FormField label="Verification Code" required error={error || (!expires ? 'Your verification code has expired. Please request a new code.' : '')}>
          {fieldProps => (
            <input
              {...fieldProps}
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={event => { setCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 6)); setError(''); }}
              disabled={Boolean(pending) || blocked || !expires}
            />
          )}
        </FormField>
        <p className="subtitle">Code expires in {formatTime(expires)}</p>
        <button type="submit" className="btn btn-primary auth-submit" disabled={Boolean(pending) || blocked || !expires}>
          {pending === 'verify' ? 'Verifying...' : verifyLabel}
        </button>
        {cooldown > 0 ? (
          <p className="subtitle">Resend code in {cooldown}s</p>
        ) : (
          <button type="button" className="btn btn-secondary auth-submit" onClick={handleResend} disabled={Boolean(pending)}>
            {pending === 'resend' ? 'Sending code...' : 'Resend code'}
          </button>
        )}
        <button type="button" className="btn btn-secondary auth-submit" onClick={onBack} disabled={Boolean(pending)}>
          {backLabel}
        </button>
        {onSignIn && (
          <button type="button" className="btn btn-secondary auth-submit" onClick={onSignIn} disabled={Boolean(pending)}>
            Back to sign in
          </button>
        )}
      </form>
      {notice && (
        <div className="toast-region" role="status">
          <div className="toast">
            <span>{notice}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
