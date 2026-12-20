
import {
  getAccessToken,
  getSessionGeneration,
  saveSession,
  clearSession,
  isLogoutPending,
} from '../../features/auth/utils/authSession';

export class ApiError extends Error {
  constructor(status, code, { message = code, errors = [] } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = Object.fromEntries(
      errors.map(({ field, message }) => [field, message])
    );
  }
}

const PUBLIC_PATHS = [
  '/auth/register',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/forgot-password',
  '/auth/forgot-password/verify-otp',
  '/auth/forgot-password/reset',
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
  '/health',
];

let refreshFlight = null;

function notifyUnauthorized(generation) {
  if (generation !== getSessionGeneration()) return;

  clearSession();

  window.dispatchEvent(
    new Event('careerdock:unauthorized')
  );
}

function assertCurrentSession(generation) {
  if (generation !== getSessionGeneration()) {
    throw new ApiError(401, 'SESSION_CHANGED', {
      message: 'The authentication session has changed.',
    });
  }
}

async function sendRequest(method, path, body, token) {
  const headers = {};

  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const options = {
    method,
    headers: Object.keys(headers).length
      ? headers
      : undefined,
    body: body && JSON.stringify(body),
  };

  if (path.startsWith('/auth/')) {
    options.credentials = 'include';
  }

  const response = await fetch(`/api${path}`, options);

  if (response.status === 204) return null;

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code ?? 'SERVER_ERROR',
      data ?? {}
    );
  }

  return data;
}

export function refreshAccessToken() {
  if (isLogoutPending()) {
  return Promise.reject(
    new ApiError(401, 'LOGOUT_IN_PROGRESS')
  );
  }
  const generation = getSessionGeneration();

  if (refreshFlight) {
    if (refreshFlight.generation === generation) {
      return refreshFlight.promise;
    }

    return Promise.reject(
      new ApiError(401, 'SESSION_CHANGED', {
        message: 'A previous session is still being finalized.',
      })
    );
  }

  const flight = {
    generation,
    promise: null,
  };

  flight.promise = (async () => {
    try {
      const response = await sendRequest(
        'POST',
        '/auth/refresh',
        undefined,
        null
      );

      assertCurrentSession(generation);

      const session = saveSession(response);

      window.dispatchEvent(
        new Event('careerdock:session-refreshed')
      );

      return session;
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        error.code !== 'SESSION_CHANGED'
      ) {
        notifyUnauthorized(generation);
      }

      throw error;
    } finally {
      if (refreshFlight === flight) {
        refreshFlight = null;
      }
    }
  })();

  refreshFlight = flight;

  return flight.promise;
}

export async function waitForPendingRefresh() {
  if (!refreshFlight) return;

  try {
    await refreshFlight.promise;
  } catch {
    // Logout must continue even if refresh fails.
  }
}

export async function request(method, path, body) {
  const pathname = path.split('?')[0];
  const isPublic = PUBLIC_PATHS.includes(pathname);

  if (isPublic) {
    return sendRequest(method, path, body, null);
  }
  if (isLogoutPending()) {
  throw new ApiError(401, 'LOGOUT_IN_PROGRESS');
  }

  const generation = getSessionGeneration();
  const originalToken = getAccessToken();

  try {
    const result = await sendRequest(
      method,
      path,
      body,
      originalToken
    );

    assertCurrentSession(generation);

    return result;
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 401 ||
      error.code === 'SESSION_CHANGED'
    ) {
      throw error;
    }

    assertCurrentSession(generation);

    const currentToken = getAccessToken();

    // Another request may have refreshed the token.
    if (!currentToken || currentToken === originalToken) {
      await refreshAccessToken();
    }

    assertCurrentSession(generation);

    const retryToken = getAccessToken();

    if (!retryToken) {
      throw error;
    }

    // Retry only once. Never recursively call request().
    try {
      const result = await sendRequest(
        method,
        path,
        body,
        retryToken
      );

      assertCurrentSession(generation);

      return result;
    } catch (retryError) {
      if (
        retryError instanceof ApiError &&
        retryError.status === 401 &&
        retryError.code !== 'SESSION_CHANGED' &&
        getAccessToken() === retryToken
      ) {
        notifyUnauthorized(generation);
      }

      throw retryError;
    }
  }
}
