import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import AppRouter from '../../../app/router';
import { AuthContext } from '../context/AuthContext';
import { mockAuthRequest } from '../services/mockAuthServer';
import { resetDemoPassword } from '../services/forgotPasswordService';
import { normalizeForgotPasswordInput, validateForgotPassword } from '../utils/forgotPasswordValidation';

const valid = { username: 'demo_recovery', newPassword: 'NewDemo#72', confirmPassword: 'NewDemo#72' };

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}:{String(location.state?.passwordResetSuccess === true)}</output>;
}

function open(path = '/forgot-password', auth = {}) {
  render(
    <AuthContext.Provider value={{
      user: null, isAuthenticated: false, isLoading: false,
      login: vi.fn(), logout: vi.fn(), ...auth,
    }}>
      <MemoryRouter initialEntries={[path]}>
        <LocationProbe />
        <AppRouter />
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

function fill(values = valid) {
  for (const [label, name] of [
    [/^Username/, 'username'],
    [/^New password/, 'newPassword'],
    [/^Confirm new password/, 'confirmPassword'],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value: values[name] } });
  }
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
}

beforeEach(() => {
  sessionStorage.clear();
  vi.stubEnv('DEV', true);
  vi.stubEnv('VITE_USE_MOCK', 'true');
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('Forgot Password mock-only demo', () => {
  it('exposes the login link and the guest form', () => {
    open('/login');
    fireEvent.click(screen.getByRole('link', { name: 'Forgot password?' }));
    expect(screen.getByRole('heading', { name: 'Forgot password?' })).toBeInTheDocument();
    expect(screen.getByText(/Local demo only/)).toBeInTheDocument();
  });

  it('shows required errors without submitting', () => {
    open();
    submit();
    for (const message of ['Username is required.', 'Password is required.', 'Please confirm your new password.']) {
      expect(screen.getByText(message)).toBeInTheDocument();
    }
    expect(screen.getByTestId('location')).toHaveTextContent('/forgot-password:false');
  });

  it('rejects complexity and confirmation mismatch', () => {
    open();
    fill({ ...valid, newPassword: 'weakpass', confirmPassword: 'different' });
    submit();
    expect(screen.getByText(/Password must include/)).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
  });

  it('shows missing-account error only within the mock demo', async () => {
    open();
    fill({ ...valid, username: 'missing_demo_user' });
    submit();
    expect(await screen.findByText('No account was found with this username.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeEnabled();
  });

  it('updates a registered mock password, redirects, consumes toast state and allows dismissal', async () => {
    await mockAuthRequest('POST', '/auth/register', {
      fullName: 'Demo Recovery', username: valid.username, password: 'OldDemo#72',
    });
    open();
    fill({ ...valid, username: ' DEMO_RECOVERY ' });
    submit();
    expect(screen.getByRole('button', { name: 'Resetting password...' })).toBeDisabled();
    expect(await screen.findByText('Password reset successfully. Please sign in.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login:false'));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Password reset successfully. Please sign in.')).not.toBeInTheDocument();
    await expect(mockAuthRequest('POST', '/auth/login', {
      username: valid.username, password: 'OldDemo#72',
    })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(mockAuthRequest('POST', '/auth/login', {
      username: valid.username, password: valid.newPassword,
    })).resolves.toMatchObject({ tokenType: 'Bearer' });
  });

  it.each([
    [true, 'false'],
    [true, ''],
    [false, 'true'],
    [false, 'false'],
  ])('blocks reset outside local mock mode (DEV=%s, mock=%s)', async (dev, mock) => {
    vi.stubEnv('DEV', dev);
    vi.stubEnv('VITE_USE_MOCK', mock);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    open();
    expect(screen.getByText(/Password recovery is currently unavailable/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset password' })).not.toBeInTheDocument();
    await expect(resetDemoPassword(valid)).rejects.toMatchObject({ code: 'RECOVERY_UNAVAILABLE' });
    await expect(mockAuthRequest('POST', '/auth/forgot-password', valid))
      .rejects.toMatchObject({ code: 'RECOVERY_UNAVAILABLE' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('Forgot Password validation', () => {
  it('normalizes username only', () => {
    expect(normalizeForgotPasswordInput({
      username: ' DEMO_User ', newPassword: ' Demo#123 ', confirmPassword: ' Demo#123 ',
    })).toEqual({ username: 'demo_user', newPassword: ' Demo#123 ', confirmPassword: ' Demo#123 ' });
  });

  it.each(['abc', 'A'.repeat(73), 'abcdefgh', 'ABCDEFGH#1', 'Abcdefg1 ', 'Abcdefgh#'])('rejects invalid password %s', password => {
    expect(validateForgotPassword({ ...valid, newPassword: password, confirmPassword: password }).newPassword).toBeTruthy();
  });

  it('accepts valid password', () => {
    expect(validateForgotPassword(valid)).toEqual({});
  });
});
