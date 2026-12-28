// One storage scope per signed-in account, keyed the same way the interview
// and follow-up stores key theirs, so two accounts on one browser never read
// each other's state. Takes the pieces rather than the user object, which
// keeps every store that uses it free of a feature import.
export function buildAccountScope(userId, identity) {
  if (userId == null || typeof identity !== 'string' || !identity.trim()) return null
  return encodeURIComponent(JSON.stringify([String(userId), identity.trim()]))
}
