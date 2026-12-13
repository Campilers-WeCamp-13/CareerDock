
import {
  getAccessToken,
  clearSession,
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
  '/auth/login',
  '/health',
];

export async function request(method, path, body) {
  const isPublic = PUBLIC_PATHS.includes(path);
  const token = isPublic ? null : getAccessToken();

  const headers = {};

  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`/api${path}`, {
    method,
    headers: Object.keys(headers).length
      ? headers
      : undefined,
    body: body && JSON.stringify(body),
  });

  if (response.status === 204) return null;

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (
      response.status === 401 &&
      !isPublic &&
      token &&
      getAccessToken() === token
    ) {
      clearSession();

      window.dispatchEvent(
        new Event('careerdock:unauthorized')
      );
    }

    throw new ApiError(
      response.status,
      data?.code ?? 'SERVER_ERROR',
      data ?? {}
    );
  }

  return data;
}
