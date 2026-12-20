import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthProvider from '../context/AuthProvider';
import GuestRoute from '../components/GuestRoute';
import ProtectedRoute from '../components/ProtectedRoute';
import LoginPage from '../pages/LoginPage';
import { useAuth } from '../hooks/useAuth';
import { mockAuthRequest } from '../services/mockAuthServer';
import { clearSession, getSession, setLogoutPending } from '../utils/authSession';

function Workspace() {
  const { user, logout } = useAuth();
  return (
    <>
      <h1>Workspace</h1>
      <p>{user.email}</p>
      <button onClick={logout}>Log out</button>
    </>
  );
}

afterEach(() => {
  cleanup();
  clearSession();
  setLogoutPending(false);
  sessionStorage.clear();
  vi.useRealTimers();
});

it('signs in a verified email via the real AuthProvider, redirects, and protects workspace on logout', async () => {
  vi.useFakeTimers();
  sessionStorage.clear();
  const email = 'auth-integration@example.com';
  const password = 'Password123!';
  const registration = mockAuthRequest('POST', '/auth/register', { email, password, fullName: 'Test User' });
  await vi.advanceTimersByTimeAsync(500);
  await registration;
  const verification = mockAuthRequest('POST', '/auth/verify-email', { email, code: '123456' });
  await vi.advanceTimersByTimeAsync(500);
  await verification;

  render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <Routes>
          <Route element={<GuestRoute />}><Route path="/login" element={<LoginPage />} /></Route>
          <Route element={<ProtectedRoute />}><Route path="/applications" element={<Workspace />} /></Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );

  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  expect(screen.getByRole('heading', { name: 'Workspace' })).toBeInTheDocument();
  expect(screen.getByText(email)).toBeInTheDocument();
  expect(getSession()).not.toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(screen.getByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument();
  expect(getSession()).toBeNull();
});
