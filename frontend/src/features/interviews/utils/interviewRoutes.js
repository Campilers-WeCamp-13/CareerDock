// Stable URL identity supports direct links and reloads without route state.
export function interviewDetailPath(id) {
  return `/interviews/${encodeURIComponent(String(id))}`
}
