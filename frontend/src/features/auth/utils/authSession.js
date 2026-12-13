
const SESSION_KEY = 'careerdock.auth.session';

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
      clearSession();
      return null;
    }

    return session;
  } catch {
    clearSession();
    return null;
  }
}

export function getAccessToken() {
  return getSession()?.accessToken ?? null;
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}
