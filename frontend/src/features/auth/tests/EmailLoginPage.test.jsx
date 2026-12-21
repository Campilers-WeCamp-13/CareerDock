import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '../pages/LoginPage';
import { AuthContext } from '../context/AuthContext';
import { ApiError } from '../../../shared/api/client';

const login = vi.fn();
const email = 'test@example.com';
const password = 'Password123!';

function open() {
  render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthContext.Provider value={{ login }}>
        <LoginPage />
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

function enterEmail(value = email) {
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value } });
}

function enterPassword(value = password) {
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

beforeEach(() => login.mockReset());
afterEach(cleanup);

describe('Email Login UI', () => {
  it('uses email input and preserves password exactly in the request', async () => {
    login.mockResolvedValueOnce({ id: 1, email });
    open();
    expect(screen.getByLabelText(/email address/i)).toHaveAttribute('type', 'email');
    expect(screen.queryByLabelText(/username/i)).not.toBeInTheDocument();
    enterEmail('  TEST@Example.COM  ');
    enterPassword(' Password123! ');
    await act(async () => { submit(); });
    expect(login).toHaveBeenCalledExactlyOnceWith({ email, password: ' Password123! ' });
  });

  it('validates required fields', () => {
    open();
    submit();
    expect(screen.getByText('Please enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('rejects malformed email without an API call', () => {
    open();
    enterEmail('not-an-email');
    enterPassword();
    submit();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it.each([
    ['Account not found', 'Unknown email'],
    ['Password mismatch', 'Incorrect password'],
  ])('does not expose backend details for %s', async (_, message) => {
    login.mockRejectedValueOnce(new ApiError(401, 'INVALID_CREDENTIALS', { message }));
    open();
    enterEmail();
    enterPassword();
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toHaveValue(email);
    expect(screen.getByLabelText(/^password/i)).toHaveValue('');
  });

  it('shows rate limit error on HTTP 429 and does not invent a retry countdown', async () => {
    login.mockRejectedValueOnce(new ApiError(429, 'TOO_MANY_REQUESTS'));
    open();
    enterEmail();
    enterPassword();
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many failed attempts. Please try again later.');
    expect(screen.getByLabelText(/email address/i)).toHaveValue(email);
    expect(screen.getByLabelText(/^password/i)).toHaveValue('');
  });

  it('maps server validation to the email field', async () => {
    login.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_ERROR', {
      errors: [{ field: 'email', message: 'Email is invalid' }],
    }));
    open();
    enterEmail();
    enterPassword();
    submit();
    expect(await screen.findByText('Email is invalid')).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows generic network failure, clears password, and permits retry', async () => {
    login.mockRejectedValueOnce(new Error('Network unavailable'));
    login.mockResolvedValueOnce({ id: 1, email });
    open();
    enterEmail();
    enterPassword();
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Please try again later.');
    expect(screen.getByLabelText(/^password/i)).toHaveValue('');
    enterPassword();
    await act(async () => { submit(); });
    expect(login).toHaveBeenCalledTimes(2);
  });

  it('disables form and prevents duplicate submission while pending', async () => {
    let resolve;
    login.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    open();
    enterEmail();
    enterPassword();
    submit();
    const button = screen.getByRole('button', { name: 'Signing in...' });
    expect(button).toBeDisabled();
    expect(screen.getByLabelText(/email address/i)).toBeDisabled();
    expect(screen.getByLabelText(/^password/i)).toBeDisabled();
    fireEvent.click(button);
    expect(login).toHaveBeenCalledTimes(1);
    await act(async () => { resolve({ id: 1, email }); });
  });
});
