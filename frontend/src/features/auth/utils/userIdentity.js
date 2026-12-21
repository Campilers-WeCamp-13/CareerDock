// Real API users have an email. Keep the legacy mock identity until the
// remaining auth UI and fixtures migrate; do not mix different account keys.
export function getUserIdentity(user) {
  if (typeof user?.email === 'string' && user.email.trim()) {
    return user.email.trim().toLowerCase();
  }
  return typeof user?.username === 'string' ? user.username : '';
}
