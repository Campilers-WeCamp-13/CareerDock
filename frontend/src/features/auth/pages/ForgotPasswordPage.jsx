import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../shared/api/client';
import FormField from '../../../shared/components/ui/FormField';
import EmailVerificationForm from '../components/EmailVerificationForm';
import ResetPasswordForm from '../components/ResetPasswordForm';
import { requestPasswordReset, verifyResetOtp } from '../services/authService';
import { normalizeEmail, validateEmail } from '../utils/emailAuthValidation';
import { clearResetVerification, readResetVerification, saveResetVerification } from '../utils/passwordResetVerification';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [verification, setVerification] = useState(readResetVerification);
  const [email, setEmail] = useState(verification?.email ?? '');
  const [resetSession, setResetSession] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  async function sendCode(event) {
    event.preventDefault();
    if (busy.current) return;
    const validation = validateEmail(email);
    setError(validation);
    if (validation) return;
    busy.current = true;
    setPending(true);
    try {
      const normalized = normalizeEmail(email);
      const response = await requestPasswordReset(normalized);
      if (!Number.isFinite(response?.expiresIn) || response.expiresIn <= 0 ||
          !Number.isFinite(response.resendAfter) || response.resendAfter < 0) {
        throw new Error('Invalid verification response');
      }
      const now = Date.now();
      const nextVerification = {
        email: normalized,
        expiresAt: now + response.expiresIn * 1000,
        resendAt: now + response.resendAfter * 1000,
      };
      saveResetVerification(nextVerification);
      setVerification({ ...nextVerification, notice: 'A verification code has been sent to your email address.' });
    } catch (failure) {
      if (failure instanceof ApiError) {
        if (failure.code === 'USER_NOT_FOUND') setError('No account was found with this email.');
        else if (failure.status === 429) setError('Please wait before requesting another verification code.');
        else if (failure.code === 'EMAIL_SEND_FAILED') setError("We couldn't send the verification code. Please try again later.");
        else if (failure.code === 'VALIDATION_ERROR') setError(failure.fields.email || 'Please check your email address.');
        else setError('Something went wrong. Please try again later.');
      } else setError('Something went wrong. Please try again later.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function restart() {
    clearResetVerification();
    setResetSession(null);
    setVerification(null);
    setError('');
  }

  function backToSignIn() {
    restart();
    navigate('/login', { replace: true });
  }

  async function verifyCode(payload) {
    const response = await verifyResetOtp(payload);
    if (typeof response?.resetToken !== 'string' || !response.resetToken.trim() ||
        !Number.isFinite(response.expiresIn) || response.expiresIn <= 0) {
      throw new Error('Invalid reset response');
    }
    return response;
  }

  if (resetSession) {
    return (
      <ResetPasswordForm
        session={resetSession}
        onRestart={restart}
        onSignIn={backToSignIn}
        onSuccess={() => {
          setResetSession(null);
          navigate('/login', { replace: true, state: { passwordResetSuccess: true } });
        }}
      />
    );
  }

  if (verification) {
    return (
      <EmailVerificationForm
        initialVerification={verification}
        verify={verifyCode}
        resend={requestPasswordReset}
        initialNotice={verification.notice}
        resetVerification
        onResent={deadlines => {
          saveResetVerification({ email: verification.email, ...deadlines });
        }}
        onSignIn={backToSignIn}
        verifyLabel="Verify code"
        backLabel="Back to forgot password"
        missingRequestMessage="Password reset request not found. Please request a new code."
        onBack={restart}
        onVerified={response => {
          clearResetVerification();
          setResetSession({ resetToken: response.resetToken, expiresAt: Date.now() + response.expiresIn * 1000 });
          setVerification(null);
        }}
      />
    );
  }

  return (
    <div className="auth-page">
      <header className="auth-page-header">
        <h1>Forgot password?</h1>
        <p className="subtitle">Enter your registered email address to receive a verification code.</p>
      </header>
      <form className="auth-form" onSubmit={sendCode} noValidate>
        <FormField label="Email Address" required error={error}>
          {props => (
            <input {...props} type="email" name="email" autoComplete="email" value={email}
              onChange={event => { setEmail(event.target.value); setError(''); }}
              placeholder="Enter your email address" disabled={pending} />
          )}
        </FormField>
        <button className="btn btn-primary auth-submit" type="submit" disabled={pending}>
          {pending ? 'Sending code...' : 'Send verification code'}
        </button>
      </form>
      <p className="auth-page-footer"><Link to="/login">Back to sign in</Link></p>
    </div>
  );
}
