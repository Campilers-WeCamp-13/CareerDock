
const SESSION_KEY = 'careerdock.auth.session';

let sessionGeneration = 0;
let logoutPending = false;

export function setLogoutPending(value) {
  logoutPending = Boolean(value);
}

export function isLogoutPending() {
  return logoutPending;
}

export function getSessionGeneration() {
  return sessionGeneration;
}

export function saveSession(loginResponse) {
  const { accessToken, tokenType, expiresIn } = loginResponse;

  if (
    typeof accessToken !== 'string' ||
    !accessToken.trim() ||
    tokenType !== 'Bearer' ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    throw new Error('Invalid login response.');
  }

  const session = {
    accessToken,
    expiresAt: Date.now() + expiresIn * 1000,
  };

  sessionStorage.setItem(
    SESSION_KEY,
    JSON.stringify(session)
  );

  return session;
}

export function getSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);

    if (!raw) return null;

    const session = JSON.parse(raw);

    if (
      typeof session?.accessToken !== 'string' ||
      !session.accessToken.trim() ||
      !Number.isFinite(session.expiresAt) ||
      session.expiresAt <= Date.now()
    ) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }

    return session;
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
}

export function getAccessToken() {
  return getSession()?.accessToken ?? null;
}

export function clearSession() {
  sessionGeneration += 1;
  sessionStorage.removeItem(SESSION_KEY);
}
