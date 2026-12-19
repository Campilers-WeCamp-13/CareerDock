import { ApiError } from '../../../shared/api/client';
import { mockAuthRequest } from './mockAuthServer';

// The current PRD lacks identity verification. Never enable its reset
// operation against real accounts, including a development backend.
export function isForgotPasswordDemoEnabled() {
  return import.meta.env.DEV && import.meta.env.VITE_USE_MOCK === 'true';
}

export function resetDemoPassword(values) {
  if (!isForgotPasswordDemoEnabled()) {
    return Promise.reject(new ApiError(403, 'RECOVERY_UNAVAILABLE'));
  }
  return mockAuthRequest('POST', '/auth/forgot-password', values);
}
