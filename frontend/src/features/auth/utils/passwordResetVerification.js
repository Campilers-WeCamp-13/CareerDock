import { normalizeEmail, validateEmail } from './emailAuthValidation';

export const RESET_VERIFICATION_KEY = 'careerdock.auth.reset-verification';

// Only non-credential UI metadata is persisted in this tab. The backend
// remains authoritative for verification, expiry, cooldown and attempts.
export function readResetVerification() {
  try {
    const value = JSON.parse(sessionStorage.getItem(RESET_VERIFICATION_KEY));
    if (!value || typeof value.email !== 'string' || validateEmail(value.email) ||
        !Number.isFinite(value.expiresAt) || !Number.isFinite(value.resendAt) ||
        value.expiresAt <= 0 || value.resendAt <= 0) return null;
    return { email: normalizeEmail(value.email), expiresAt: value.expiresAt, resendAt: value.resendAt };
  } catch {
    return null;
  }
}

export function saveResetVerification({ email, expiresAt, resendAt }) {
  try {
    sessionStorage.setItem(RESET_VERIFICATION_KEY, JSON.stringify({ email, expiresAt, resendAt }));
  } catch {
    // Storage may be unavailable; the current page can still complete recovery.
  }
}

export function clearResetVerification() {
  try {
    sessionStorage.removeItem(RESET_VERIFICATION_KEY);
  } catch {
    // Storage may be unavailable.
  }
}
