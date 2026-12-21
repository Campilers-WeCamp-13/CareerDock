import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AppRouter from '../../../app/router';
import { AuthContext } from '../context/AuthContext';
import { ApiError } from '../../../shared/api/client';
import { RESET_VERIFICATION_KEY } from '../utils/passwordResetVerification';
import { requestPasswordReset, verifyResetOtp, resetPassword } from '../services/authService';

vi.mock('../services/authService', () => ({
  requestPasswordReset: vi.fn(), verifyResetOtp: vi.fn(), resetPassword: vi.fn(),
}));

const email = 'reset@example.com';
const token = 'opaque-reset-token';
const password = 'NewCareer@123';
const otp = { email, expiresIn: 900, resendAfter: 60 };

function open(path = '/forgot-password', authenticated = false) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={{ isAuthenticated: authenticated, isLoading: false, login: vi.fn(),
        user: authenticated ? { id: 1, email, fullName: 'Test User' } : null }}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

function input(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function click(name) {
  fireEvent.click(screen.getByRole('button', { name }));
}

async function toOtp() {
  open();
  input(/email address/i, ' RESET@example.com ');
  await act(async () => { click('Send verification code'); });
}
async function toReset() {
  await toOtp();
  input(/verification code/i, '001234');
  await act(async () => { click('Verify code'); });
}
function passwords(confirm = password) {
  input(/^new password/i, password);
  input(/^confirm new password/i, confirm);
}
beforeEach(() => {
  sessionStorage.removeItem(RESET_VERIFICATION_KEY);
  vi.resetAllMocks();
  requestPasswordReset.mockResolvedValue(otp);
  verifyResetOtp.mockResolvedValue({ resetToken: token, expiresIn: 600 });
  resetPassword.mockResolvedValue({ message: 'Password reset successfully. Please sign in.' });
});
afterEach(() => { cleanup(); sessionStorage.removeItem(RESET_VERIFICATION_KEY); vi.useRealTimers(); });

describe('Forgot password through guest routes', () => {
  it('links from login and navigates through all three API steps, then shows success once', async () => {
    open('/login');
    fireEvent.click(screen.getByRole('link', { name: 'Forgot password?' }));
    input(/email address/i, ' RESET@example.com ');
    await act(async () => { click('Send verification code'); });
    expect(requestPasswordReset).toHaveBeenCalledExactlyOnceWith(email);
    expect(screen.getByText(email)).toBeInTheDocument();
    input(/verification code/i, '001234');
    await act(async () => { click('Verify code'); });
    expect(verifyResetOtp).toHaveBeenCalledExactlyOnceWith({ email, code: '001234' });
    expect(screen.queryByText(token)).not.toBeInTheDocument();
    passwords();
    await act(async () => { click('Reset password'); });
    expect(resetPassword).toHaveBeenCalledExactlyOnceWith({ resetToken: token, newPassword: password, confirmPassword: password });
    expect(screen.getByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Password reset successfully. Please sign in.');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Password reset successfully. Please sign in.')).not.toBeInTheDocument();
    expect(sessionStorage.getItem(token)).toBeNull();
  });
  it('requires a valid email before sending', () => {
    open();
    click('Send verification code');
    expect(screen.getByText('Please enter your email address.')).toBeInTheDocument();
    input(/email address/i, 'invalid');
    click('Send verification code');
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });
  it.each([
    [404, 'USER_NOT_FOUND', 'No account was found with this email.'],
    [429, 'TOO_MANY_REQUESTS', 'Please wait before requesting another verification code.'],
    [502, 'EMAIL_SEND_FAILED', "We couldn't send the verification code. Please try again later."],
  ])('maps start error %s %s', async (status, code, message) => {
    requestPasswordReset.mockRejectedValueOnce(new ApiError(status, code));
    open();
    input(/email address/i, email);
    click('Send verification code');
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Forgot password?' })).toBeInTheDocument();
  });
  it('uses same endpoint for resend, resets cooldown and validates OTP', async () => {
    vi.useFakeTimers();
    requestPasswordReset.mockResolvedValueOnce({ ...otp, resendAfter: 2 });
    await toOtp();
    click('Verify code');
    expect(screen.getByText('Please enter the verification code.')).toBeInTheDocument();
    expect(verifyResetOtp).not.toHaveBeenCalled();
    expect(screen.getByText('Resend code in 2s')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resend code/i })).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    await act(async () => { click('Resend code'); });
    expect(requestPasswordReset).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Code expires in 15:00')).toBeInTheDocument();
    expect(screen.getByText('Resend code in 60s')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resend code/i })).not.toBeInTheDocument();
  });
  it('wrong OTP cannot advance', async () => {
    verifyResetOtp.mockRejectedValueOnce(new ApiError(400, 'INVALID_VERIFICATION_CODE'));
    await toOtp();
    input(/verification code/i, '999999');
    await act(async () => { click('Verify code'); });
    expect(screen.getByText('Invalid verification code. Please try again.')).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });
  it('never accepts a missing reset token', async () => {
    verifyResetOtp.mockResolvedValueOnce({ expiresIn: 600 });
    await toOtp();
    input(/verification code/i, '123456');
    await act(async () => { click('Verify code'); });
    expect(screen.getByText('Something went wrong. Please try again later.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Reset password' })).not.toBeInTheDocument();
  });
  it('validates password policy and confirmation', async () => {
    await toReset();
    input(/^new password/i, 'abc');
    input(/^confirm new password/i, 'different');
    click('Reset password');
    expect(screen.getByText('Password must be between 8 and 72 characters.')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });
  it.each(['INVALID_RESET_TOKEN', 'RESET_TOKEN_EXPIRED'])('handles server %s and allows restart', async code => {
    resetPassword.mockRejectedValueOnce(new ApiError(400, code));
    await toReset();
    passwords();
    await act(async () => { click('Reset password'); });
    expect(screen.getByRole('alert')).toHaveTextContent('Your reset session has expired.');
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeDisabled();
    click('Request a new code');
    expect(screen.getByRole('heading', { name: 'Forgot password?' })).toBeInTheDocument();
  });
  it('locally expires reset stage using server lifetime, without submitting', async () => {
    vi.useFakeTimers();
    verifyResetOtp.mockResolvedValueOnce({ resetToken: token, expiresIn: 2 });
    await toReset();
    passwords();
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeDisabled();
    expect(screen.getByLabelText(/^new password/i)).toHaveValue('');
    expect(resetPassword).not.toHaveBeenCalled();
  });
  it('uses the PRD required-password wording for reset', async () => {
    await toReset();
    click('Reset password');
    expect(screen.getByText('Please enter your new password.')).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });
  it('returns directly to sign in from verification and clears recovery metadata', async () => {
    await toOtp();
    expect(screen.getByText('A verification code has been sent to your email address.')).toBeInTheDocument();
    click('Back to sign in');
    expect(screen.getByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument();
    expect(sessionStorage.getItem(RESET_VERIFICATION_KEY)).toBeNull();
  });
  it('dismisses OTP success notification manually or after five seconds', async () => {
    vi.useFakeTimers();
    await toOtp();
    expect(screen.getByRole('status')).toHaveTextContent('A verification code has been sent');
    click('Dismiss notification');
    expect(screen.queryByText('A verification code has been sent to your email address.')).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    await act(async () => { click('Resend code'); });
    expect(screen.getByRole('status')).toHaveTextContent('A new verification code has been sent');
    await act(async () => { await vi.advanceTimersByTimeAsync(4999); });
    expect(screen.getByRole('status')).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(screen.queryByText('A new verification code has been sent to your email address.')).not.toBeInTheDocument();
  });
  it('returns directly to sign in from reset without saving or persisting the token', async () => {
    await toReset();
    expect(sessionStorage.getItem(RESET_VERIFICATION_KEY)).toBeNull();
    passwords();
    click('Back to sign in');
    expect(screen.getByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(RESET_VERIFICATION_KEY)).toBeNull();
  });
  it('restores OTP countdown and cooldown after reload without storing the code', async () => {
    vi.useFakeTimers();
    await toOtp();
    input(/verification code/i, '001234');
    const saved = JSON.parse(sessionStorage.getItem(RESET_VERIFICATION_KEY));
    expect(saved).toEqual({ email, expiresAt: Date.now() + 900000, resendAt: Date.now() + 60000 });
    await act(async () => { await vi.advanceTimersByTimeAsync(31000); });
    cleanup();
    open();
    expect(screen.getByText('Code expires in 14:29')).toBeInTheDocument();
    expect(screen.getByText('Resend code in 29s')).toBeInTheDocument();
    expect(screen.getByLabelText(/verification code/i)).toHaveValue('');
    expect(requestPasswordReset).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sessionStorage.getItem(RESET_VERIFICATION_KEY))).toEqual(saved);
  });
  it('restores expired OTP as expired and allows resend after cooldown', async () => {
    vi.useFakeTimers();
    await toOtp();
    cleanup();
    vi.setSystemTime(Date.now() + 901000);
    open();
    expect(screen.getByText('Code expires in 0:00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verify code' })).toBeDisabled();
    await act(async () => { click('Resend code'); });
    expect(screen.getByText('Code expires in 15:00')).toBeInTheDocument();
    const saved = JSON.parse(sessionStorage.getItem(RESET_VERIFICATION_KEY));
    expect(saved.expiresAt).toBe(Date.now() + 900000);
    await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
    cleanup();
    open();
    expect(screen.getByText('Code expires in 14:50')).toBeInTheDocument();
    expect(screen.getByText('Resend code in 50s')).toBeInTheDocument();
    expect(requestPasswordReset).toHaveBeenCalledTimes(2);
  });
  it('requires a new request after refreshing the reset-password stage', async () => {
    await toReset();
    cleanup();
    open();
    expect(screen.getByRole('heading', { name: 'Forgot password?' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Reset password' })).not.toBeInTheDocument();
    expect(sessionStorage.getItem(RESET_VERIFICATION_KEY)).toBeNull();
  });
  it('ignores corrupt saved verification data', () => {
    sessionStorage.setItem(RESET_VERIFICATION_KEY, '{invalid');
    open();
    expect(screen.getByRole('heading', { name: 'Forgot password?' })).toBeInTheDocument();
  });
  it('direct URL opens only the email request stage', () => {
    open();
    expect(screen.getByRole('heading', { name: 'Forgot password?' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/^new password/i)).not.toBeInTheDocument();
  });
});
