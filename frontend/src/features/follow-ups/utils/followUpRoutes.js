// Stable URL identity supports direct links and reloads without route state.
export function followUpDetailPath(id) {
  return `/follow-ups/${encodeURIComponent(String(id))}`
}
