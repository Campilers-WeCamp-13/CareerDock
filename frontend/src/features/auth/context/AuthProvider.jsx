
import {
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';

import { AuthContext } from './AuthContext';

import {
  login as loginRequest,
  getCurrentUser,
} from '../services/authService';

import {
  saveSession,
  getSession,
  clearSession,
} from '../utils/authSession';

import {
  clearMockSession,
} from '../services/mockAuthServer';

const IS_MOCK =
  import.meta.env.VITE_USE_MOCK !== 'false';

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(getSession);
  const [isLoading, setIsLoading] = useState(true);

  const operationRef = useRef(0);

  const logout = useCallback(() => {
    operationRef.current += 1;

    clearSession();

    if (IS_MOCK) {
      clearMockSession();
    }

    setSession(null);
    setUser(null);
    setIsLoading(false);
  }, []);

  // Restore and verify an existing session.
  useEffect(() => {
    let active = true;
    const operation = ++operationRef.current;

    async function restoreSession() {
      try {
        const storedSession = getSession();

        if (!storedSession) return;

        const currentUser = await getCurrentUser();

        if (
          active &&
          operation === operationRef.current
        ) {
          if (!getSession()) {
            logout();
            return;
          }

          setSession(storedSession);
          setUser(currentUser);
        }
      } catch {
        if (
          active &&
          operation === operationRef.current
        ) {
          logout();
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
  }, [logout]);

  // Handle unauthorized protected API requests.
  useEffect(() => {
    window.addEventListener(
      'careerdock:unauthorized',
      logout
    );

    return () => {
      window.removeEventListener(
        'careerdock:unauthorized',
        logout
      );
    };
  }, [logout]);

  // Automatically end an expired session.
  useEffect(() => {
    if (!session) return;

    const remaining =
      session.expiresAt - Date.now();

    const timer = window.setTimeout(
      logout,
      Math.max(0, remaining)
    );

    function checkExpiration() {
      if (Date.now() >= session.expiresAt) {
        logout();
      }
    }

    window.addEventListener('focus', checkExpiration);

    document.addEventListener(
      'visibilitychange',
      checkExpiration
    );

    return () => {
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
  }, [session, logout]);

  async function login(values) {
    const operation = ++operationRef.current;

    try {
      const response = await loginRequest(values);

      if (operation !== operationRef.current) {
        throw new Error('Login was cancelled.');
      }

      const nextSession = saveSession(response);
      const currentUser = await getCurrentUser();

      if (
        operation !== operationRef.current ||
        !getSession()
      ) {
        throw new Error('Session is no longer valid.');
      }

      setSession(nextSession);
      setUser(currentUser);

      return currentUser;
    } catch (error) {
      if (operation === operationRef.current) {
        logout();
      }

      throw error;
    }
  }

  const isAuthenticated = Boolean(user && session);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
