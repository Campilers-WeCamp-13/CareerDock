import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RegistrationPage from '../pages/RegistrationPage';
import LoginPage from '../pages/LoginPage';
import { AuthContext } from '../context/AuthContext';
import { register, resendVerification, verifyEmail } from '../services/authService';
import { ApiError } from '../../../shared/api/client';

vi.mock('../services/authService', () => ({
  register: vi.fn(),
  resendVerification: vi.fn(),
  verifyEmail: vi.fn(),
}));

const loginMock = vi.fn();
const email = 'test@example.com';
const otpSent = { email, expiresIn: 900, resendAfter: 60 };
const user = { id: 1, fullName: 'Test User', email };
const oldToast = 'Account created. Sign in to continue.';

function renderRegistration(entry = '/register') {
  return render(
    <StrictMode>
      <AuthContext.Provider value={{ login: loginMock }}>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/register" element={<RegistrationPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </StrictMode>
  );
}

function fillValidForm() {
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: ' Test User ' } });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: ' TEST@example.com ' } });
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'Password123!' } });
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
}

async function openOtp() {
  renderRegistration();
  fillValidForm();
  await act(async () => { submit(); });
  expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
}

function enterCode(value) {
  fireEvent.change(screen.getByLabelText(/verification code/i), { target: { value } });
}

function verify() {
  fireEvent.click(screen.getByRole('button', { name: 'Verify and create account' }));
}

beforeEach(() => {
  vi.resetAllMocks();
  register.mockResolvedValue(otpSent);
  verifyEmail.mockResolvedValue(user);
  resendVerification.mockResolvedValue(otpSent);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Registration — email and OTP', () => {
  test('starts registration, verifies OTP, then shows success with Sign in action', async () => {
    await openOtp();
    expect(register).toHaveBeenCalledExactlyOnceWith({ fullName: 'Test User', email, password: 'Password123!' });
    expect(screen.getByText(email)).toBeInTheDocument();
    expect(screen.queryByText('Account created successfully!')).not.toBeInTheDocument();
    expect(verifyEmail).not.toHaveBeenCalled();
    enterCode('001234');
    verify();
    expect(await screen.findByRole('heading', { name: 'Account created successfully!' })).toBeInTheDocument();
    expect(verifyEmail).toHaveBeenCalledExactlyOnceWith({ email, code: '001234' });
    expect(loginMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }));
    expect(screen.getByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument();
  });

  test('invalid form never calls API', () => {
    renderRegistration();
    submit();
    expect(register).not.toHaveBeenCalled();
    expect(screen.getByText('Please enter your email address.')).toBeInTheDocument();
  });

  test('network failure stays on form and allows retry', async () => {
    register.mockRejectedValueOnce(new Error('Network error'));
    renderRegistration();
    fillValidForm();
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to complete registration');
    expect(screen.getByRole('button', { name: 'Verify email' })).toBeEnabled();
  });

  test('duplicate email shows PRD message', async () => {
    register.mockRejectedValueOnce(new ApiError(409, 'EMAIL_TAKEN'));
    renderRegistration();
    fillValidForm();
    submit();
    expect(await screen.findByText('This email address is already registered. Please sign in.')).toBeInTheDocument();
  });

  test('server validation maps field errors', async () => {
    register.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_ERROR', { errors: [{ field: 'email', message: 'Invalid email.' }] }));
    renderRegistration();
    fillValidForm();
    submit();
    expect(await screen.findByText('Invalid email.')).toBeInTheDocument();
  });

  test('registration pending prevents duplicate submits', async () => {
    let resolve;
    register.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    renderRegistration();
    fillValidForm();
    submit();
    const button = screen.getByRole('button', { name: 'Sending code...' });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(register).toHaveBeenCalledTimes(1);
    await act(async () => { resolve(otpSent); });
    expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
  });

  test('rejects blank or short OTP locally', async () => {
    await openOtp();
    verify();
    expect(screen.getByText('Please enter the verification code.')).toBeInTheDocument();
    enterCode('123');
    verify();
    expect(screen.getByText('Enter a valid 6-digit verification code.')).toBeInTheDocument();
    expect(verifyEmail).not.toHaveBeenCalled();
  });

  test.each([
    ['INVALID_VERIFICATION_CODE', 'Invalid verification code. Please try again.', false],
    ['VERIFICATION_EXPIRED', 'Your verification code has expired. Please request a new code.', true],
    ['VERIFICATION_MAX_ATTEMPTS', 'Too many invalid attempts. Please request a new code.', true],
  ])('maps %s and blocks only terminal OTP failures', async (code, message, blocked) => {
    verifyEmail.mockRejectedValueOnce(new ApiError(400, code));
    await openOtp();
    enterCode('123456');
    verify();
    expect(await screen.findByText(message)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Verify and create account' });
    expect(button.disabled).toBe(blocked);
  });

  test('uses server cooldown and expiry and resets both on resend', async () => {
    vi.useFakeTimers();
    register.mockResolvedValueOnce({ email, expiresIn: 3, resendAfter: 2 });
    resendVerification.mockResolvedValueOnce({ email, expiresIn: 900, resendAfter: 60 });
    await openOtp();
    expect(screen.getByText('Resend code in 2s')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resend code/i })).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(screen.getByRole('button', { name: 'Verify and create account' })).toBeDisabled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Resend code' })); });
    expect(resendVerification).toHaveBeenCalledExactlyOnceWith(email);
    expect(screen.getByText('Code expires in 15:00')).toBeInTheDocument();
    expect(screen.getByText('Resend code in 60s')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resend code/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verify and create account' })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('A new verification code has been sent');
  });

  test('shows resend button only at 60 seconds and expires the OTP at 15 minutes', async () => {
    vi.useFakeTimers();
    await openOtp();
    expect(screen.getByText('Code expires in 15:00')).toBeInTheDocument();
    expect(screen.getByText('Resend code in 60s')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resend code/i })).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(59000); });
    expect(screen.getByText('Resend code in 1s')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resend code/i })).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(screen.getByRole('button', { name: 'Resend code' })).toBeEnabled();
    expect(screen.getByText('Code expires in 14:00')).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(840000); });
    expect(screen.getByText('Code expires in 0:00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verify and create account' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Resend code' })).toBeEnabled();
    expect(verifyEmail).not.toHaveBeenCalled();
  });

  test('failed resend preserves existing deadline', async () => {
    vi.useFakeTimers();
    register.mockResolvedValueOnce({ email, expiresIn: 10, resendAfter: 0 });
    resendVerification.mockRejectedValueOnce(new ApiError(502, 'EMAIL_SEND_FAILED'));
    await openOtp();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Resend code' })); });
    expect(screen.getByText("We couldn't send the verification code. Please try again later.")).toBeInTheDocument();
    expect(screen.getByText('Code expires in 0:10')).toBeInTheDocument();
  });

  test('back clears password and returns to registration', async () => {
    await openOtp();
    fireEvent.click(screen.getByRole('button', { name: 'Back to sign up' }));
    expect(screen.getByLabelText(/^password/i)).toHaveValue('');
    expect(screen.getByLabelText(/email address/i)).toHaveValue('');
  });
});

describe('Existing login toast compatibility', () => {
  test('does not show a registration toast when opening login directly', () => {
    renderRegistration('/login');
    expect(screen.queryByText(oldToast)).not.toBeInTheDocument();
  });
  test('automatically dismisses legacy login toast after five seconds', async () => {
    vi.useFakeTimers();
    renderRegistration({ pathname: '/login', state: { registrationSuccess: true } });
    expect(screen.getByRole('status')).toHaveTextContent(oldToast);
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(screen.queryByText(oldToast)).not.toBeInTheDocument();
  });
  test('dismisses legacy login toast manually', () => {
    renderRegistration({ pathname: '/login', state: { registrationSuccess: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText(oldToast)).not.toBeInTheDocument();
  });
});
