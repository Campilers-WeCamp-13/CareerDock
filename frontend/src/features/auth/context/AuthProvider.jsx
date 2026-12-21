
import {
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';

import { AuthContext } from './AuthContext';

import {
  login as loginRequest,
  logout as logoutRequest,
  refresh as refreshRequest,
  getCurrentUser,
  updateCurrentUser,
} from '../services/authService';

import {
  saveSession,
  getSession,
  clearSession,
  setLogoutPending,
  isLogoutPending,
} from '../utils/authSession';

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(getSession);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const operationRef = useRef(0);
  const logoutRef = useRef(false);
  const accountUpdateRef = useRef(null);

  const resetAuthentication = useCallback(() => {
    operationRef.current += 1;

    clearSession();

    setSession(null);
    setUser(null);
    setIsLoading(false);
  }, []);

  // Logout and invalidate pending operations.
  const logout = useCallback(async () => {
    if (logoutRef.current) return;

    logoutRef.current = true;
    setLogoutPending(true);

    setIsLoggingOut(true);
    setLogoutError('');

    operationRef.current += 1;

    clearSession();

    try {
      await logoutRequest();

      setLogoutPending(false);

      resetAuthentication();
    } catch {
      setLogoutError(
        'Unable to complete logout. Please try again.'
      );
    } finally {
      logoutRef.current = false;
      setIsLoggingOut(false);
    }
  }, [resetAuthentication]);

  // Listen for token refresh and unauthorized events.
  useEffect(() => {
    function handleRefresh() {
      if (
        !logoutRef.current &&
        !isLogoutPending()
      ) {
        setSession(getSession());
      }
    }

    function handleUnauthorized() {
      if (
        !logoutRef.current &&
        !isLogoutPending()
      ) {
        resetAuthentication();
      }
    }

    window.addEventListener(
      'careerdock:session-refreshed',
      handleRefresh
    );

    window.addEventListener(
      'careerdock:unauthorized',
      handleUnauthorized
    );

    return () => {
      window.removeEventListener(
        'careerdock:session-refreshed',
        handleRefresh
      );

      window.removeEventListener(
        'careerdock:unauthorized',
        handleUnauthorized
      );
    };
  }, [resetAuthentication]);

  // Restore the authentication session on startup.
  useEffect(() => {
    let active = true;

    const operation = ++operationRef.current;

    async function restoreSession() {
      try {
        if (!getSession()) {
          await refreshRequest();
        }

        if (
          !active ||
          operation !== operationRef.current ||
          isLogoutPending()
        ) {
          return;
        }

        const currentUser = await getCurrentUser();

        if (
          !active ||
          operation !== operationRef.current ||
          isLogoutPending()
        ) {
          return;
        }

        const currentSession = getSession();

        if (!currentSession) {
          resetAuthentication();
          return;
        }

        setSession(currentSession);
        setUser(currentUser);
      } catch {
        if (
          active &&
          operation === operationRef.current
        ) {
          resetAuthentication();
        }
      } finally {
        if (
          active &&
          operation === operationRef.current
        ) {
          setIsLoading(false);
        }
      }
    }

    restoreSession();

    return () => {
      active = false;
    };
  }, [resetAuthentication]);

  // Refresh an expired access token.
  useEffect(() => {
    if (
      !session ||
      !user ||
      isLoggingOut ||
      logoutError
    ) {
      return;
    }

    let active = true;
    let refreshing = false;

    async function renewSession() {
      if (
        !active ||
        refreshing ||
        logoutRef.current ||
        isLogoutPending()
      ) {
        return;
      }

      refreshing = true;

      const operation = operationRef.current;

      try {
        const nextSession = await refreshRequest();

        if (
          active &&
          operation === operationRef.current &&
          !logoutRef.current &&
          !isLogoutPending()
        ) {
          setSession(nextSession);
        }
      } catch (error) {
        if (
          active &&
          operation === operationRef.current &&
          !isLogoutPending() &&
          error.status === 401
        ) {
          resetAuthentication();
        }
      } finally {
        refreshing = false;
      }
    }

    const remaining =
      session.expiresAt - Date.now();

    const timer = window.setTimeout(
      renewSession,
      Math.max(0, remaining)
    );

    function checkExpiration() {
      if (!getSession()) {
        renewSession();
      }
    }

    window.addEventListener(
      'focus',
      checkExpiration
    );

    document.addEventListener(
      'visibilitychange',
      checkExpiration
    );

    return () => {
      active = false;

      window.clearTimeout(timer);

      window.removeEventListener(
        'focus',
        checkExpiration
      );

      document.removeEventListener(
        'visibilitychange',
        checkExpiration
      );
    };
  }, [
    session,
    user,
    isLoggingOut,
    logoutError,
    resetAuthentication,
  ]);

  // Start a new authentication session.
  async function login(values) {
    if (
      logoutRef.current ||
      isLogoutPending()
    ) {
      throw new Error('Logout is in progress.');
    }

    const operation = ++operationRef.current;

    clearSession();
    setLogoutError('');

    try {
      const response = await loginRequest(values);

      if (
        operation !== operationRef.current ||
        isLogoutPending()
      ) {
        throw new Error('Login was cancelled.');
      }

      saveSession(response);

      const currentUser = await getCurrentUser();

      if (
        operation !== operationRef.current ||
        isLogoutPending() ||
        !getSession()
      ) {
        throw new Error('Session is no longer valid.');
      }

      setSession(getSession());
      setUser(currentUser);

      return currentUser;
    } catch (error) {
      if (operation === operationRef.current) {
        resetAuthentication();
      }

      throw error;
    }
  }

  // Commit the server's updated profile only to the same active session.
  async function updateAccount(values) {
    if (!user || !session || logoutRef.current || isLogoutPending()) {
      throw new Error('Session is no longer valid.');
    }

    const operation = operationRef.current;
    if (accountUpdateRef.current?.operation === operation) {
      throw new Error('An account update is already in progress.');
    }

    const flight = { operation };
    accountUpdateRef.current = flight;
    try {
      const updated = await updateCurrentUser(values);

      if (operation !== operationRef.current || logoutRef.current ||
          isLogoutPending() || !getSession() ||
          updated?.id !== user.id || typeof updated.fullName !== 'string' ||
          updated.email !== user.email || updated.username !== user.username) {
        throw new Error('Unable to update the current session.');
      }

      setUser(updated);
      return updated;
    } finally {
      if (accountUpdateRef.current === flight) accountUpdateRef.current = null;
    }
  }

  const isAuthenticated = Boolean(user && session);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated,
        isLoggingOut,
        logoutError,
        login,
        logout,
        updateAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
