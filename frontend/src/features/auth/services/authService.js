
import {
  saveSession,
  getSessionGeneration,
  clearSession,
  isLogoutPending,
} from '../utils/authSession';

import {
  ApiError,
  request,
  refreshAccessToken,
  waitForPendingRefresh,
} from '../../../shared/api/client';

import { mockAuthRequest } from './mockAuthServer';

const IS_MOCK =
  import.meta.env.VITE_USE_MOCK !== 'false';

const send = IS_MOCK
  ? mockAuthRequest
  : request;

let mockRefreshFlight = null;

// Start registration; email verification completes account creation.
export function register(values) {
  return send('POST', '/auth/register', values);
}

// OTP endpoints are public. The UI chooses the next step from the response.
export function verifyEmail({ email, code }) {
  return send('POST', '/auth/verify-email', { email, code });
}

export function resendVerification(email) {
  return send('POST', '/auth/resend-verification', { email });
}

export function requestPasswordReset(email) {
  return send('POST', '/auth/forgot-password', { email });
}

export function verifyResetOtp({ email, code }) {
  return send('POST', '/auth/forgot-password/verify-otp', { email, code });
}

export function resetPassword({ resetToken, newPassword, confirmPassword }) {
  return send('POST', '/auth/forgot-password/reset', {
    resetToken, newPassword, confirmPassword,
  });
}

// Log in and wait for any previous refresh to settle.
export async function login(values) {
  if (isLogoutPending()) {
    throw new ApiError(401, 'LOGOUT_IN_PROGRESS');
  }

  if (IS_MOCK) {
    if (mockRefreshFlight) {
      try {
        await mockRefreshFlight.promise;
      } catch {
        // Continue after the previous refresh settles.
      }
    }
  } else {
    await waitForPendingRefresh();
  }

  if (isLogoutPending()) {
    throw new ApiError(401, 'LOGOUT_IN_PROGRESS');
  }

  return send('POST', '/auth/login', values);
}

// Retrieve the authenticated user.
export function getCurrentUser() {
  return send('GET', '/auth/me');
}

// Update account information through the authenticated API.
export function updateCurrentUser(values) {
  if (isLogoutPending()) {
    return Promise.reject(new ApiError(401, 'LOGOUT_IN_PROGRESS'));
  }
  return send('PATCH', '/auth/me', values);
}

// Refresh the access token using single-flight.
export function refresh() {
  if (isLogoutPending()) {
    return Promise.reject(
      new ApiError(401, 'LOGOUT_IN_PROGRESS')
    );
  }

  if (!IS_MOCK) {
    return refreshAccessToken();
  }

  const generation = getSessionGeneration();

  if (mockRefreshFlight) {
    if (mockRefreshFlight.generation === generation) {
      return mockRefreshFlight.promise;
    }

    return Promise.reject(
      new ApiError(401, 'SESSION_CHANGED')
    );
  }

  const flight = {
    generation,
    promise: null,
  };

  flight.promise = (async () => {
    try {
      const response = await mockAuthRequest(
        'POST',
        '/auth/refresh'
      );

      if (generation !== getSessionGeneration()) {
        throw new ApiError(401, 'SESSION_CHANGED');
      }

      const session = saveSession(response);

      window.dispatchEvent(
        new Event('careerdock:session-refreshed')
      );

      return session;
    } catch (error) {
      if (
        error.status === 401 &&
        error.code !== 'SESSION_CHANGED' &&
        generation === getSessionGeneration()
      ) {
        clearSession();

        window.dispatchEvent(
          new Event('careerdock:unauthorized')
        );
      }

      throw error;
    } finally {
      if (mockRefreshFlight === flight) {
        mockRefreshFlight = null;
      }
    }
  })();

  mockRefreshFlight = flight;

  return flight.promise;
}

// Wait for pending refresh before revoking the session.
export async function logout() {
  if (IS_MOCK) {
    if (mockRefreshFlight) {
      try {
        await mockRefreshFlight.promise;
      } catch {
        // Continue logout even if refresh fails.
      }
    }
  } else {
    await waitForPendingRefresh();
  }

  return send('POST', '/auth/logout');
}
